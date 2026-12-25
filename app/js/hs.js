// Health & Safety report forms: near-miss, safety observation, new hazard.
// A report is saved on the device first, then sent; the server numbers and emails it.
import * as db from './db.js';
import * as L from './logic.js';
import { api, OfflineError, AuthError } from './sync.js';
import { h, mount, toast, field, guarded, confirmDialog } from './ui.js';

let ctx;
export function initHs(context) { ctx = context; }

export const IMMEDIATE_ACTIONS = Object.freeze(['Stop work and report immediately', 'Use caution and report', 'Carry on working and report']);
export const NEAR_MISS_KINDS = Object.freeze(['Unsafe conditions', 'Unsafe act', 'Unsafe equipment', 'Unsafe use of equipment']);
export const OBSERVATION_REASONS = Object.freeze(['Reduced risk of injury', 'Prevented an injury', 'Good use of PPE', 'Protected equipment or plant',
  'Encouraged safety culture', 'Looking out for others', 'Other reason']);
export const WHO_INVOLVED = Object.freeze(['Employee', 'Casual worker', 'Contractor', 'Visitor', 'Other']);
export const SEVERITIES = Object.freeze(['No harm', 'First aid', 'Minor injury', 'Major injury']);
export const TREATMENTS = Object.freeze(['Nil', 'First aid', 'Medical attention', 'Emergency services']);
export const IMMEDIATE_CAUSES = Object.freeze(['Inadequate guarding', 'Fatigue', 'Defective tools or equipment', 'Hazardous arrangements',
  'Unsafe conditions', 'Unsafe design', 'Poor housekeeping', 'Environmental conditions', 'Error in judgement or carelessness']);
export const SUBSTANDARD_ACTS = Object.freeze(['Operating without authority', 'Overloading equipment', 'Disabling safety devices', 'Using unsafe equipment',
  'Not using supplied PPE', 'Not using lockout or isolation', 'Unsafe positioning', 'Unsafe act, distraction or horseplay']);
export const LIKELIHOODS = Object.freeze([
  ['Rarely', 'once per 10 years'], ['Unlikely', 'could occur but is unlikely'], ['Possible', 'every 1 to 5 years'],
  ['Probable', 'will happen in the next year'], ['Almost certain', 'will happen soon']]);
export const CONSEQUENCES = Object.freeze(['Insignificant', 'Minor', 'Moderate', 'Major', 'Catastrophic']);

/** Likelihood x consequence (1 to 5 each): green up to 4, amber 5 to 9, red 10 and over. */
export function riskOf(likelihood, consequence) {
  const l = LIKELIHOODS.findIndex(([n]) => n === likelihood) + 1;
  const c = CONSEQUENCES.indexOf(consequence) + 1;
  if (!l || !c) return null;
  const rating = l * c;
  return { rating, colour: L.riskBand(rating).colour }; // shared rule: logic.js RISK_BANDS
}

const nowLocal = () => {
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};

const radios = (name, options, id) => h('div', { class: 'choice-list', id },
  options.map(([value, hint], i) => h('label', { class: 'check-row' },
    h('input', { type: 'radio', name, value, class: 'checkbox' }), h('span', {}, value, hint ? h('small', { class: 'muted' }, ` (${hint})`) : null))));
const checks = (name, options, id) => h('div', { class: 'choice-list', id },
  options.map((o) => h('label', { class: 'check-row' }, h('input', { type: 'checkbox', name, value: o, class: 'checkbox' }), h('span', {}, o))));
const picked = (root, name) => [...root.querySelectorAll(`input[name="${name}"]:checked`)].map((i) => i.value);

const FORMS = {
  'near-miss': { title: 'Near-miss Form', help: 'A near miss is something that could have caused harm or damage, but didn\'t.', anon: true },
  observation: { title: 'Safety Observation Form', help: 'Record good safety behaviour you have seen.', anon: true },
  accident: { title: 'Accident Form', help: 'Report within 24 hours. For a major injury or emergency call 111 first, then contact Jason.', anon: false },
  hazard: { title: 'New Hazard Form', help: 'Report a hazard. An admin will check it before it goes on the Hazard Register.', anon: false },
};
export const FORM_OF_PATH = Object.freeze({ 'near-miss': 'near-miss', observation: 'observation', accident: 'accident', 'new-hazard': 'hazard' });

const SVG = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

