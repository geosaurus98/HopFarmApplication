// Leave Application: request leave, see your own requests, and (Owner) approve or decline.
// A request is kept on the tablet first and sent when there is internet.
import * as db from './db.js';
import * as L from './logic.js';
import { api, OfflineError, AuthError } from './sync.js';
import { h, mount, toast, field, confirmDialog, guarded } from './ui.js';
import { loadConfig, dayLabel } from './timesheets.js';

let ctx;
export function initLeave(context) { ctx = context; }

const me = () => String(ctx.session().user.UserEmail).toLowerCase();
const isOwner = () => ctx.session().user.Role === 'Owner';
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dateText = (iso) => (iso ? `${dayLabel(iso)} ${iso.slice(0, 4)}` : '');
const daysText = (n) => `${L.fmtHours(n)} working day${n === 1 ? '' : 's'}`;
export const periodText = (r) => (r.first === r.last
  ? `${dateText(r.first)}${r.firstHalf ? ' (half day)' : ''}`
  : `${dateText(r.first)}${r.firstHalf ? ' (half day)' : ''} to ${dateText(r.last)}${r.lastHalf ? ' (half day)' : ''}`);

const cachedMine = async () => ((await db.getMeta('leaveMine')) || {})[me()] || [];
async function cacheMine(list) {
  const all = (await db.getMeta('leaveMine')) || {};
  all[me()] = list;
  await db.setMeta('leaveMine', all);
}

let flushing = false;
/** Sends requests waiting on this tablet. A request the server refuses is kept in leaveFailed so it is not lost. */
export async function flushLeave() {
  const session = ctx && ctx.session();
  if (flushing || !navigator.onLine || !session) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const item of [...((await db.getMeta('leaveQueue')) || [])]) {
      if (String(item.by).toLowerCase() !== me()) continue;
      try {
        await api('leaveRequest', { request: item.request });
        sent++;
      } catch (e) {
        if (e instanceof OfflineError || e instanceof AuthError) break;
        await db.setMeta('leaveFailed', [...((await db.getMeta('leaveFailed')) || []), { ...item, error: e.message }]);
      }
      await db.setMeta('leaveQueue', ((await db.getMeta('leaveQueue')) || []).filter((x) => x.request.requestId !== item.request.requestId));
    }
  } finally { flushing = false; }
  return sent;
}

const statusPill = (s) => h('span', { class: `pill ${{ Pending: 'warn', Approved: 'complete', Declined: 'cancelled', Cancelled: 'draft' }[s] || ''}` }, s);

