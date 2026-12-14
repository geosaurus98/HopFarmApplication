// Time Sheets: a fortnight view and a screen to enter one day (shifts, leave, tasks, comment).
// A day is kept on the tablet first and then sent, so it works without internet.
import * as db from './db.js';
import * as L from './logic.js';
import { api, OfflineError, AuthError } from './sync.js';
import { h, mount, toast, field, guarded, confirmDialog } from './ui.js';

let ctx;
export function initTimesheets(context) { ctx = context; }

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad = (n) => String(n).padStart(2, '0');
/** "Mon 7 Dec" for a 'YYYY-MM-DD' date. */
export function dayLabel(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${DAYS[(d.getUTCDay() + 6) % 7]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const nowLocal = () => { const d = new Date(); return `${todayIso()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** Times every 15 minutes through the whole day (a shift can start or end at any hour). */
export const TIME_CHOICES = Object.freeze(Array.from({ length: 96 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`));
export const BREAK_CHOICES = Object.freeze(Array.from({ length: 41 }, (_, i) => i * 15));
export const HOUR_CHOICES = Object.freeze(Array.from({ length: 97 }, (_, i) => i / 4)); // 0 to 24 h in quarters

export const breakLabel = (m) => (!m ? 'No break' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
export const hoursLabel = (h2) => `${Math.floor(h2)}:${pad(Math.round((h2 % 1) * 60))}`;

// ---------------------------------------------------------------------------
// Settings (task, place and leave lists, pay period) and this person's days, kept on the tablet.
// ---------------------------------------------------------------------------
const EMPTY_CONFIG = { tasks: [], places: [], leaveTypes: [], holidays: [], fortnightStart: L.TS_DEFAULT_FORTNIGHT_START, cutoff: '08:00' };
let cfgRefresh = null; let cfgAt = 0;
/** Fetches the lists from the server and keeps them on the tablet. Never throws. */
function refreshConfig() {
  if (cfgRefresh) return cfgRefresh;
  cfgRefresh = (async () => {
    try {
      const res = await api('timesheetConfig');
      await db.setMeta('tsConfig', { tasks: res.tasks, places: res.places, leaveTypes: res.leaveTypes, holidays: res.holidays || [], fortnightStart: res.fortnightStart, cutoff: res.cutoff });
      cfgAt = Date.now();
    } catch (e) { /* keep what we have */ } finally { cfgRefresh = null; }
  })();
  return cfgRefresh;
}
/** Draws straight from what is on the tablet; the server's copy is fetched quietly for next time. Only the very first time does it wait. */
export async function loadConfig() {
  const cached = await db.getMeta('tsConfig');
  if (cached) {
    if (navigator.onLine && Date.now() - cfgAt > 30000) refreshConfig();
    return cached;
  }
  if (navigator.onLine) await Promise.race([refreshConfig(), new Promise((r) => setTimeout(r, 4000))]);
  return (await db.getMeta('tsConfig')) || EMPTY_CONFIG;
}
const me = () => String(ctx.session().user.UserEmail).toLowerCase();
const loadDays = async () => ((await db.getMeta('tsDays')) || {})[me()] || {};
async function saveDay(day) {
  const all = (await db.getMeta('tsDays')) || {};
  all[me()] = { ...(all[me()] || {}), [day.date]: day };
  await db.setMeta('tsDays', all);
}

let flushing = false;
/** Sends days waiting on this tablet. A day the server refuses is kept in tsFailed so it is not lost. */
export async function flushTimesheets() {
  const session = ctx && ctx.session();
  if (flushing || !navigator.onLine || !session) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const item of [...((await db.getMeta('tsQueue')) || [])]) {
      if (String(item.by).toLowerCase() !== me()) continue;
      let saved = null;
      try {
        saved = (await api('timesheetSave', { day: item.day })).day;
        sent++;
      } catch (e) {
        if (e instanceof OfflineError || e instanceof AuthError) break;
        await db.setMeta('tsFailed', [...((await db.getMeta('tsFailed')) || []), { ...item, error: e.message }]);
      }
      const queue = ((await db.getMeta('tsQueue')) || []).filter((x) => !(x.by === item.by && x.day.date === item.day.date && x.queuedAt === item.queuedAt));
      await db.setMeta('tsQueue', queue);
      if (saved) await saveDay(saved); else await dropPending(item.day.date);
    }
  } finally { flushing = false; }
  return sent;
}
async function dropPending(date) {
  const all = (await db.getMeta('tsDays')) || {};
  if (all[me()]?.[date]?.pending) { delete all[me()][date]; await db.setMeta('tsDays', all); }
}

