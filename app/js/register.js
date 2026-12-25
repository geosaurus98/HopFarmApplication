// The Hazard Register: read-only list for signed-in people and for visitors.
import * as db from './db.js';
import * as L from './logic.js';
import { api, OfflineError } from './sync.js';
import { h, mount } from './ui.js';

let ctx;
export function initRegister(context) { ctx = context; }

const LIKELIHOOD_NAMES = ['Rarely', 'Unlikely', 'Possible', 'Probable', 'Almost certain'];
const CONSEQUENCE_NAMES = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Catastrophic'];

/** A band word ("High") in its colour. */
const bandWord = (b, text = b.band) => h('span', { class: `risk-word ${b.colour.toLowerCase()}` }, text);

const tail = (text) => h('span', { class: 'nowrap' }, text);

/** Card line: "Risk: High → Medium with controls", or "Risk: Medium (controls in place)". */
function riskLine(hz) {
  const { before, after, same } = L.riskSummary(hz.rating, hz.ratingControlled);
  const parts = !before && !after ? ['not rated yet']
    : same ? [bandWord(after), ' ', tail('(controls in place)')]
      : before && after ? [bandWord(before), ' → ', bandWord(after), ' with controls']
        : before ? [bandWord(before), ' without controls'] : [bandWord(after), ' with controls'];
  return h('span', { class: 'hz-risk' }, 'Risk: ', ...parts);
}

/** Detail lines: "Without controls: 12 (High)", then "How likely: Probable · How bad: Moderate". */
function ratingLine(label, rating, likelihood, consequence) {
  const b = L.riskBand(rating);
  const lk = LIKELIHOOD_NAMES[Number(likelihood) - 1];
  const cq = CONSEQUENCE_NAMES[Number(consequence) - 1];
  return h('div', { class: 'hz-rating' },
    h('p', {}, h('strong', {}, `${label}: `), b ? bandWord(b, `${Number(rating)} (${b.band})`) : 'not rated'),
    lk && cq ? h('p', { class: 'hz-lc' }, tail(`How likely: ${lk}`), ' · ', tail(`How bad: ${cq}`)) : null);
}

/** The key under the search box: Low 1–4 · Medium 5–9 · High 10+. */
const riskKey = () => h('p', { class: 'risk-key', id: 'riskKey', 'aria-label': 'Risk levels' },
  ...L.RISK_BANDS.flatMap((b, i) => [i ? ' · ' : '', bandWord(b, `${b.band} ${L.riskBandRange(b)}`)]));

/** Loads the register: from the server when online, otherwise the copy kept on this tablet. */
async function loadHazards({ visitor }) {
  if (navigator.onLine) {
    try {
      const device = await db.getMeta('device');
      const res = await api('hazards', {}, visitor ? { apiUrl: device && device.apiUrl } : undefined);
      await db.setMeta('hazards', res.hazards);
      return { hazards: res.hazards, cached: false };
    } catch (e) { if (!(e instanceof OfflineError)) throw e; }
  }
  const hazards = await db.getMeta('hazards');
  if (!hazards) throw new OfflineError('Connect to the internet once to download the Hazard Register.');
  return { hazards, cached: true };
}

const today = () => L.todayLocal();

function hazardCard(hz) {
  const overdue = hz.nextReview && hz.nextReview < today();
  return h('details', { class: 'hazard-card', id: `hazard-${hz.id}` },
    h('summary', {},
      h('span', { class: 'hz-id' }, `#${hz.id}`), h('span', { class: 'hz-name' }, hz.hazard),
      riskLine(hz)),
    h('div', { class: 'hz-body' },
      h('p', {}, h('strong', {}, 'What could happen: '), hz.outcome),
      ratingLine('Without controls', hz.rating, hz.likelihood, hz.consequence),
      ratingLine('With controls', hz.ratingControlled, hz.likelihoodControlled, hz.consequenceControlled),
      h('h3', {}, 'Controls'),
      h('ul', {}, hz.controls.map((c) => h('li', {}, c))),
      h('p', { class: 'muted small' }, `Last updated ${hz.lastUpdate || '—'} · Next review ${hz.nextReview || '—'}`,
        overdue ? h('span', { class: 'pill late' }, 'Review overdue') : null)));
}

async function renderRegister({ visitor }) {
  const list = h('div', { class: 'hazard-list', id: 'hazardList' }, h('p', { class: 'muted' }, 'Loading…'));
  const search = h('input', { type: 'search', id: 'hazardSearch', placeholder: 'Search hazards…', 'aria-label': 'Search hazards' });
  const note = h('p', { class: 'muted small' });
  mount(ctx.main(),
    h('h1', {}, 'Hazard Register'),
    h('p', { class: 'muted' }, 'The hazards on the farm and how we control them. Tap a hazard to see what to do.'),
    search, riskKey(), note, list);
  let data;
  try {
    data = await loadHazards({ visitor });
  } catch (e) {
    list.replaceChildren(h('p', { class: 'error' }, e.message || 'Could not load the Hazard Register.'));
    return;
  }
  if (data.cached) note.textContent = 'Showing the copy saved on this tablet. It updates when you are online.';
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const rows = data.hazards.filter((x) => !q || [x.hazard, x.outcome, ...x.controls, `#${x.id}`].some((v) => String(v).toLowerCase().includes(q)));
    list.replaceChildren(...(rows.length ? rows.map(hazardCard) : [h('p', { class: 'muted' }, 'No hazards match.')]));
  };
  search.addEventListener('input', draw);
  draw();
}

export const viewHazardRegister = () => {
  if (!ctx.session()) return ctx.go('#/');
  return renderRegister({ visitor: false });
};
export const viewVisitorRegister = () => renderRegister({ visitor: true });