// ---------------------------------------------------------------------------
// My leave (and, for the Owner, the requests waiting for a decision)
// ---------------------------------------------------------------------------
export async function viewLeave() {
  const waiting = h('div', { id: 'leaveWaiting' });
  const list = h('div', { id: 'leaveList' });
  const msg = h('p', { class: 'error', id: 'leaveMsg' });
  const queue = ((await db.getMeta('leaveQueue')) || []).filter((x) => String(x.by).toLowerCase() === me());
  const failed = ((await db.getMeta('leaveFailed')) || []).filter((x) => String(x.by).toLowerCase() === me());

  function card(r, actions, showName = false) {
    return h('div', { class: 'card leave-card', dataset: { id: r.id || '' } },
      h('div', { class: 'row wrap' }, h('strong', {}, showName || (r.name && r.person !== me()) ? `${r.name || String(r.person || '').split('@')[0] || 'Someone'} · ${r.type}` : r.type), statusPill(r.status),
        r.pastDated ? h('span', { class: 'pill draft' }, 'After the fact') : null),
      h('div', {}, periodText(r)),
      h('div', { class: 'muted small' }, `${daysText(r.days)} · back at work ${dateText(r.returnDate)}`),
      r.note ? h('div', { class: 'small' }, `Note: ${r.note}`) : null,
      r.status === 'Approved' || r.status === 'Declined' ? h('div', { class: 'small' }, `${r.status} by ${r.decidedBy}${r.approverNote ? `: ${r.approverNote}` : ''}`) : null,
      actions);
  }

  async function act(fn, done) {
    msg.textContent = '';
    if (!navigator.onLine) { msg.textContent = 'This needs an internet connection. Try again when you are online.'; return; }
    try { await fn(); toast(done, 'saved'); await refresh(); } catch (e) { msg.textContent = e instanceof OfflineError ? 'Could not reach the server. Try again when you are online.' : e.message; }
  }

  function drawMine(requests) {
    list.replaceChildren(
      ...queue.map((q) => card({ type: q.request.type, status: 'Pending', first: q.request.first, last: q.request.last, firstHalf: q.request.firstHalf, lastHalf: q.request.lastHalf,
        days: q.request.days || 0, returnDate: L.leaveReturnDate(q.request.last, holidays), note: q.request.note, person: me() }, h('span', { class: 'pill warn' }, 'Waiting to send'))),
      ...failed.map((f) => h('p', { class: 'warning' }, `A request for ${f.request.first} was not accepted: ${f.error}`)),
      ...(requests.length ? requests.map((r) => card({ ...r, person: me() },
        r.status === 'Pending' || r.status === 'Approved' ? h('div', { class: 'row end' }, h('button', {
          class: 'btn secondary small', type: 'button', dataset: { cancel: r.id },
          onclick: async () => {
            if (await confirmDialog(r.status === 'Approved' ? 'Withdraw approved leave?' : 'Withdraw this request?', r.status === 'Approved' ? 'The Owner will be told.' : 'It will not be sent for approval.', { ok: 'Withdraw' })) {
              act(() => api('leaveCancel', { id: r.id }), 'Leave withdrawn.');
            }
          } }, r.status === 'Approved' ? 'Withdraw' : 'Withdraw request')) : null))
        : [h('p', { class: 'muted' }, 'No leave requests in the last 12 months. Tap Request leave to ask for time off.')]));
  }

  function drawWaiting(requests) {
    waiting.replaceChildren(requests.length ? h('div', {}, h('h2', {}, `Waiting for your decision (${requests.length})`),
      ...requests.map((r) => {
        const note = h('input', { type: 'text', maxlength: 500, placeholder: 'Note (optional)', 'aria-label': 'Note to the person' });
        return card(r, h('div', {}, note, h('div', { class: 'row end' },
          h('button', { class: 'btn secondary', type: 'button', dataset: { decline: r.id }, onclick: () => act(() => api('leaveDecide', { id: r.id, decision: 'decline', note: note.value }), 'Declined.') }, 'Decline'),
          h('button', { class: 'btn primary big approve', type: 'button', dataset: { approve: r.id }, onclick: () => act(() => api('leaveDecide', { id: r.id, decision: 'approve', note: note.value }), 'Approved.') }, 'Approve'))), true);
      })) : null);
  }

  let holidays = [];
  async function refresh() {
    holidays = (await loadConfig()).holidays || [];
    drawMine(await cachedMine());
    if (!navigator.onLine) return;
    try {
      await flushLeave();
      const res = await api('leaveList', { scope: 'mine' });
      await cacheMine(res.requests);
      queue.length = 0; queue.push(...((await db.getMeta('leaveQueue')) || []).filter((x) => String(x.by).toLowerCase() === me()));
      drawMine(res.requests);
      if (isOwner()) drawWaiting((await api('leaveList', { scope: 'pending' })).requests);
    } catch (e) { /* offline: what is on the tablet is shown */ }
  }

  mount(ctx.main(),
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Leave Application', h('a', { class: 'btn secondary small', id: 'leaveHelp', href: '#/help/timesheets', style: { marginLeft: '.75rem' } }, '? Help')), h('p', { class: 'muted' }, 'Ask for leave and see what has been decided. The Owner approves it.'))),
    h('div', { class: 'actions' }, h('a', { class: 'btn primary big', id: 'leaveNew', href: '#/timesheets/leave/new' }, 'Request leave')),
    msg, waiting, h('h2', {}, 'My leave (last 12 months)'), list);
  drawMine(await cachedMine());
  await refresh();
}

