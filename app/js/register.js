// The Hazard Register: read-only list for signed-in people and for visitors.
import * as db from './db.js';
import * as L from './logic.js';
import { api, OfflineError } from './sync.js';
import { h, mount } from './ui.js';

let ctx;
export function initRegister(context) { ctx = context; }

const LIKELIHOOD_NAMES = ['Rarely', 'Unlikely', 'Possible', 'Probable', 'Almost certain'];
const CONSEQUENCE_NAMES = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Catastrophic'];

const chip = (label, rating, colour) => h('span', { class: `risk-chip ${String(colour).toLowerCase()}`, title: `${label}: ${rating} (${colour})` },
  h('small', {}, label), ' ', String(rating));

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
      h('span', { class: 'hz-chips' }, chip('Before', hz.rating, hz.colour), chip('After', hz.ratingControlled, hz.colourControlled))),
    h('div', { class: 'hz-body' },
      h('p', {}, h('strong', {}, 'What could happen: '), hz.outcome),
      h('p', { class: 'muted small' },
        `Before controls: ${LIKELIHOOD_NAMES[hz.likelihood - 1] || hz.likelihood} × ${CONSEQUENCE_NAMES[hz.consequence - 1] || hz.consequence}. `,
        `With controls: ${LIKELIHOOD_NAMES[hz.likelihoodControlled - 1] || hz.likelihoodControlled} × ${CONSEQUENCE_NAMES[hz.consequenceControlled - 1] || hz.consequenceControlled}.`),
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
    search, note, list);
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