// ---------------------------------------------------------------------------
// Fortnight view
// ---------------------------------------------------------------------------
const shiftText = (d) => (d.shifts || []).filter((s) => s.start && s.finish).map((s) => `${s.start}–${s.finish}`).join(', ');
const breakText = (d) => { const t = (d.shifts || []).reduce((a, s) => a + (Number(s.breakMinutes) || 0), 0); return t ? breakLabel(t) : ''; };

export async function viewFortnight(anchorDate) {
  const cfg = await loadConfig();
  const today = todayIso();
  const fn = L.fortnightOf(anchorDate || today, cfg.fortnightStart, cfg.cutoff);
  const admin = L.isAdminRole(ctx.session().user.Role);
  let person = me();
  let days = await loadDays();
  // Approved leave from "My leave", shown on days with no timesheet yet.
  const leaveOn = {};
  for (const r of (((await db.getMeta('leaveMine')) || {})[me()] || []).filter((x) => x.status === 'Approved')) {
    for (const c of L.leaveDaysCovered(r, cfg.holidays || [])) leaveOn[c.date] = `${r.type}${c.half ? ' (half day)' : ''} · approved`;
  }
  const body = h('div', {});
  const personSel = h('select', { id: 'tsPerson', 'aria-label': 'Whose timesheet' });
  const total = h('strong', { id: 'tsTotal' });

  const dates = Array.from({ length: 14 }, (_, i) => L.addDays(fn.start, i));
  function draw(people) {
    const own = person === me();
    const rows = dates.map((date) => {
      const d = days[date];
      const flags = d ? [d.pending ? h('span', { class: 'pill warn' }, 'Waiting to send') : null,
        d.entryStatus ? h('span', { class: 'pill warn' }, d.entryStatus) : null,
        d.edited ? h('span', { class: 'pill draft', title: `Edited ${d.editCount} time${d.editCount === 1 ? '' : 's'}` }, 'Edited') : null] : [];
      const cells = [
        h('td', { class: 'ts-date' }, dayLabel(date), date === today ? h('span', { class: 'pill awaiting' }, 'Today') : null),
        h('td', {}, d ? shiftText(d) : '', !d && leaveOn[date] ? h('div', { class: 'small muted' }, leaveOn[date]) : null, d && d.leaveType ? h('div', { class: 'small' }, `${d.leaveType}${d.leaveDays === 0.5 ? ' (half day)' : ''}`) : null),
        h('td', { class: 'num' }, d ? breakText(d) : ''),
        h('td', { class: 'num' }, d && d.worked ? L.fmtHours(d.worked) : ''),
        h('td', { class: 'ts-warn' }, d ? (d.warnings || []).map((w) => h('div', {}, w)) : '', ...flags)];
      if (own) cells[cells.length - 1].append(h('span', { class: 'ts-go', 'aria-hidden': 'true' }, d ? '›' : '+'));
      const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
      const tr = h('tr', { class: `${date > today ? 'future' : ''}${d ? ' filled' : ''}${dow === 0 || dow === 6 ? ' weekend' : ''}`, dataset: { date } }, ...cells);
      if (own) { tr.tabIndex = 0; tr.setAttribute('role', 'link'); const open = () => ctx.go(`#/timesheets/day/${date}`); tr.addEventListener('click', open); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); }); }
      return tr;
    });
    total.textContent = L.fmtHours(dates.reduce((a, date) => a + (Number(days[date]?.worked) || 0), 0));
    body.replaceChildren(h('div', { class: 'table-wrap' }, h('table', { class: 'ts-table', id: 'tsTable' },
      h('thead', {}, h('tr', {}, ...['Day', 'Times', 'Break', 'Hours', 'Check'].map((t) => h('th', {}, t)))),
      h('tbody', {}, rows),
      h('tfoot', {}, h('tr', {}, h('td', { colspan: 3 }, 'Total for the fortnight'), h('td', { class: 'num' }, total), h('td', {}))))));
    if (people) personSel.replaceChildren(h('option', { value: me() }, 'My timesheet'), ...people.filter((p) => p.email !== me()).map((p) => h('option', { value: p.email }, p.name)));
  }

  async function refresh() {
    if (!navigator.onLine) return;
    try {
      const res = await api('timesheetList', { from: fn.start, to: fn.end, person });
      if (person === me()) {
        await flushTimesheets();
        const local = await loadDays();
        const next = { ...local };
        for (const d of res.days) if (!local[d.date]?.pending) next[d.date] = d;
        const all = (await db.getMeta('tsDays')) || {};
        all[me()] = next; await db.setMeta('tsDays', all);
        days = next;
      } else {
        days = Object.fromEntries(res.days.map((d) => [d.date, d]));
      }
      draw(admin ? res.people : null);
    } catch (e) { /* offline: show what is on the tablet */ }
  }

  personSel.addEventListener('change', async () => { person = personSel.value; days = person === me() ? await loadDays() : {}; draw(); await refresh(); });
  const range = `${dayLabel(fn.start)} – ${dayLabel(fn.end)}`;
  const closed = L.isPeriodClosed(fn.end, nowLocal(), cfg.fortnightStart, cfg.cutoff);
  mount(ctx.main(),
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Daily Timesheet', h('a', { class: 'btn secondary small', id: 'tsHelp', href: '#/help/timesheets', style: { marginLeft: '.75rem' } }, '? Help')),
      h('p', { class: 'muted', id: 'tsRange' }, range, closed ? ' · closed: changes need a reason' : ` · you can change days until ${dayLabel(fn.deadline.slice(0, 10))} ${fn.deadline.slice(11)}`))),
    h('div', { class: 'actions' },
      h('a', { class: 'btn secondary', id: 'tsPrev', href: `#/timesheets/fortnight/${L.addDays(fn.start, -1)}` }, '← Earlier'),
      fn.start <= today && today <= fn.end ? null : h('a', { class: 'btn secondary', href: '#/timesheets/fortnight' }, 'This fortnight'),
      fn.end >= today ? null : h('a', { class: 'btn secondary', id: 'tsNext', href: `#/timesheets/fortnight/${L.addDays(fn.end, 1)}` }, 'Later →'),
      fn.start <= today && today <= fn.end ? h('a', { class: 'btn primary', id: 'tsToday', href: `#/timesheets/day/${today}` }, 'Enter today') : null,
      admin ? h('span', { class: 'ts-person' }, personSel) : null),
    body);
  draw();
  await refresh();
}

