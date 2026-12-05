// Menus for the sections that are still being built: Health & Safety, Time Sheets
// and the Visitor menu. Each button leads to a "coming soon" page until its
// section is built (see docs/home-redesign-plan.md).
import * as L from './logic.js';
import { h, mount } from './ui.js';

let ctx; // shared helpers from app.js: { main, go, session }
export function initMenus(context) { ctx = context; }

/** Induction video shown to visitors (YouTube). */
export const INDUCTION_VIDEO_URL = 'https://youtu.be/0Gqb6gp6BmI?si=d_stXyWZZVcQzYqE';

/** Health & Safety Reporting buttons: [path, label]. */
export const HS_ITEMS = Object.freeze([
  ['near-miss', 'Near-miss Form'],
  ['accident', 'Accident Form'],
  ['observation', 'Safety Observation Form'],
  ['new-hazard', 'New Hazard Form'],
  ['hazard-register', 'Hazard Register'],
  ['policies', 'Policies'],
  ['sops', 'S.O.P\'s'],
  ['videos', 'Videos'],
]);

const bigTile = (href, label, cls, extra = {}) => h('a', { class: `tile big-tile ${cls}`, href, ...extra },
  h('span', { class: 'tile-title' }, label));

export const menuRoutes = [
  [/^#\/hs$/, viewHs],
  [/^#\/hs\/([\w-]+)$/, viewHsPage],
  [/^#\/timesheets$/, viewTimesheets],
];

/** Visitor screens: no sign-in needed, and nothing on them is private. */
export const visitorRoutes = [
  [/^#\/visitor$/, viewVisitor, false],
  [/^#\/visitor\/([\w-]+)$/, viewVisitorPage, false],
];

function guard(section) {
  if (!ctx.session() || !L.hasSection(ctx.session().user, section)) { ctx.go('#/'); return true; }
  return false;
}

function comingSoon(title, note) {
  mount(ctx.main(),
    h('div', { class: 'card narrow' },
      h('h1', {}, title),
      h('p', { class: 'muted', id: 'comingSoon' }, note || 'Coming soon. This part of the app is still being built.')));
}

function viewHs() {
  if (guard('Health & Safety')) return;
  mount(ctx.main(),
    h('h1', {}, 'Health & Safety Reporting'),
    h('div', { class: 'tiles two big-tiles', id: 'hsMenu' }, HS_ITEMS.map(([path, label]) => bigTile(`#/hs/${path}`, label, 'hs'))));
}

function viewHsPage(path) {
  if (guard('Health & Safety')) return;
  const item = HS_ITEMS.find(([p]) => p === path);
  if (!item) return ctx.go('#/hs');
  comingSoon(item[1]);
}

function viewTimesheets() {
  if (guard('Time Sheets')) return;
  comingSoon('Time Sheets');
}

function viewVisitor() {
  mount(ctx.main(),
    h('div', { class: 'visitor-menu' },
      h('h1', { class: 'center' }, 'Welcome, visitor'),
      h('p', { class: 'muted center' }, 'Please watch the induction video and read the hazard register before you go onto the farm.'),
      h('div', { class: 'tiles two big-tiles', id: 'visitorMenu' },
        bigTile(INDUCTION_VIDEO_URL, 'Induction Video', 'visitor', { id: 'inductionVideo', target: '_blank', rel: 'noopener' }),
        bigTile('#/visitor/hazards', 'Hazard Register', 'visitor', { id: 'visitorHazards' })),
      h('p', { class: 'center' }, h('a', { class: 'btn secondary', href: '#/login' }, 'Back to log-in'))));
}

function viewVisitorPage(path) {
  if (path !== 'hazards') return ctx.go('#/visitor');
  comingSoon('Hazard Register');
}
