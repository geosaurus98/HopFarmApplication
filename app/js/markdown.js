// A very small, safe Markdown renderer for policy text: headings, paragraphs, bullet and numbered lists,
// pipe tables, bold, italic, links and images from the app's own policy-images folder.
// It builds elements (never innerHTML), so text from the sheet cannot inject markup.
import { h } from './ui.js';

const IMG = /^policy-images\/[\w.-]+\.(png|jpe?g|webp)$/;
const URL_OK = /^https?:\/\/[^\s]+$/;

/** Bold, italic, links and images inside one line of text. */
export function inline(text) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|!\[[^\]]*\]\([^)\s]+\)|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)]+)/g;
  let last = 0; let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) out.push(h('strong', {}, t.slice(2, -2)));
    else if (t.startsWith('![')) {
      const [, alt, src] = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(t);
      out.push(IMG.test(src) ? h('img', { src, alt, class: 'policy-img', loading: 'lazy' }) : alt);
    } else if (t.startsWith('[')) {
      const [, label, href] = /^\[([^\]]+)\]\((.+)\)$/.exec(t);
      out.push(h('a', { href, target: '_blank', rel: 'noopener' }, label));
    } else if (t.startsWith('*')) out.push(h('em', {}, t.slice(1, -1)));
    else if (URL_OK.test(t)) out.push(h('a', { href: t, target: '_blank', rel: 'noopener' }, t));
    else out.push(t);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

/** Turns policy text into a list of elements. */
export function renderMarkdown(src) {
  const lines = String(src || '').replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const head = /^(#{1,4})\s+(.*)$/.exec(line);
    if (head) { out.push(h(head[1].length === 1 ? 'h2' : head[1].length === 2 ? 'h2' : 'h3', {}, inline(head[2].trim()))); i++; continue; }
    if (/^\s*\|/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      const header = cells(line); i += 2;
      const body = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) { body.push(cells(lines[i])); i++; }
      out.push(h('div', { class: 'table-wrap' }, h('table', { class: 'policy-table' },
        h('thead', {}, h('tr', {}, header.map((c) => h('th', {}, inline(c))))),
        h('tbody', {}, body.map((r) => h('tr', {}, header.map((_, k) => h('td', {}, inline(r[k] || ''))))))))); continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && (/^\s*[-*]\s+/.test(lines[i]) || (!lines[i].trim() && /^\s*[-*]\s+/.test(lines[i + 1] || '')))) {
        if (lines[i].trim()) items.push(h('li', {}, inline(lines[i].replace(/^\s*[-*]\s+/, '')))); i++;
      }
      out.push(h('ul', {}, items)); continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && (/^\s*\d+\.\s+/.test(lines[i]) || (!lines[i].trim() && /^\s*\d+\.\s+/.test(lines[i + 1] || '')))) {
        if (lines[i].trim()) items.push(h('li', {}, inline(lines[i].replace(/^\s*\d+\.\s+/, '')))); i++;
      }
      out.push(h('ol', {}, items)); continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*[-*]\s|\s*\d+\.\s|\s*\|)/.test(lines[i])) { para.push(lines[i].trim()); i++; }
    out.push(h('p', {}, inline(para.join(' '))));
  }
  return out;
}