/** A simple front or back body outline. `marks` are [{x,y}] in percent; with `onChange` the person can tap to add or remove marks. */
export function bodyDiagram(view, marks, onChange) {
  const svg = svgEl('svg', { viewBox: '0 0 100 200', class: 'body-svg', role: 'img', 'aria-label': `${view} of the body` });
  const body = { fill: '#f1ece4', stroke: '#555', 'stroke-width': 1.5 };
  svg.append(svgEl('circle', { cx: 50, cy: 14, r: 11, ...body }), svgEl('rect', { x: 34, y: 27, width: 32, height: 66, rx: 8, ...body }),
    svgEl('rect', { x: 17, y: 29, width: 14, height: 62, rx: 7, ...body }), svgEl('rect', { x: 69, y: 29, width: 14, height: 62, rx: 7, ...body }),
    svgEl('rect', { x: 35, y: 92, width: 13, height: 98, rx: 6, ...body }), svgEl('rect', { x: 52, y: 92, width: 13, height: 98, rx: 6, ...body }));
  const dots = svgEl('g');
  svg.append(dots);
  const draw = () => {
    dots.replaceChildren();
    marks.forEach((m, i) => {
      const c = svgEl('circle', { cx: m.x, cy: m.y / 100 * 200, r: 4, fill: '#d32f2f', stroke: '#fff', 'stroke-width': 1 });
      if (onChange) c.addEventListener('click', (e) => { e.stopPropagation(); marks.splice(i, 1); draw(); onChange(); });
      dots.append(c);
    });
  };
  if (onChange) {
    svg.addEventListener('click', (e) => {
      const r = svg.getBoundingClientRect();
      if (marks.length >= 10) return;
      marks.push({ x: Math.round((e.clientX - r.left) / r.width * 100), y: Math.round((e.clientY - r.top) / r.height * 100) });
      draw(); onChange();
    });
  }
  draw();
  return svg;
}

let hsConfig = { allowAnonymous: false };
let hsRefreshAt = 0;
async function refreshHsConfig() {
  try {
    const res = await api('hsConfig');
    hsConfig = { allowAnonymous: !!res.allowAnonymous };
    await db.setMeta('hsConfig', hsConfig);
    hsRefreshAt = Date.now();
  } catch (e) { /* keep what we have */ }
}
/** Opens at once from the saved setting; the server's answer is fetched quietly. Only the first time does it wait (up to 4 s). */
async function loadConfig() {
  const cached = await db.getMeta('hsConfig');
  if (cached) hsConfig = cached;
  if (!navigator.onLine) return;
  if (cached) { if (Date.now() - hsRefreshAt > 30000) refreshHsConfig(); return; }
  await Promise.race([refreshHsConfig(), new Promise((r) => setTimeout(r, 4000))]);
}

