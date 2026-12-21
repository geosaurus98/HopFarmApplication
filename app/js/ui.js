// Small DOM helpers. Text is always set with textContent, never innerHTML,
// so data typed by users can never inject markup.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, v);
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function mount(root, ...children) {
  root.replaceChildren();
  append(root, children);
}

/** Wraps a button or form handler so a quick second tap is ignored while the first is still running. */
export function guarded(fn) {
  let busy = false;
  return async (...args) => {
    // An ignored form submit must still be stopped, or the browser reloads the page.
    if (busy) { args[0]?.preventDefault?.(); return undefined; }
    busy = true;
    try { return await fn(...args); } finally { busy = false; }
  };
}

/**
 * For "save" buttons that leave the screen: like guarded(), and once the handler
 * returns true (saved) every later tap is ignored too, so a tap that lands while
 * the next screen is still drawing can't save a second copy.
 */
export function savesOnce(fn) {
  let busy = false;
  let saved = false;
  return async (...args) => {
    if (busy || saved) { args[0]?.preventDefault?.(); return undefined; }
    busy = true;
    try {
      const result = await fn(...args);
      if (result === true) saved = true;
      return result;
    } finally { busy = false; }
  };
}

let toastTimer;
let toastShownAt = 0;
export function toast(message, kind = 'ok') {
  const el = document.getElementById('toast');
  el.textContent = message;
  toastShownAt = Date.now();
  // Sit just under the header, however tall the test banner and header are on this screen.
  const place = () => {
    const header = document.getElementById('header');
    if (header) el.style.top = `${Math.max(0, Math.round(header.getBoundingClientRect().bottom)) + 8}px`;
  };
  place();
  requestAnimationFrame(place); setTimeout(place, 300); // the header may still be filling in or wrapping
  el.className = `toast show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 3200);
}

/**
 * Called on every change of screen. A message shown as a save leaves its screen
 * (e.g. "Leaf 3 saved") stays for the screen it leads to, but once the person
 * moves on again it goes, so it never sits over the next screen's Back button.
 */
export function toastOnNavigate(now = Date.now()) {
  const el = typeof document !== 'undefined' && document.getElementById('toast');
  if (!el || !el.classList.contains('show') || now - toastShownAt < 800) return false;
  clearTimeout(toastTimer);
  el.className = 'toast';
  return true;
}

/** Promise-based confirm dialog with large buttons. Resolves true/false. */
export function confirmDialog(title, message, { ok = 'OK', cancel = 'Cancel', danger = false } = {}) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'dialog' },
      h('h2', {}, title),
      message ? h('p', {}, message) : null,
      h('div', { class: 'row end' },
        h('button', { class: 'btn secondary', type: 'button', onclick: () => close(false) }, cancel),
        h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, type: 'button', onclick: () => close(true) }, ok)));
    function close(v) { dlg.close(); dlg.remove(); resolve(v); }
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(false); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

export const fmtDate = (iso) => {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

export const fmtDateTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-NZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const fmtAgo = (iso) => {
  if (!iso) return 'never';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.round(mins / 60)} h ago`;
  return fmtDateTime(iso);
};

export const pct = (x) => `${(Math.round(x * 1000) / 10).toFixed(1)}%`;

export function download(filename, text, type = 'text/csv;charset=utf-8') {
  // A BOM makes Excel open UTF-8 CSV files with the right characters.
  const blob = new Blob(['﻿', text], { type });
  const a = h('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export function field(label, control, { error, hint, id } = {}) {
  return h('div', { class: `field${error ? ' has-error' : ''}` },
    h('label', { for: id || control.id }, label),
    control,
    hint ? h('div', { class: 'hint' }, hint) : null,
    h('div', { class: 'error', 'data-error-for': id || control.id }, error || ''));
}

export function statusPill(status) {
  const cls = {
    'Awaiting Analysis': 'awaiting', 'Analysis In Progress': 'progress', 'Analysis Complete': 'complete',
    Cancelled: 'cancelled', Draft: 'draft',
  }[status] || '';
  return h('span', { class: `pill ${cls}` }, status);
}

export function progressBar(p) {
  return h('div', { class: `progress-track${p.reached ? ' reached' : ''}`, role: 'progressbar', 'aria-valuenow': Math.round(p.pct * 100) },
    h('div', { class: 'bar', style: { width: `${Math.min(100, p.pct * 100)}%` } }));
}

/** Clear a field's error message as soon as the person changes that field. */
export function clearErrorsOnEdit(form) {
  const clear = (e) => {
    const f = e.target.closest?.('.field');
    if (!f || !f.classList.contains('has-error')) return;
    f.classList.remove('has-error');
    f.querySelectorAll('.error').forEach((el) => { el.textContent = ''; });
  };
  form.addEventListener('input', clear);
  form.addEventListener('change', clear);
  form.addEventListener('click', clear);
}

/**
 * Dialog with several choices. `choices`: [{ label, value, kind }] (kind: 'primary' | 'secondary' | 'danger').
 * Resolves with the chosen value, or null if dismissed.
 */
export function choiceDialog(title, message, choices) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'dialog' },
      h('h2', {}, title),
      message ? h('p', {}, message) : null,
      h('div', { class: 'row end wrap' }, choices.map((c) => h('button', {
        class: `btn ${c.kind || 'secondary'}`, type: 'button', 'data-choice': c.value, onclick: () => close(c.value),
      }, c.label))));
    function close(v) { dlg.close(); dlg.remove(); resolve(v); }
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

/** Large dialog showing other content (e.g. help) over the current screen, without leaving it. */
export function contentDialog(title, ...children) {
  const dlg = h('dialog', { class: 'dialog wide-dialog' },
    h('div', { class: 'row', style: { justifyContent: 'space-between' } },
      h('h2', { style: { margin: 0 } }, title),
      h('button', { class: 'btn secondary small', type: 'button', onclick: () => { dlg.close(); dlg.remove(); } }, 'Close')),
    ...children);
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); dlg.close(); dlg.remove(); });
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}
