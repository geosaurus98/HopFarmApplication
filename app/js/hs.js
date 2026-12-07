// Health & Safety report forms: near-miss, safety observation, new hazard.
// A report is saved on the device first, then sent; the server numbers and emails it.
import * as db from './db.js';
import * as L from './logic.js';
import { api, OfflineError, AuthError } from './sync.js';
import { h, mount, toast, field } from './ui.js';

let ctx;
export function initHs(context) { ctx = context; }

export const IMMEDIATE_ACTIONS = Object.freeze(['Stop work and report immediately', 'Use caution and report', 'Carry on working and report']);
export const NEAR_MISS_KINDS = Object.freeze(['Unsafe conditions', 'Unsafe act', 'Unsafe equipment', 'Unsafe use of equipment']);
export const OBSERVATION_REASONS = Object.freeze(['Reduced risk of injury', 'Prevented an injury', 'Good use of PPE', 'Protected equipment or plant',
  'Encouraged safety culture', 'Looking out for others', 'Other reason']);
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
  return { rating, colour: rating >= 10 ? 'Red' : rating >= 5 ? 'Amber' : 'Green' };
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
  hazard: { title: 'New Hazard Form', help: 'Report a hazard. An admin will check it before it goes on the Hazard Register.', anon: false },
};
export const FORM_OF_PATH = Object.freeze({ 'near-miss': 'near-miss', observation: 'observation', 'new-hazard': 'hazard' });

let hsConfig = { allowAnonymous: false };
async function loadConfig() {
  const cached = await db.getMeta('hsConfig');
  if (cached) hsConfig = cached;
  if (!navigator.onLine) return;
  try {
    const res = await api('hsConfig');
    hsConfig = { allowAnonymous: !!res.allowAnonymous };
    await db.setMeta('hsConfig', hsConfig);
  } catch (e) { /* keep what we have */ }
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

  let body; let collect;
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

  async function submit(e) {
    e.preventDefault();
    msg.textContent = '';
    const report = { type, reportId: L.uuid(), eventDate: new Date(when.value || Date.now()).toISOString(),
      location: where.value.trim(), anonymous: !!(anon && anon.checked), ...collect() };
    const problem = checkReport(report);
    if (problem) { msg.textContent = problem; return; }
    const queue = (await db.getMeta('hsQueue')) || [];
    await db.setMeta('hsQueue', [...queue, { by: ctx.session().user.UserEmail, report }]);
    const sent = await flushHsReports().catch(() => 0);
    toast(sent ? 'Report sent. Thank you.' : 'Saved on this device. It will be sent when there is internet.', 'ok');
    ctx.go('#/hs');
  }

  mount(ctx.main(),
    h('form', { class: 'card narrow', id: 'hsForm', onsubmit: submit, novalidate: true },
      h('h1', {}, form.title), h('p', { class: 'muted' }, form.help),
      field('Date and time', when), field('Location', where), ...body,
      anon ? h('label', { class: 'check-row', for: 'hsAnon' }, anon, h('span', {}, 'Send without my name')) : null,
      msg,
      h('div', { class: 'row end' }, h('a', { class: 'btn secondary', href: '#/hs' }, 'Cancel'),
        h('button', { class: 'btn primary big', type: 'submit', id: 'hsSend' }, 'Send report'))));
}

/** The same checks the server makes, so people can fix mistakes before leaving the screen. */
export function checkReport(r) {
  if (!r.location) return 'Say where it happened.';
  if (r.type === 'near-miss') {
    if (!r.immediateAction) return 'Choose what to do now.';
    if (!r.kinds.length) return 'Tick what kind of near-miss it was.';
    if (!r.what.trim()) return 'Say what happened, or could have happened.';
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