export async function viewHsForm(path) {
  const type = FORM_OF_PATH[path];
  const form = FORMS[type];
  await loadConfig();
  const msg = h('p', { class: 'error', role: 'alert' });
  const when = h('input', { id: 'hsWhen', type: 'datetime-local', value: nowLocal() });
  const where = h('input', { id: 'hsWhere', type: 'text', placeholder: 'e.g. Kiln, Block 3' });
  const anon = hsConfig.allowAnonymous && form.anon
    ? h('input', { id: 'hsAnon', type: 'checkbox', class: 'checkbox' }) : null;
  const text = (id, rows = 3) => h('textarea', { id, rows });

  let body; let collect; let lead = [];
  if (type === 'near-miss') {
    const action = radios('immediateAction', IMMEDIATE_ACTIONS.map((a) => [a]), 'hsAction');
    const kinds = checks('kinds', NEAR_MISS_KINDS, 'hsKinds');
    const what = text('hsWhat'); const prevented = text('hsPrevented');
    body = [field('What to do now', action), field('Type (tick any)', kinds),
      field('What happened, or could have happened?', what), field('What did you do to stop it happening again?', prevented)];
    collect = () => ({ immediateAction: picked(action, 'immediateAction')[0] || '', kinds: picked(kinds, 'kinds'), what: what.value, prevented: prevented.value });
  } else if (type === 'observation') {
    const who = text('hsWho'); const reasons = checks('reasons', OBSERVATION_REASONS, 'hsReasons');
    const told = h('input', { id: 'hsTold', type: 'checkbox', class: 'checkbox' });
    body = [field('Who did you see and what were they doing?', who), field('How is this positive for safety? (tick any)', reasons),
      h('label', { class: 'check-row', for: 'hsTold' }, told, h('span', {}, 'I told the person'))];
    collect = () => ({ who: who.value, reasons: picked(reasons, 'reasons'), toldPerson: told.checked });
  } else if (type === 'accident') {
    const people = h('input', { id: 'hsPeople', type: 'text', placeholder: 'Name(s)' });
    const site = h('input', { id: 'hsSite', type: 'text', placeholder: 'e.g. Main farm' });
    lead = [field('Which property or site?', site, { hint: 'The property it happened on, e.g. Main farm.' })];
    const who = radios('who', WHO_INVOLVED.map((x) => [x]), 'hsWho');
    const what = text('hsWhat', 5);
    const sev = radios('severity', SEVERITIES.map((x) => [x]), 'hsSeverity');
    const treat = radios('treatment', TREATMENTS.map((x) => [x]), 'hsTreatment');
    const details = text('hsTreatmentDetails'); const by = h('input', { id: 'hsTreatedBy', type: 'text' });
    const front = []; const back = [];
    const count = h('p', { class: 'muted small', id: 'hsMarkCount' });
    const upd = () => { count.textContent = `${front.length + back.length} mark(s). Tap the body to mark where; tap a mark to remove it.`; };
    upd();
    const diagram = h('div', { class: 'body-pair', id: 'hsBody' },
      h('figure', {}, bodyDiagram('front', front, upd), h('figcaption', {}, 'Front')),
      h('figure', {}, bodyDiagram('back', back, upd), h('figcaption', {}, 'Back')));
    const causes = checks('immediateCauses', IMMEDIATE_CAUSES, 'hsCauses'); const acts = checks('substandardActs', SUBSTANDARD_ACTS, 'hsActs');
    const actions = text('hsActions');
    body = [field('Person(s) involved', people), field('Who was involved?', who), field('Describe what happened', what),
      field('How serious was it?', sev), field('Treatment', treat), field('Brief description of the treatment', details), field('Treated by', by),
      field('Where on the body', diagram), count,
      field('Immediate causes (tick all that apply)', causes), field('Substandard acts (tick all that apply)', acts),
      field('Immediate actions to stop it happening again', actions)];
    collect = () => ({ people: people.value, who: picked(who, 'who')[0] || '', site: site.value, what: what.value,
      severity: picked(sev, 'severity')[0] || '', treatment: picked(treat, 'treatment')[0] || '', treatmentDetails: details.value, treatedBy: by.value,
      bodyMarks: [...front.map((m) => ({ view: 'front', ...m })), ...back.map((m) => ({ view: 'back', ...m }))],
      immediateCauses: picked(causes, 'immediateCauses'), substandardActs: picked(acts, 'substandardActs'), immediateActions: actions.value });
  } else {
    const desc = text('hsDesc'); const wrong = text('hsWrong'); const controls = text('hsControls');
    const like = radios('likelihood', LIKELIHOODS, 'hsLikelihood');
    const cons = radios('consequence', CONSEQUENCES.map((c) => [c]), 'hsConsequence');
    const rating = h('p', { id: 'hsRating', class: 'rating-badge' });
    const update = () => {
      const r = riskOf(picked(like, 'likelihood')[0], picked(cons, 'consequence')[0]);
      rating.textContent = r ? `Risk rating ${r.rating}: ${r.colour}` : '';
      rating.className = `rating-badge ${r ? r.colour.toLowerCase() : ''}`;
    };
    like.addEventListener('change', update); cons.addEventListener('change', update);
    body = [field('Brief description of the hazard', desc), field('What could go wrong?', wrong),
      field('How likely is it?', like), field('How bad could it be?', cons), rating,
      field('How can we get rid of it or make it safer? (control measures)', controls)];
    collect = () => ({ description: desc.value, whatCouldGoWrong: wrong.value, likelihood: picked(like, 'likelihood')[0] || '',
      consequence: picked(cons, 'consequence')[0] || '', controls: controls.value });
  }

  const submit = guarded(submitNow);
  async function submitNow(e) {
    e.preventDefault();
    msg.textContent = '';
    const report = { type, reportId: L.uuid(), eventDate: new Date(when.value || Date.now()).toISOString(),
      location: where.value.trim(), anonymous: !!(anon && anon.checked), ...collect() };
    const problem = checkReport(report);
    if (problem) { msg.textContent = problem; return; }
    const queue = (await db.getMeta('hsQueue')) || [];
    await db.setMeta('hsQueue', [...queue, { by: ctx.session().user.UserEmail, report }]);
    const sent = await flushHsReports().catch(() => 0);
    toast(sent ? 'Report sent. Thank you.' : 'Saved on this device. It will be sent when there is internet.', 'saved');
    ctx.go('#/hs');
  }

  mount(ctx.main(),
    h('form', { class: `card narrow hs-form hs-${path}`, id: 'hsForm', onsubmit: submit, novalidate: true },
      h('h1', {}, form.title), h('p', { class: 'muted' }, form.help),
      type === 'accident'
        ? [field('Date and time of the accident', when, { hint: 'When it happened, not when you are filling in this report.' }), ...lead,
          field('Where on the property?', where, { hint: 'The exact spot, e.g. Kiln, Block 3, packing shed.' })]
        : [field('Date and time', when), field('Location', where)],
      ...body,
      anon ? h('label', { class: 'check-row', for: 'hsAnon' }, anon, h('span', {}, 'Send without my name')) : null,
      msg,
      h('div', { class: 'row end sticky-actions' }, h('a', { class: 'btn secondary', href: '#/hs' }, 'Cancel'),
        h('button', { class: 'btn primary big', type: 'submit', id: 'hsSend' }, 'Send report'))));
}

