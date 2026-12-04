/* eslint-disable */
/* global WebImporter */

/**
 * Parser: table-agenda  (option: header)
 * Source: `.rich-text-component > table` (legacy event agenda). pageInstances select single
 *   outer <td>s (and the "TIME" header cell is also tagged as a cards-label-tile), so the parser
 *   climbs to the outermost <table> and emits it once.
 * Cells hold Word-pasted nested tables; their paragraphs are flattened into the cell.
 * Block shape (blocks/table-agenda/README.md): one row per agenda item,
 *   cell 1 = time slot, cell 2 = session, extra cells allowed (speakers);
 *   single-cell rows span the full width. Option `header` when the first row is a heading row
 *   (<th>s, or every cell is bold-only text such as TIME | SESSION | PANELIST).
 */

const BLOCK = 'table-agenda';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/[\s ]+/g, ' ').trim();

function outermostTable(el) {
  let t = el.closest('table');
  if (!t) return null;
  let up = t.parentElement && t.parentElement.closest('table');
  while (up) {
    t = up;
    up = t.parentElement && t.parentElement.closest('table');
  }
  return t;
}

function findContainers(element) {
  const t = outermostTable(element);
  if (t) return [t];
  const down = [...element.querySelectorAll('table')].filter((x) => !x.parentElement.closest('table'));
  return down;
}

function ownRows(table) {
  return [...table.rows].filter((r) => r.closest('table') === table);
}

/** inline-clean copy of a node: unwrap spans, drop styles */
function inlineCopy(node) {
  const c = node.cloneNode(true);
  if (c.nodeType !== 1) return c;
  c.querySelectorAll('span, font').forEach((s) => s.replaceWith(...s.childNodes));
  c.removeAttribute('style');
  c.querySelectorAll('[style]').forEach((n) => n.removeAttribute('style'));
  if (c.tagName === 'SPAN' || c.tagName === 'FONT') {
    const frag = c.ownerDocument.createDocumentFragment();
    frag.append(...c.childNodes);
    return frag;
  }
  return c;
}

function cellContent(document, td) {
  const out = [];
  const pushText = (nodes) => {
    const p = document.createElement('p');
    nodes.forEach((n) => p.append(inlineCopy(n)));
    while (p.lastChild && p.lastChild.nodeName === 'BR') p.lastChild.remove();
    if (clean(p.textContent) || p.querySelector('img')) out.push(p);
  };
  const walk = (root) => {
    let inline = [];
    const flush = () => { if (inline.length) { pushText(inline); inline = []; } };
    [...root.childNodes].forEach((n) => {
      if (n.nodeType === 3) { if (n.textContent.trim()) inline.push(n); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (tag === 'TABLE') {
        flush();
        n.querySelectorAll('td, th').forEach((inner) => {
          if (inner.querySelector('table')) return;
          walk(inner);
        });
      } else if (/^(P|DIV|H[1-6]|LI)$/.test(tag)) {
        flush();
        if (n.querySelector('table')) walk(n);
        else if (/^H[1-6]$/.test(tag)) {
          const p = document.createElement('p');
          const s = document.createElement('strong');
          s.textContent = clean(n.textContent);
          p.append(s);
          if (clean(n.textContent)) out.push(p);
        } else pushText([...n.childNodes]);
      } else if (tag === 'UL' || tag === 'OL') {
        flush();
        if (clean(n.textContent)) out.push(inlineCopy(n));
      } else if (tag === 'BR') {
        inline.push(n);
      } else {
        inline.push(n);
      }
    });
    flush();
  };
  walk(td);
  return out;
}

function isHeaderRow(row) {
  const cells = [...row.cells];
  if (!cells.length) return false;
  if (cells.every((c) => c.tagName === 'TH')) return true;
  return cells.every((c) => {
    const text = clean(c.textContent);
    if (!text || c.querySelector('table')) return false;
    const bold = [...c.querySelectorAll('strong, b')].map((b) => clean(b.textContent)).join(' ');
    return clean(bold) === text && text.length < 40;
  });
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((table) => {
    if (done.has(table)) return;
    done.add(table);

    const rows = ownRows(table);
    if (!rows.length) return;

    const header = isHeaderRow(rows[0]) && rows.length > 1;
    const cells = [];
    rows.forEach((row, i) => {
      const r = [...row.cells].map((td) => {
        if (header && i === 0) return clean(td.textContent);
        const c = cellContent(document, td);
        return c.length ? c : '';
      });
      if (r.every((c) => c === '')) return;
      cells.push(r);
    });
    if (!cells.length) return;

    const block = WebImporter.Blocks.createBlock(document, {
      name: header ? `${BLOCK} (header)` : BLOCK,
      cells,
    });
    table.replaceWith(block);
  });
}
