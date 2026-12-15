// Menus for the sections that are still being built: Health & Safety, Time Sheets
// and the Visitor menu. Each button leads to a "coming soon" page until its
// section is built (see docs/home-redesign-plan.md).
import * as db from './db.js';
import * as L from './logic.js';
import { api, OfflineError } from './sync.js';
import { h, mount, toast, field, guarded } from './ui.js';
import { viewPolicyList, viewPolicy, viewPolicyReads, unreadCount, refreshUnread } from './policies.js';
import { viewHazardRegister, viewVisitorRegister } from './register.js';
import { viewFortnight, viewDay } from './timesheets.js';
import { viewLeave, viewLeaveForm } from './leave.js';
import { viewHsForm, viewHsReports, viewHsReport, viewHsMeetings, hsWaitingCount, FORM_OF_PATH, flushHsReports } from './hs.js';

let ctx; // shared helpers from app.js: { main, go, session }
export function initMenus(context) { ctx = context; }

/** Induction video shown to visitors (Vimeo). */
export const INDUCTION_VIDEO_URL = 'https://vimeo.com/1053880927/2bb2242483';
const INDUCTION_VIDEO_EMBED = 'https://player.vimeo.com/video/1053880927?h=2bb2242483&dnt=1';

/** Reasons a visitor can choose. */
export const VISIT_REASONS = Object.freeze(['Meeting', 'Delivery or pick-up', 'Contractor or service', 'Inspection or audit', 'Other']);
/** The wording the visitor ticks. */
export const RISK_STATEMENT = 'I have watched the induction video and understand the hazards. I accept the risks of being on the farm.';

/** Health & Safety Reporting buttons: [path, label]. */
export const HS_ITEMS = Object.freeze([
  ['near-miss', 'Near-miss Form'],
  ['accident', 'Accident Form'],
  ['observation', 'Safety Observation Form'],
  ['new-hazard', 'New Hazard Form'],
  ['hazard-register', 'Hazard Register'],
  ['policies', 'Policies'],
  // S.O.P's and Videos are left off the menu until their content is ready (see docs/hs-forms-spec.md).
]);

const HS_ICONS = { 'near-miss': '⚠️', accident: '🚑', observation: '👁️', 'new-hazard': '🚧', 'hazard-register': '📋', policies: '📘', sops: '📄', videos: '🎬' };
const bigTile = (href, label, cls, extra = {}, icon = '') => h('a', { class: `tile big-tile ${cls}`, href, ...extra },
  icon ? h('span', { class: 'tile-icon', 'aria-hidden': 'true' }, icon) : null,
  h('span', { class: 'tile-title' }, label));