/** The same checks the server makes, so people can fix mistakes before leaving the screen. */
export function checkReport(r) {
  if (!r.location) return 'Say where it happened.';
  if (r.type === 'near-miss') {
    if (!r.immediateAction) return 'Choose what to do now.';
    if (!r.kinds.length) return 'Tick what kind of near-miss it was.';
    if (!r.what.trim()) return 'Say what happened, or could have happened.';
  } else if (r.type === 'accident') {
    if (!r.people.trim()) return 'Say who was involved.';
    if (!r.who) return 'Choose who was involved.';
    if (!r.what.trim()) return 'Describe what happened.';
    if (!r.severity) return 'Choose how serious it was.';
    if (!r.treatment) return 'Choose the treatment given.';
  } else if (r.type === 'observation') {
    if (!r.who.trim()) return 'Say who you saw and what they were doing.';
    if (!r.reasons.length) return 'Tick how this is positive for safety.';
  } else {
    if (!r.description.trim()) return 'Describe the hazard.';
    if (!r.whatCouldGoWrong.trim()) return 'Say what could go wrong.';
    if (!r.likelihood) return 'Choose how likely it is.';
    if (!r.consequence) return 'Choose how bad it could be.';
  }
  return '';
}

let flushing = false;
/** Sends this person's waiting reports. Returns how many were sent. Others' reports wait for them to sign in. */
export async function flushHsReports() {
  const session = ctx && ctx.session();
  if (flushing || !navigator.onLine || !session) return 0;
  flushing = true;
  let sent = 0;
  try {
    const me = String(session.user.UserEmail).toLowerCase();
    for (const item of [...((await db.getMeta('hsQueue')) || [])]) {
      if (String(item.by).toLowerCase() !== me) continue;
      try {
        await api('hsReport', { report: item.report });
        sent++;
      } catch (e) {
        if (e instanceof OfflineError || e instanceof AuthError) break;
        const failed = (await db.getMeta('hsFailed')) || [];
        await db.setMeta('hsFailed', [...failed, { ...item, error: e.message }]); // keep, so it is not lost
      }
      const queue = ((await db.getMeta('hsQueue')) || []).filter((x) => x.report.reportId !== item.report.reportId);
      await db.setMeta('hsQueue', queue);
    }
  } finally { flushing = false; }
  return sent;
}

// ---------------------------------------------------------------------------
// Admins: the list of reports, and a print view laid out like the paper form.
// ---------------------------------------------------------------------------
const TYPE_LABEL = { 'near-miss': 'Near-miss', observation: 'Safety observation', hazard: 'New hazard', accident: 'Accident / incident' };
const when = (v) => { const d = new Date(v); return isNaN(d.getTime()) ? String(v || '') : d.toLocaleString('en-NZ', { dateStyle: 'medium', timeStyle: 'short' }); };
let listCache = [];
let listCan = { manager: true, gm: true }; // what this person may do on page 2 (from the server)

const WAITING_STATUSES = ['Reported', 'Open', 'Waiting for approval'];
/**
 * How many H&S reports are waiting to be checked (new, open, or a hazard waiting for approval). For Admins and Owners;
 * 0 for everyone else. Uses the last count kept on the tablet when offline.
 */
export async function hsWaitingCount() {
  const session = ctx && ctx.session();
  if (!session || !L.isAdminRole(session.user.Role)) return 0;
  const key = 'hsWaiting';
  const cached = (await db.getMeta(key)) || {};
  if (!navigator.onLine) return cached.n || 0;
  try {
    const res = await api('hsList');
    const n = res.reports.filter((r) => WAITING_STATUSES.includes(r.status)).length;
    await db.setMeta(key, { n });
    return n;
  } catch (e) { return cached.n || 0; }
}

export async function viewHsReports() {
  if (!ctx.session() || !L.isAdminRole(ctx.session().user.Role)) return ctx.go('#/hs');
  const list = h('div', { id: 'hsReports' }, h('p', { class: 'muted' }, 'Loading…'));
  mount(ctx.main(), h('h1', {}, 'H&S Reports'), list);
  try {
    const res = await api('hsList'); listCache = res.reports; if (res.can) listCan = res.can;
  } catch (e) {
    list.replaceChildren(h('p', { class: 'error' }, e instanceof OfflineError ? 'You need internet to see the reports.' : e.message));
    return;
  }
  if (!listCache.length) { list.replaceChildren(h('p', { class: 'muted' }, 'No reports yet. They appear here as soon as someone sends one.')); return; }
  const row = (r) => h('a', { class: 'report-row', href: `#/hs/report/${r.id}` },
    h('strong', {}, r.number), ' ', statusBadge(r.status),
    r.details.late ? h('span', { class: 'pill late' }, 'Late report') : null,
    h('div', { class: 'muted small' }, `${TYPE_LABEL[r.type] || r.type} · ${when(r.eventDate)} · ${r.reportedBy}`),
    h('div', {}, r.summary));
  const groupOf = (r) => (r.status === 'Reported' ? 'new' : r.status === 'Open' || r.status === 'Waiting for approval' ? 'open' : r.status === 'In review' ? 'progress' : 'closed');
  const section = (key, title, cls, collapsed) => {
    const items = listCache.filter((r) => groupOf(r) === key);
    const head = h('span', { class: `pill ${cls}` }, `${title} (${items.length})`);
    const body = h('div', { class: 'report-list' }, items.length ? items.map(row) : h('p', { class: 'muted small' }, 'None.'));
    return collapsed
      ? h('details', { class: 'report-group', id: `hsGroup-${key}` }, h('summary', {}, head), body)
      : h('section', { class: 'report-group', id: `hsGroup-${key}` }, h('h2', { class: 'report-group-head' }, head), body);
  };
  list.replaceChildren(section('open', '● Open: still to be completed', 'awaiting'), section('new', '★ New: just reported, not yet looked at', 'fresh'), section('progress', '◐ In progress: being reviewed', 'progress'),
    section('closed', '✓ Closed', 'complete', true));
}