// ---------------------------------------------------------------------------
// One day
// ---------------------------------------------------------------------------
const optionList = (values, labelOf = String) => values.map((v) => h('option', { value: String(v) }, labelOf(v)));

export async function viewDay(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return ctx.go('#/timesheets/fortnight');
  const cfg = await loadConfig();
  const existing = (await loadDays())[date];
  const closed = L.isPeriodClosed(date, nowLocal(), cfg.fortnightStart, cfg.cutoff);
  const shifts = (existing?.shifts?.length ? existing.shifts : [{ start: '', finish: '', breakMinutes: 0 }]).map((s) => ({ ...s }));
  const tasks = (existing?.tasks || []).map((t) => ({ ...t }));
  const state = { leaveType: existing?.leaveType || '', leaveDays: existing?.leaveDays || 1, comment: existing?.comment || '' };
  const summary = h('div', { class: 'ts-summary', id: 'tsSummary', 'aria-live': 'polite' });
  const msg = h('p', { class: 'error', id: 'tsMsg' });
  const shiftBox = h('div', { id: 'tsShifts' });
  const taskBox = h('div', { id: 'tsTasks' });
  const reason = closed ? h('textarea', { id: 'tsReason', rows: 2, maxlength: 500, placeholder: 'For example: forgot to fill it in' }, existing?.lateReason || '') : null;

  const select = (opts, value, onChange, id, labelOf) => {
    const el = h('select', { id }, ...optionList(opts, labelOf));
    el.value = String(value);
    el.addEventListener('change', () => { onChange(el.value); update(); });
    return el;
  };
  function update() {
    const c = L.checkDay({ shifts, tasks });
    summary.replaceChildren(
      h('div', {}, h('strong', { id: 'tsWorked' }, L.fmtHours(c.worked)), ' hours worked',
        tasks.length ? [' · ', h('strong', {}, L.fmtHours(c.allocated)), ' hours given to tasks'] : null),
      ...c.warnings.map((w) => h('div', { class: 'warning' }, w)));
  }
  function drawShifts() {
    shiftBox.replaceChildren(...shifts.map((s, i) => h('div', { class: 'ts-line', dataset: { shift: i } },
      h('div', { class: 'ts-line-title' }, shifts.length > 1 ? `Shift ${i + 1}` : 'Shift'),
      h('div', { class: 'ts-grid' },
        field('Start', select(['', ...TIME_CHOICES], s.start, (v) => { s.start = v; }, `tsStart${i}`, (v) => v || 'Choose…')),
        field('Finish', select(['', ...TIME_CHOICES], s.finish, (v) => { s.finish = v; }, `tsFinish${i}`, (v) => v || 'Choose…')),
        field('Break', select(BREAK_CHOICES, s.breakMinutes || 0, (v) => { s.breakMinutes = Number(v); }, `tsBreak${i}`, breakLabel))),
      shifts.length > 1 ? h('button', { class: 'btn secondary small', type: 'button', onclick: () => { shifts.splice(i, 1); drawShifts(); update(); } }, 'Remove this shift') : null)));
  }
  function drawTasks() {
    taskBox.replaceChildren(...tasks.map((t, i) => h('div', { class: 'ts-line', dataset: { task: i } },
      h('div', { class: 'ts-grid ts-task' },
        field('Task', select(['', ...cfg.tasks], t.task || '', (v) => { t.task = v; }, `tsTask${i}`, (v) => v || 'Choose…')),
        field('Block or place', select(['', ...cfg.places], t.block || '', (v) => { t.block = v; }, `tsBlock${i}`, (v) => v || 'Choose…')),
        field('Time', select(HOUR_CHOICES, t.hours || 0, (v) => { t.hours = Number(v); }, `tsHours${i}`, hoursLabel))),
      h('button', { class: 'btn secondary small', type: 'button', onclick: () => { tasks.splice(i, 1); drawTasks(); update(); } }, 'Remove this task'))));
  }

  const leaveSel = h('select', { id: 'tsLeave' }, h('option', { value: '' }, 'No leave'), ...optionList(cfg.leaveTypes));
  leaveSel.value = state.leaveType;
  const halfSel = h('select', { id: 'tsLeaveDays' }, h('option', { value: '1' }, 'Whole day'), h('option', { value: '0.5' }, 'Half day'));
  halfSel.value = String(state.leaveDays);
  const halfField = field('How much', halfSel);
  const sync = () => { halfField.hidden = !leaveSel.value; };
  leaveSel.addEventListener('change', () => { state.leaveType = leaveSel.value; sync(); });
  halfSel.addEventListener('change', () => { state.leaveDays = Number(halfSel.value); });
  const comment = h('textarea', { id: 'tsComment', rows: 2, maxlength: 500, placeholder: 'For example: public holiday worked' }, state.comment);
  comment.addEventListener('input', () => { state.comment = comment.value; });

  const save = guarded(saveNow);
  async function saveNow() {
    msg.textContent = '';
    const day = { date, leaveType: state.leaveType, leaveDays: state.leaveType ? state.leaveDays : 0, comment: state.comment.trim(),
      shifts: shifts.filter((s) => s.start || s.finish), tasks: tasks.filter((t) => t.task || t.block || t.hours) };
    if (day.shifts.some((s) => !s.start || !s.finish)) { msg.textContent = 'Choose both a start and a finish time for each shift.'; return; }
    if (day.tasks.some((t) => !t.task)) { msg.textContent = 'Choose the task for each task line.'; return; }
    if (!day.shifts.length && !day.leaveType && !day.tasks.length) { msg.textContent = 'Enter times, a leave type, or both.'; return; }
    if (closed) {
      day.lateReason = reason.value.trim();
      if (!day.lateReason) { msg.textContent = 'This pay period is closed. Say why it is being added or changed.'; return; }
    }
    const c = L.checkDay(day);
    const item = { by: ctx.session().user.UserEmail, day, queuedAt: Date.now() };
    const queue = ((await db.getMeta('tsQueue')) || []).filter((x) => !(x.by === item.by && x.day.date === date));
    await db.setMeta('tsQueue', [...queue, item]);
    await saveDay({ ...day, worked: c.worked, allocated: c.allocated, warnings: c.warnings, edited: existing?.edited, editCount: existing?.editCount || 0,
      entryStatus: existing?.entryStatus || '', pending: true });
    const sent = await flushTimesheets().catch(() => 0);
    const failed = ((await db.getMeta('tsFailed')) || []).filter((x) => x.day.date === date).pop();
    if (failed && !sent) { msg.textContent = failed.error; await db.setMeta('tsFailed', ((await db.getMeta('tsFailed')) || []).filter((x) => x.day.date !== date)); return; }
    toast(sent ? `${dayLabel(date)} saved · ${L.fmtHours(c.worked)} hours` : 'Saved on this device. It will be sent when there is internet.', 'saved');
    ctx.go('#/timesheets/fortnight');
  }

  async function clearDay() {
    msg.textContent = '';
    const pending = ((await db.getMeta('tsQueue')) || []).some((x) => x.by === ctx.session().user.UserEmail && x.day.date === date);
    if (closed && !reason.value.trim()) { msg.textContent = 'This pay period is closed. Say why this day is being cleared (the reason box above).'; return; }
    if (!(await confirmDialog(`Clear ${dayLabel(date)}?`, 'The times, leave and tasks for this day are removed. This is logged.', { ok: 'Clear day', danger: true }))) return;
    try {
      if (pending) await db.setMeta('tsQueue', ((await db.getMeta('tsQueue')) || []).filter((x) => !(x.by === ctx.session().user.UserEmail && x.day.date === date)));
      if (navigator.onLine) await api('timesheetClear', { date, lateReason: closed ? reason.value.trim() : '' });
      else if (!existing.pending) { msg.textContent = 'Clearing a saved day needs an internet connection. Try again when you are online.'; return; }
      const all = (await db.getMeta('tsDays')) || {};
      if (all[me()]) { delete all[me()][date]; await db.setMeta('tsDays', all); }
      toast(`${dayLabel(date)} cleared.`, 'saved');
      ctx.go('#/timesheets/fortnight');
    } catch (e) {
      msg.textContent = e instanceof OfflineError ? 'Could not reach the server. Try again when you are online.' : e.message;
    }
  }

  drawShifts(); drawTasks(); sync(); update();
  mount(ctx.main(),
    h('div', { class: 'card narrow ts-day' },
      h('h1', {}, dayLabel(date)),
      closed ? h('p', { class: 'warning', id: 'tsClosed' }, 'This pay period has closed. You can still fill it in, but say why and it will be marked for checking.') : null,
      existing?.edited ? h('p', { class: 'muted small' }, `Changed after it was first saved (${existing.editCount} time${existing.editCount === 1 ? '' : 's'}).`) : null,
      h('h2', {}, 'Times'), shiftBox,
      h('button', { class: 'btn secondary', type: 'button', id: 'tsAddShift', onclick: () => { shifts.push({ start: '', finish: '', breakMinutes: 0 }); drawShifts(); update(); } }, '+ Add another shift'),
      h('h2', {}, 'Leave'),
      h('div', { class: 'ts-grid' }, field('Leave type', leaveSel), halfField),
      h('h2', {}, 'What you worked on'), taskBox,
      h('button', { class: 'btn secondary', type: 'button', id: 'tsAddTask', onclick: () => { tasks.push({ task: '', block: '', hours: 0 }); drawTasks(); update(); } }, '+ Add a task'),
      field('Comment', comment),
      reason ? field('Why is this being added or changed now?', reason) : null,
      summary, msg,
      existing ? h('p', {}, h('button', { class: 'btn secondary small', type: 'button', id: 'tsClear', onclick: clearDay }, 'Clear this day')) : null,
      h('div', { class: 'row end sticky-actions' }, h('a', { class: 'btn secondary', href: '#/timesheets/fortnight' }, 'Cancel'),
        h('button', { class: 'btn primary big', type: 'button', id: 'tsSave', onclick: save }, 'Save day'))));
}