export const menuRoutes = [
  [/^#\/hs$/, viewHs],
  [/^#\/hs\/hazard-register$/, viewHazardRegister],
  [/^#\/hs\/policies$/, () => { if (!guard('Health & Safety')) viewPolicyList(); }],
  [/^#\/hs\/policies-reads$/, viewPolicyReads],
  [/^#\/hs\/policy\/([\w-]+)$/, (id) => { if (!guard('Health & Safety')) viewPolicy(id); }],
  [/^#\/hs\/reports$/, viewHsReports],
  [/^#\/hs\/meetings$/, viewHsMeetings],
  [/^#\/hs\/report\/([\w-]+)$/, viewHsReport],
  [/^#\/hs\/([\w-]+)$/, viewHsPage],
  [/^#\/timesheets$/, viewTimesheets],
  [/^#\/timesheets\/fortnight(?:\/(\d{4}-\d{2}-\d{2}))?$/, (d) => { if (!guard('Time Sheets')) viewFortnight(d); }],
  [/^#\/timesheets\/day\/(\d{4}-\d{2}-\d{2})$/, (d) => { if (!guard('Time Sheets')) viewDay(d); }],
  [/^#\/timesheets\/leave$/, () => { if (!guard('Time Sheets')) viewLeave(); }],
  [/^#\/timesheets\/leave\/new$/, () => { if (!guard('Time Sheets')) viewLeaveForm(); }],
];

/** Visitor screens: no sign-in needed, and nothing on them is private. */
export const visitorRoutes = [
  [/^#\/visitor$/, viewVisitorVideo, false],
  [/^#\/visitor\/sign-in$/, viewVisitorSignIn, false],
  [/^#\/visitor\/menu$/, viewVisitorMenu, false],
  [/^#\/visitor\/hazards$/, viewVisitorHazards, false],
  [/^#\/visitor\/policies$/, () => (visitorName ? viewPolicyList({ visitor: true }) : ctx.go('#/visitor')), false],
  [/^#\/visitor\/policy\/([\w-]+)$/, (id) => (visitorName ? viewPolicy(id, { visitor: true }) : ctx.go('#/visitor')), false],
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
  flushHsReports().catch(() => {});
  const reportsLink = h('a', { class: 'btn secondary', id: 'hsReportsLink', href: '#/hs/reports' }, 'Reports (admins)');
  if (L.isAdminRole(ctx.session().user.Role)) {
    hsWaitingCount().then((n) => { if (n) reportsLink.append(' ', h('span', { class: 'alert-badge', id: 'hsReportsAlert' }, `${n} to check`)); });
  }
  mount(ctx.main(),
    h('h1', {}, 'Health & Safety Reporting'),
    h('div', { class: 'tiles two big-tiles hs-menu', id: 'hsMenu' }, HS_ITEMS.map(([path, label]) => {
      const tile = bigTile(`#/hs/${path}`, label, 'hs', {}, HS_ICONS[path]);
      if (path === 'policies') {
        const badge = h('span', { class: 'tile-badge', id: 'policiesBadge', hidden: true });
        const show = (n) => { badge.textContent = `${n} to read`; badge.hidden = !n; };
        tile.append(badge);
        unreadCount().then(show);
        refreshUnread(show);
      }
      return tile;
    })),
    L.isAdminRole(ctx.session().user.Role) ? h('p', { class: 'center' }, reportsLink, ' ', h('a', { class: 'btn secondary', id: 'hsMeetingsLink', href: '#/hs/meetings' }, 'Meeting minutes (admins)')) : null);
}

function viewHsPage(path) {
  if (guard('Health & Safety')) return;
  const item = HS_ITEMS.find(([p]) => p === path);
  if (!item) return ctx.go('#/hs');
  if (FORM_OF_PATH[path]) return viewHsForm(path);
  comingSoon(item[1]);
}

function viewTimesheets() {
  if (guard('Time Sheets')) return;
  const leaveTile = bigTile('#/timesheets/leave', 'Leave Application', 'timesheets', { id: 'tsLeaveBtn' }, '🌴');
  mount(ctx.main(),
    h('h1', {}, 'Time Sheets'),
    h('div', { class: 'tiles two big-tiles ts-menu', id: 'tsMenu' },
      bigTile('#/timesheets/fortnight', 'Daily Timesheet', 'timesheets', { id: 'tsDaily' }, '🕒'),
      leaveTile));
  if (ctx.session().user.Role === 'Owner' && navigator.onLine) {
    api('leaveList', { scope: 'pending' }).then((res) => {
      if (res.requests.length) leaveTile.append(h('span', { class: 'tile-badge', id: 'leaveBadge' }, `${res.requests.length} waiting`));
    }).catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Visitors: 1) induction video  2) sign in and accept the risk  3) visitor menu.
// The sign-in is kept on the tablet until it reaches the server, so it works
// without internet.
// ---------------------------------------------------------------------------
let visitorName = ''; // set once this visitor has signed in; cleared when they leave

function viewVisitorVideo() {
  visitorName = '';
  mount(ctx.main(),
    h('div', { class: 'card narrow wide visitor-step' },
      h('p', { class: 'step-count' }, 'Step 1 of 2'),
      h('h1', {}, 'Induction video'),
      h('p', { class: 'muted' }, 'Please watch this video before you go onto the farm.'),
      h('div', { class: 'video-frame', id: 'inductionFrame' },
        h('iframe', {
          src: INDUCTION_VIDEO_EMBED, title: 'Nelson Lakes Hops induction video', loading: 'lazy',
          allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture', allowfullscreen: true,
        })),
      h('p', { class: 'small center' }, 'Video not showing? ',
        h('a', { id: 'inductionVideo', href: INDUCTION_VIDEO_URL, target: '_blank', rel: 'noopener' }, 'Open it on Vimeo')),
      h('div', { class: 'row end' },
        h('a', { class: 'btn secondary', href: '#/login' }, 'Cancel'),
        h('a', { class: 'btn primary big', id: 'videoNext', href: '#/visitor/sign-in' }, 'Next'))));
}

function viewVisitorSignIn() {
  const name = h('input', { id: 'visitorName', type: 'text', autocomplete: 'name', autocapitalize: 'words' });
  const reason = h('select', { id: 'visitorReason' }, h('option', { value: '' }, 'Choose…'), VISIT_REASONS.map((r) => h('option', { value: r }, r)));
  const comment = h('textarea', { id: 'visitorComment', rows: 3, placeholder: 'optional' });
  const accept = h('input', { id: 'visitorAccept', type: 'checkbox', class: 'checkbox' });
  const msg = h('p', { class: 'error', role: 'alert' });
  const btn = h('button', { class: 'btn primary big', type: 'submit' }, 'Sign in');
  const submit = guarded(submitNow);
  async function submitNow(e) {
    e.preventDefault();
    msg.textContent = '';
    if (name.value.trim().split(/\s+/).length < 2) { msg.textContent = 'Enter your first and last name.'; return; }
    if (!reason.value) { msg.textContent = 'Choose the reason for your visit.'; return; }
    if (!accept.checked) { msg.textContent = 'Tick the box to accept the risks.'; return; }
    btn.disabled = true;
    const entry = {
      visitorId: L.uuid(), fullName: name.value.trim().replace(/\s+/g, ' '), reason: reason.value,
      comment: comment.value.trim(), acceptedRisk: true, signedInAt: new Date().toISOString(),
    };
    const queue = (await db.getMeta('visitorQueue')) || [];
    await db.setMeta('visitorQueue', [...queue, entry]); // safe on the tablet first
    visitorName = entry.fullName;
    flushVisitors().catch(() => {});
    ctx.go('#/visitor/menu');
  }
  mount(ctx.main(),
    h('form', { class: 'card narrow visitor-step', onsubmit: submit, novalidate: true },
      h('p', { class: 'step-count' }, 'Step 2 of 2'),
      h('h1', {}, 'Visitor sign-in'),
      field('Your first and last name', name),
      field('Reason for your visit', reason),
      field('Comment (optional)', comment),
      h('label', { class: 'check-row risk-row', for: 'visitorAccept' }, accept, h('span', { id: 'riskStatement' }, RISK_STATEMENT)),
      msg,
      h('div', { class: 'row end sticky-actions' }, h('a', { class: 'btn secondary', href: '#/visitor' }, 'Back'), btn)));
  name.focus();
}

/** Sends visitor sign-ins waiting on this tablet. Called after a sign-in and when the log-in screen shows. */
let flushing = false;
export async function flushVisitors() {
  if (flushing || !navigator.onLine) return;
  flushing = true;
  try {
    const device = await db.getMeta('device');
    if (!device) return;
    let queue = (await db.getMeta('visitorQueue')) || [];
    for (const entry of [...queue]) {
      try {
        await api('visitorSignIn', entry, { apiUrl: device.apiUrl });
      } catch (e) {
        if (e instanceof OfflineError) break; // try again later
        if (/Invalid|Enter your|Choose the|accept the risks/.test(e.message)) { /* can never be accepted: drop it */ } else break;
      }
      queue = (await db.getMeta('visitorQueue') || []).filter((x) => x.visitorId !== entry.visitorId);
      await db.setMeta('visitorQueue', queue);
    }
  } finally { flushing = false; }
}

function viewVisitorMenu() {
  if (!visitorName) return ctx.go('#/visitor');
  mount(ctx.main(),
    h('div', { class: 'visitor-menu' },
      h('h1', { class: 'center' }, `Welcome, ${visitorName}`),
      h('p', { class: 'muted center' }, 'You are signed in. Please read the hazard register before you go onto the farm.'),
      h('div', { class: 'tiles two big-tiles', id: 'visitorMenu' },
        bigTile('#/visitor/hazards', 'Hazard Register', 'visitor', { id: 'visitorHazards' }),
        bigTile('#/visitor/policies', 'Policies', 'visitor', { id: 'visitorPolicies' }),
        bigTile(INDUCTION_VIDEO_URL, 'Induction Video', 'visitor', { id: 'inductionAgain', target: '_blank', rel: 'noopener' })),
      h('p', { class: 'center' }, h('a', { class: 'btn secondary', id: 'visitorDone', href: '#/login', onclick: () => { visitorName = ''; } }, 'Finished'))));
}

function viewVisitorHazards() {
  if (!visitorName) return ctx.go('#/visitor');
  return viewVisitorRegister();
}