/** Coloured status: amber = still to be completed, blue = being reviewed, green = done. */
const STATUS_LOOK = { Reported: ['fresh', '★ '], Reviewed: ['complete', '✓ '], Open: ['awaiting', '● '], 'In review': ['progress', '◐ '], Closed: ['complete', '✓ '], 'Waiting for approval': ['awaiting', '● '],
  'On register': ['complete', '✓ '], Declined: ['cancelled', ''] };
const statusBadge = (status) => { const [cls, mark] = STATUS_LOOK[status] || ['', '']; return h('span', { class: `pill ${cls}`, 'data-status': status }, `${mark}${status}`); };

const line = (label, value) => h('tr', {}, h('th', {}, label), h('td', {}, value === undefined || value === '' ? '—' : value instanceof Node ? value : Array.isArray(value) ? (value.join(', ') || '—') : String(value)));

export async function viewHsReport(id) {
  if (!ctx.session() || !L.isAdminRole(ctx.session().user.Role)) return ctx.go('#/hs');
  if (!listCache.length) { try { const res = await api('hsList'); listCache = res.reports; if (res.can) listCan = res.can; } catch (e) { return ctx.go('#/hs/reports'); } }
  const r = listCache.find((x) => x.id === id);
  if (!r) return ctx.go('#/hs/reports');
  const d = r.details;
  const rows = [line('Report number', r.number), line('Status', statusBadge(r.status)), line('Reported by', r.reportedBy), line('Date and time of event', when(r.eventDate)),
    line('Reported on', when(r.reportedAt)), line(r.type === 'accident' ? 'Where on the property' : 'Location', r.location)];
  if (r.type === 'accident') {
    rows.push(line('Person(s) involved', d.people), line('Who', d.who), line('Property / site', d.site), line('What happened', d.what),
      line('Severity', d.severity), line('Treatment', d.treatment), line('Treatment details', d.treatmentDetails), line('Treated by', d.treatedBy),
      line('Immediate causes', d.immediateCauses), line('Substandard acts', d.substandardActs), line('Immediate actions', d.immediateActions));
  } else if (r.type === 'near-miss') {
    rows.push(line('What to do now', d.action), line('Type', d.kinds), line('What happened', d.what), line('Done to prevent it', d.prevented));
  } else if (r.type === 'observation') {
    rows.push(line('Who and what', d.who), line('Positive because', d.reasons), line('Told the person', d.toldPerson));
  } else {
    rows.push(line('Hazard', d.description), line('What could go wrong', d.whatCouldGoWrong), line('Likelihood', d.likelihood),
      line('Consequence', d.consequence), line('Risk rating', `${d.rating} (${d.colour})`), line('Control measures', d.controls));
  }
  if (r.type === 'accident' && d.review) {
    const v = d.review;
    rows.push(line('PAGE 2 · New significant risk identified', v.newRisk), line('Formal investigation needed', v.investigation), line('Notifiable to WorkSafe', v.notifiable === 'Yes' ? `Yes. Notified ${v.notifiedOn || '—'}, reference ${v.notifyRef || '—'}` : v.notifiable),
      line('Actions to prevent it happening again', v.preventActions),
      line('Corrective actions', (v.actions || []).map((a) => `${a.action} — ${a.person || 'no one'}; due ${a.due || '—'}; ${a.done ? `done ${a.done}` : 'not done'}`)),
      line('General manager comments', v.gmComments), line('Health and Safety comments', v.hsComments),
      line('Signed off', v.signedBy ? `${v.signedBy}, ${v.signedPosition}, ${v.signedOn}` : 'Not yet signed off'));
  }
  const flags = [d.late ? 'Late report: made more than 24 hours after the event.' : '', d.majorInjury ? 'Major injury: a formal investigation is required.' : ''].filter(Boolean);
  mount(ctx.main(),
    h('div', { class: 'card print-sheet', id: 'hsPrint' },
      h('h1', {}, `${TYPE_LABEL[r.type] || r.type} report ${r.number}`),
      ...flags.map((f) => h('p', { class: 'error' }, f)),
      h('table', { class: 'print-table' }, h('tbody', {}, rows)),
      r.type === 'accident' && d.bodyMarks && d.bodyMarks.length ? h('div', { class: 'body-pair' },
        ['front', 'back'].map((v) => h('figure', {}, bodyDiagram(v, d.bodyMarks.filter((m) => m.view === v), null), h('figcaption', {}, v[0].toUpperCase() + v.slice(1))))) : null,
      h('div', { class: 'row end no-print' }, h('button', { class: 'btn primary', id: 'hsPrintBtn', onclick: () => window.print() }, 'Print')),
      r.type === 'hazard' && r.status === 'Waiting for approval' ? reviewPanel(r) : null,
      r.status === 'Reported' ? markReviewed(r) : null,
      r.type === 'accident' ? accidentPage2(r) : null));
}

