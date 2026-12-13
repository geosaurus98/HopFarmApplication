// Policies: the list, each policy's text with "I have read this", and (for admins) who has read what.
import * as db from './db.js';
import * as L from './logic.js';
import { api, OfflineError } from './sync.js';
import { h, mount, toast } from './ui.js';
import { renderMarkdown } from './markdown.js';

let ctx;
export function initPolicies(context) { ctx = context; }

const fmt = (iso) => { const [y, m, d] = String(iso || '').split('-'); return y ? `${d}/${m}/${y.slice(2)}` : '—'; };

/** Loads the policies. Signed-in people get read records; visitors (no sign-in) get their two. Falls back to the copy on the tablet. */
export async function loadPolicies({ visitor = false } = {}) {
  const key = visitor ? 'policiesVisitor' : 'policies';
  if (navigator.onLine) {
    try {
      const device = await db.getMeta('device');
      const res = await api('policies', {}, visitor ? { apiUrl: device && device.apiUrl } : undefined);
      await db.setMeta(key, res);
      if (!visitor) await db.setMeta('policiesUnread', res.unread);
      return { ...res, cached: false };
    } catch (e) { if (!(e instanceof OfflineError)) throw e; }
  }
  const saved = await db.getMeta(key);
  if (!saved) throw new OfflineError('Connect to the internet once to download the policies.');
  return { ...saved, cached: true };
}

/** Number of policies this person has not read yet (from the last time they were loaded). */
export async function unreadCount() {
  const n = await db.getMeta('policiesUnread');
  return Number(n) || 0;
}

/** Refreshes the unread number in the background and tells the caller when it changes. */
export async function refreshUnread(onChange) {
  try { const res = await loadPolicies(); if (onChange) onChange(res.unread); } catch (e) { /* offline: keep the old number */ }
}

const pill = (read) => h('span', { class: `pill ${read ? 'complete' : 'awaiting'}` }, read ? 'Read' : 'Unread');
const base = (visitor) => (visitor ? '#/visitor' : '#/hs');

export async function viewPolicyList({ visitor = false } = {}) {
  const list = h('div', { class: 'report-list', id: 'policyList' }, h('p', { class: 'muted' }, 'Loading…'));
  const note = h('p', { class: 'muted small' });
  const admin = !visitor && ctx.session() && L.isAdminRole(ctx.session().user.Role);
  mount(ctx.main(), h('h1', {}, 'Policies'), note,
    admin ? h('p', {}, h('a', { class: 'btn secondary', id: 'policyReadsLink', href: '#/hs/policies-reads' }, 'Who has read what')) : null,
    list);
  let data;
  try { data = await loadPolicies({ visitor }); } catch (e) { list.replaceChildren(h('p', { class: 'error' }, e.message)); return; }
  if (data.cached) note.textContent = 'Showing the copy saved on this tablet.';
  else if (!visitor && data.unread) note.textContent = `${data.unread} policy${data.unread === 1 ? '' : ' policies'} still to read. Open each one and tap “I have read this”.`;
  list.replaceChildren(...(data.policies.length ? data.policies.map((p) => h('a', { class: 'report-row', href: `${base(visitor)}/policy/${p.id}` },
    h('strong', {}, p.title), ' ', visitor ? null : pill(p.read),
    h('div', { class: 'muted small' }, `Version ${p.version} · ${fmt(p.versionDate)}`))) : [h('p', { class: 'muted' }, 'No policies yet. Ask an administrator to add them.')]));
}

export async function viewPolicy(id, { visitor = false } = {}) {
  const holder = h('div', { class: 'card print-sheet', id: 'policyView' }, h('p', { class: 'muted' }, 'Loading…'));
  mount(ctx.main(), holder);
  let data;
  try { data = await loadPolicies({ visitor }); } catch (e) { holder.replaceChildren(h('p', { class: 'error' }, e.message)); return; }
  const p = data.policies.find((x) => x.id === id);
  if (!p) return ctx.go(`${base(visitor)}/policies`);
  const msg = h('p', { class: 'error', role: 'alert' });
  const btn = h('button', { class: 'btn primary big', type: 'button', id: 'policyReadBtn', onclick: async () => {
    btn.disabled = true; msg.textContent = '';
    try {
      await api('policyRead', { policyId: p.id, version: p.version });
      await db.setMeta('policiesUnread', Math.max(0, (await unreadCount()) - 1));
      toast('Thank you. Recorded.', 'ok');
      ctx.go('#/hs/policies');
    } catch (e) {
      btn.disabled = false;
      msg.textContent = e instanceof OfflineError ? 'You need internet to record that you have read this.' : e.message;
    }
  } }, 'I have read this');
  holder.replaceChildren(
    h('h1', {}, p.title),
    h('p', { class: 'muted small' }, `Version ${p.version} · ${fmt(p.versionDate)}`),
    h('div', { class: 'policy-text' }, renderMarkdown(p.body)),
    visitor ? null : p.read
      ? h('p', { class: 'pill complete', id: 'policyReadDone' }, `You read this version on ${fmt(p.readAt)}`)
      : h('div', { class: 'no-print' }, msg, h('div', { class: 'row end' }, btn)));
}

export async function viewPolicyReads() {
  if (!ctx.session() || !L.isAdminRole(ctx.session().user.Role)) return ctx.go('#/hs/policies');
  const box = h('div', { id: 'policyReads' }, h('p', { class: 'muted' }, 'Loading…'));
  mount(ctx.main(), h('h1', {}, 'Who has read what'), box);
  try {
    const res = await api('policyReads');
    box.replaceChildren(...res.policies.map((p) => h('details', { class: 'hazard-card' },
      h('summary', {}, h('span', { class: 'hz-name' }, p.title),
        h('span', { class: 'pill complete' }, `${p.readBy.length} read`), h('span', { class: `pill ${p.notRead.length ? 'awaiting' : 'complete'}` }, `${p.notRead.length} not yet`)),
      h('div', { class: 'hz-body' },
        h('p', { class: 'muted small' }, `Version ${p.version}`),
        h('h3', {}, 'Not read yet'), p.notRead.length ? h('ul', {}, p.notRead.map((n) => h('li', {}, n))) : h('p', { class: 'muted' }, 'Everyone has read it.'),
        h('h3', {}, 'Read'), p.readBy.length ? h('ul', {}, p.readBy.map((r) => h('li', {}, `${r.name} · ${fmt(r.at)}`))) : h('p', { class: 'muted' }, 'Nobody yet.')))));
  } catch (e) { box.replaceChildren(h('p', { class: 'error' }, e instanceof OfflineError ? 'You need internet to see this.' : e.message)); }
}