// ---------------------------------------------------------------------------
// The request form
// ---------------------------------------------------------------------------
export async function viewLeaveForm() {
  const cfg = await loadConfig();
  const holidays = cfg.holidays || [];
  const state = { type: '', first: '', last: '', firstHalf: false, lastHalf: false, days: null };
  const msg = h('p', { class: 'error', id: 'leaveFormMsg' });
  const info = h('div', { class: 'ts-summary', id: 'leaveInfo', 'aria-live': 'polite' }, 'Choose the first and last day.');
  const typeSel = h('select', { id: 'lvType' }, h('option', { value: '' }, 'Choose…'), ...cfg.leaveTypes.map((t) => h('option', { value: t }, t)));
  const first = h('input', { type: 'date', id: 'lvFirst' });
  const last = h('input', { type: 'date', id: 'lvLast' });
  const firstHalf = h('input', { type: 'checkbox', id: 'lvFirstHalf', class: 'checkbox' });
  const lastHalf = h('input', { type: 'checkbox', id: 'lvLastHalf', class: 'checkbox' });
  const days = h('input', { type: 'number', id: 'lvDays', min: 0.5, step: 0.5, inputmode: 'decimal' });
  const note = h('textarea', { id: 'lvNote', rows: 2, maxlength: 500, placeholder: 'Optional' });
  const lastField = field('Last day', last);
  const lastHalfRow = h('label', { class: 'check-row', for: 'lvLastHalf' }, lastHalf, h('span', {}, 'The last day is a half day'));
  let touchedDays = false;

  function update() {
    state.first = first.value; state.last = last.value || first.value; state.firstHalf = firstHalf.checked; state.lastHalf = lastHalf.checked;
    const single = !!state.first && state.first === state.last;
    lastHalfRow.hidden = single; if (single) lastHalf.checked = false;
    if (!state.first) { info.textContent = 'Choose the first and last day.'; return; }
    if (state.last < state.first) { info.textContent = 'The last day cannot be before the first day.'; return; }
    const auto = L.leaveWorkingDays(state.first, state.last, state.firstHalf, !single && state.lastHalf, holidays);
    if (!touchedDays) days.value = auto;
    const skipped = holidays.filter((x) => x.date >= state.first && x.date <= state.last && L.isWorkingDay(x.date, []));
    info.replaceChildren(h('div', {}, h('strong', { id: 'lvDaysText' }, daysText(Number(days.value) || 0)), ` · back at work ${dateText(L.leaveReturnDate(state.last, holidays))}`),
      state.first < todayIso() ? h('div', { class: 'small' }, 'These days have already passed. It will be recorded after the fact and the Owner still approves it.') : null,
      ...skipped.map((x) => h('div', { class: 'small' }, `${dayLabel(x.date)} is ${x.name || 'a public holiday'}: not counted.`)));
  }
  for (const el of [first, last, firstHalf, lastHalf]) el.addEventListener('change', update);
  first.addEventListener('change', () => { if (!last.value || last.value < first.value) last.value = first.value; update(); });
  days.addEventListener('input', () => { touchedDays = true; update(); });

  const submit = guarded(submitNow);
  async function submitNow() {
    msg.textContent = '';
    update();
    if (!typeSel.value) { msg.textContent = 'Choose the type of leave.'; return; }
    if (!state.first) { msg.textContent = 'Choose the first and last day.'; return; }
    if (state.last < state.first) { msg.textContent = 'The last day cannot be before the first day.'; return; }
    const n = Number(days.value);
    if (!(n >= 0.5)) { msg.textContent = 'There are no working days in that period. Choose different days.'; return; }
    const request = { requestId: L.uuid(), type: typeSel.value, first: state.first, last: state.last, firstHalf: state.firstHalf,
      lastHalf: state.first === state.last ? false : state.lastHalf, days: n, note: note.value.trim() };
    await db.setMeta('leaveQueue', [...((await db.getMeta('leaveQueue')) || []), { by: ctx.session().user.UserEmail, request }]);
    const sent = await flushLeave().catch(() => 0);
    const failed = ((await db.getMeta('leaveFailed')) || []).filter((x) => x.request.requestId === request.requestId).pop();
    if (failed && !sent) {
      msg.textContent = failed.error;
      await db.setMeta('leaveFailed', ((await db.getMeta('leaveFailed')) || []).filter((x) => x.request.requestId !== request.requestId));
      return;
    }
    toast(sent ? 'Leave request sent. The Owner will decide.' : 'Saved on this device. It will be sent when there is internet.', 'saved');
    ctx.go('#/timesheets/leave');
  }

  mount(ctx.main(),
    h('div', { class: 'card narrow ts-day' },
      h('h1', {}, 'Request leave'),
      field('Type of leave', typeSel),
      field('First day', first),
      h('label', { class: 'check-row', for: 'lvFirstHalf' }, firstHalf, h('span', {}, 'The first day is a half day')),
      lastField, lastHalfRow,
      field('Working days', days, { hint: 'Worked out for you (weekends and public holidays are skipped). Change it only if it is wrong.' }),
      info,
      field('Note', note),
      msg,
      h('div', { class: 'row end sticky-actions' }, h('a', { class: 'btn secondary', href: '#/timesheets/leave' }, 'Cancel'),
        h('button', { class: 'btn primary big', type: 'button', id: 'lvSend', onclick: submit }, 'Send request'))));
  update();
}