/** Near-miss and observation: an admin marks it reviewed so it leaves the "New" section. */
function markReviewed(r) {
  const msg = h('p', { class: 'error', role: 'alert' });
  return h('section', { class: 'no-print review-panel', id: 'markReviewed' },
    h('h2', {}, 'Reviewed?'), h('p', { class: 'muted small' }, 'Mark it reviewed once someone has looked at it and dealt with it.'), msg,
    h('div', { class: 'row end' }, h('button', { class: 'btn primary', type: 'button', id: 'markReviewedBtn', onclick: async () => {
      try { await api('hsMarkReviewed', { reportId: r.id }); listCache = []; toast('Marked as reviewed.', 'saved'); ctx.go('#/hs/reports'); }
      catch (e) { msg.textContent = e instanceof OfflineError ? 'You need internet to do this.' : e.message; }
    } }, 'Mark as reviewed')));
}

/** Accident page 2: the supervisor, H&S or general manager (an Admin or Owner) records the review and signs off. */
function accidentPage2(r) {
  const d = r.details; const v = d.review || {};
  const closed = r.status === 'Closed';
  const yesNo = (name, id, value) => {
    const el = radios(name, [['Yes'], ['No']], id);
    const pick = el.querySelector(`input[value="${value}"]`); if (pick) pick.checked = true;
    if (closed) el.querySelectorAll('input').forEach((i) => { i.disabled = true; });
    return el;
  };
  const investigation = yesNo('investigation', 'p2Investigation', v.investigation || (d.majorInjury ? 'Yes' : ''));
  const newRisk = yesNo('newRisk', 'p2NewRisk', v.newRisk);
  const notifiable = yesNo('notifiable', 'p2Notifiable', v.notifiable);
  const area = (id, value, rows = 3) => h('textarea', { id, rows, disabled: closed }, value || '');
  const prevent = area('p2Prevent', v.preventActions);
  const gm = area('p2Gm', v.gmComments, 2);
  const hsc = area('p2Hs', v.hsComments, 2);
  const notifiedOn = h('input', { id: 'p2NotifiedOn', type: 'date', value: v.notifiedOn || '', disabled: closed });
  const notifyRef = h('input', { id: 'p2NotifyRef', type: 'text', placeholder: 'WorkSafe reference number', value: v.notifyRef || '', disabled: closed });
  const worksafe = h('div', { id: 'p2WorkSafe', class: 'review-sub' },
    h('p', { class: 'small' }, 'Fatality or serious harm: call WorkSafe straight away on 0800 030 040. Otherwise notify at worksafe.govt.nz.'),
    field('Date WorkSafe was notified', notifiedOn), field('WorkSafe reference', notifyRef));
  const syncWorksafe = () => { worksafe.hidden = picked(notifiable, 'notifiable')[0] !== 'Yes'; };
  notifiable.addEventListener('change', syncWorksafe); syncWorksafe();
  const position = h('input', { id: 'p2Position', type: 'text', placeholder: 'e.g. General Manager', value: v.signedPosition || '', disabled: closed });
  const body = h('tbody', {});
  const addRow = (a = {}) => {
    const mk = (cls, type, val, ph) => h('input', { class: cls, type, value: val || '', placeholder: ph || '', disabled: closed || (cls === 'p2-done' && !listCan.manager) });
    body.append(h('tr', {}, h('td', {}, mk('p2-action', 'text', a.action, 'Action')), h('td', {}, mk('p2-person', 'text', a.person, 'Who')),
      h('td', {}, mk('p2-due', 'date', a.due)), h('td', {}, mk('p2-done', 'date', a.done))));
  };
  (v.actions && v.actions.length ? v.actions : [{}, {}]).forEach(addRow);
  const msg = h('p', { class: 'error', role: 'alert', id: 'p2Msg' });
  const collect = (close) => ({
    reportId: r.id, close, newRisk: picked(newRisk, 'newRisk')[0] || '', investigation: picked(investigation, 'investigation')[0] || '',
    notifiable: picked(notifiable, 'notifiable')[0] || '', preventActions: prevent.value, gmComments: gm.value, hsComments: hsc.value, signedPosition: position.value, notifiedOn: notifiedOn.value, notifyRef: notifyRef.value,
    actions: [...body.querySelectorAll('tr')].map((tr) => ({ action: tr.querySelector('.p2-action').value, person: tr.querySelector('.p2-person').value,
      due: tr.querySelector('.p2-due').value, done: tr.querySelector('.p2-done').value })),
  });
  async function send(payload, okText) {
    msg.textContent = '';
    try {
      await api('hsAccidentReview', payload);
      listCache = [];
      toast(okText, 'saved');
      await viewHsReport(r.id);
    } catch (e) { msg.textContent = e instanceof OfflineError ? 'You need internet to do this.' : e.message; }
  }
  return h('section', { class: 'no-print review-panel', id: 'accidentPage2' },
    h('h2', {}, 'Page 2: review and sign-off'),
    h('p', { class: 'muted small' }, 'For the supervisor, H&S or general manager.'),
    d.majorInjury ? h('p', { class: 'warning' }, 'Major injury: a formal investigation is required.') : null,
    field('Has a new significant risk been identified?', newRisk, { hint: 'If yes: a formal investigation, a Risk Identification Form with controls, and add it to the Hazard Register.' }),
    field('Formal investigation needed?', investigation),
    field('Notifiable to WorkSafe?', notifiable), worksafe,
    field('Actions required to prevent it happening again', prevent),
    h('h3', {}, 'Corrective actions'),
    h('div', { class: 'table-wrap' }, h('table', { class: 'p2-table' },
      h('thead', {}, h('tr', {}, ['Action', 'Responsible person', 'Complete by', 'Done on'].map((t) => h('th', {}, t)))), body)),
    closed ? null : h('button', { class: 'btn secondary', type: 'button', id: 'p2AddRow', onclick: () => addRow() }, '+ Add action'),
    field('General manager comments', gm), field('Health and Safety comments', hsc),
    listCan.manager ? field('Your position (to sign off)', position)
      : h('p', { class: 'muted small', id: 'p2NoSignOff' }, 'Only the General Manager or the Health & Safety Manager can mark actions complete and sign off. You can still save your changes.'),
    closed ? h('p', { class: 'muted' }, `Signed off by ${v.signedBy}, ${v.signedPosition}, ${v.signedOn}. This report is closed.`) : null,
    msg,
    h('div', { class: 'row end' },
      closed
        ? (listCan.gm ? h('button', { class: 'btn secondary', type: 'button', id: 'p2Reopen', onclick: () => send({ reportId: r.id, reopen: true }, 'Report reopened.') }, 'Reopen report') : h('span', { class: 'muted small' }, 'Only the General Manager can reopen this report.'))
        : [h('button', { class: 'btn secondary', type: 'button', id: 'p2Save', onclick: () => send(collect(false), 'Page 2 saved.') }, 'Save'),
          listCan.manager ? h('button', { class: 'btn primary', type: 'button', id: 'p2Close', onclick: () => send(collect(true), 'Report closed and signed off.') }, 'Sign off and close') : null]));
}

/** Admin or owner: approve a reported hazard onto the register (with the controlled rating) or decline it. */
function reviewPanel(r) {
  const d = r.details;
  const like = radios('likelihoodControlled', LIKELIHOODS, 'rvLikelihood');
  const cons = radios('consequenceControlled', CONSEQUENCES.map((c) => [c]), 'rvConsequence');
  const controls = h('textarea', { id: 'rvControls', rows: 5 }, d.controls || '');
  const review = h('input', { id: 'rvReview', type: 'date', value: '' });
  const reason = h('input', { id: 'rvReason', type: 'text', placeholder: 'Reason (optional)' });
  const rating = h('p', { id: 'rvRating', class: 'rating-badge' });
  const update = () => {
    const x = riskOf(picked(like, 'likelihoodControlled')[0], picked(cons, 'consequenceControlled')[0]);
    rating.textContent = x ? `With controls: ${x.rating} (${x.colour})` : '';
    rating.className = `rating-badge ${x ? x.colour.toLowerCase() : ''}`;
  };
  like.addEventListener('change', update); cons.addEventListener('change', update);
  const msg = h('p', { class: 'error', role: 'alert' });
  async function decide(decision) {
    msg.textContent = '';
    const body = { reportId: r.id, decision, reason: reason.value };
    if (decision === 'approve') {
      Object.assign(body, { controls: controls.value, nextReview: review.value,
        likelihoodControlled: picked(like, 'likelihoodControlled')[0] || '', consequenceControlled: picked(cons, 'consequenceControlled')[0] || '' });
      if (!body.controls.trim()) { msg.textContent = 'Enter the control measures.'; return; }
      if (!body.likelihoodControlled || !body.consequenceControlled) { msg.textContent = 'Choose the rating with controls in place.'; return; }
    }
    try {
      const res = await api('hsReviewHazard', body);
      listCache = [];
      toast(decision === 'approve' ? `Added to the register as hazard #${res.hazardId}.` : 'Hazard declined.', 'ok');
      ctx.go('#/hs/reports');
    } catch (e) { msg.textContent = e instanceof OfflineError ? 'You need internet to do this.' : e.message; }
  }
  return h('section', { class: 'no-print review-panel', id: 'hazardReview' },
    h('h2', {}, 'Approve onto the Hazard Register'),
    h('p', { class: 'muted' }, 'Set the rating with controls in place and check the control measures (one per line).'),
    field('Likelihood with controls', like), field('Consequence with controls', cons), rating,
    field('Control measures', controls), field('Next review date (blank = one year from today)', review), field('If declining', reason), msg,
    h('div', { class: 'row end' },
      h('button', { class: 'btn secondary', type: 'button', id: 'rvDecline', onclick: () => decide('decline') }, 'Decline'),
      h('button', { class: 'btn primary', type: 'button', id: 'rvApprove', onclick: () => decide('approve') }, 'Approve')));
}

// ---------------------------------------------------------------------------
// Meeting minutes (admins): previous Health & Safety meetings, each with a link to the minutes.
// ---------------------------------------------------------------------------
export async function viewHsMeetings() {
  if (!ctx.session() || !L.isAdminRole(ctx.session().user.Role)) return ctx.go('#/hs');
  const list = h('div', { id: 'meetingList' }, h('p', { class: 'muted' }, 'Loading…'));
  const msg = h('p', { class: 'error', role: 'alert', id: 'meetingMsg' });
  let editing = null;
  const date = h('input', { id: 'mtDate', type: 'date' });
  const title = h('input', { id: 'mtTitle', type: 'text', placeholder: 'e.g. Monthly H&S meeting' });
  const link = h('input', { id: 'mtLink', type: 'url', placeholder: 'https://… (link to the minutes PDF)' });
  const notes = h('textarea', { id: 'mtNotes', rows: 2, placeholder: 'Notes (optional)' });
  const heading = h('h2', {}, 'Add a meeting');
  const saveBtn = h('button', { class: 'btn primary', type: 'submit', id: 'mtSave' }, 'Save meeting');
  const cancel = h('button', { class: 'btn secondary', type: 'button', id: 'mtCancel', hidden: true }, 'Cancel');
  const reset = () => { editing = null; date.value = ''; title.value = ''; link.value = ''; notes.value = ''; heading.textContent = 'Add a meeting'; cancel.hidden = true; };
  cancel.addEventListener('click', reset);
  let meetings = [];
  const draw = () => {
    list.replaceChildren(meetings.length ? h('div', { class: 'report-list' }, meetings.map((m) => h('div', { class: 'report-row', dataset: { id: m.id } },
      h('strong', {}, m.title), ' ', h('span', { class: 'muted small' }, fmtDay(m.date)),
      m.notes ? h('div', { class: 'small' }, m.notes) : null,
      h('div', { class: 'row wrap' },
        m.link ? h('a', { class: 'btn secondary small', href: m.link, target: '_blank', rel: 'noopener' }, 'Open minutes') : h('span', { class: 'muted small' }, 'No link yet'),
        h('button', { class: 'btn secondary small', type: 'button', dataset: { edit: m.id }, onclick: () => { editing = m; date.value = m.date; title.value = m.title; link.value = m.link || ''; notes.value = m.notes || ''; heading.textContent = 'Change this meeting'; cancel.hidden = false; window.scrollTo({ top: 0 }); } }, 'Edit'),
        h('button', { class: 'btn secondary small', type: 'button', dataset: { remove: m.id }, onclick: () => remove(m) }, 'Remove'))))) : h('p', { class: 'muted' }, 'No meetings recorded yet.'));
  };
  const load = async () => {
    try { meetings = (await api('hsMeetings')).meetings; draw(); } catch (e) { list.replaceChildren(h('p', { class: 'error' }, e instanceof OfflineError ? 'You need internet to see the meetings.' : e.message)); }
  };
  async function remove(m) {
    if (!(await confirmDialog('Remove this meeting?', `${m.title} will be taken off the list.`, { ok: 'Remove', danger: true }))) return;
    try { await api('hsMeetingSave', { id: m.id, remove: true }); toast('Removed.', 'ok'); await load(); } catch (e) { msg.textContent = e.message; }
  }
  const form = h('form', { class: 'card', id: 'meetingForm', onsubmit: guarded(async (e) => {
    e.preventDefault(); msg.textContent = '';
    try {
      await api('hsMeetingSave', { id: editing ? editing.id : '', date: date.value, title: title.value, link: link.value, notes: notes.value });
      toast('Meeting saved.', 'saved'); reset(); await load();
    } catch (err) { msg.textContent = err instanceof OfflineError ? 'You need internet to save a meeting.' : err.message; }
  }) }, heading, field('Meeting date', date), field('Title', title), field('Link to the minutes', link, { hint: 'Put the PDF in Drive or OneDrive and paste its share link here.' }), field('Notes', notes), msg,
  h('div', { class: 'row end' }, cancel, saveBtn));
  mount(ctx.main(), h('h1', {}, 'H&S Meeting Minutes'), form, h('h2', {}, 'Previous meetings'), list);
  await load();
}
const fmtDay = (iso) => { const d = new Date(`${iso}T00:00:00Z`); return isNaN(d.getTime()) ? String(iso || '') : d.toLocaleDateString('en-NZ', { dateStyle: 'medium', timeZone: 'UTC' }); };
