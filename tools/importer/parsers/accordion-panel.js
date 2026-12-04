/* eslint-disable */
/* global WebImporter */

/**
 * Parser: accordion-panel
 * Source: capco.com Sitecore `.m-accordion` (selector targets `.m-accordion .m-accordion__item`).
 * Block shape (blocks/accordion-panel/README.md): one row per item,
 *   cell 1 = label (optional icon image, bold lead-in + optional trailing text),
 *   cell 2 = expandable body (text, lists, links, images).
 * Variant (variants.json) comes from the item background colour:
 *   #000 -> dark, #fff -> light, light grey -> grey, blue hue -> blue, anything else -> plain.
 * The accordion heading (`h2.m-accordion__title`) is kept as default content before the block.
 * Same-shape legacy sources (selector targets their items):
 *   - `.esg-accordion` (ESG pages): `esg-accordion__*` BEM twin of `.m-accordion`.
 *   - `.expandable-content-container` (journal issue pages): `.expandable-content-item` with a
 *     `<label class="expandable-content-label">` and `<article class="expandable-content-text">`
 *     (checkbox toggle); label -> cell 1 (bold), article -> cell 2.
 */

// BEM prefixes of the `.m-accordion`-shaped sources
const PREFIXES = ['m-accordion', 'esg-accordion'];
const ROOT = '.m-accordion, .esg-accordion, .expandable-content-container';
const BLOCK = 'accordion-panel';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

function findContainers(element) {
  const up = element.closest(ROOT);
  if (up) return [up];
  const down = [...element.querySelectorAll(ROOT)].filter((c) => !c.parentElement.closest(ROOT));
  return down.length ? down : [element];
}

function parseColor(value) {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  let m = v.match(/^#([0-9a-f]{3})$/);
  if (m) return m[1].split('').map((c) => parseInt(c + c, 16));
  m = v.match(/^#([0-9a-f]{6})/);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = v.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return [m[1], m[2], m[3]].map(Number);
  if (v === 'white') return [255, 255, 255];
  if (v === 'black') return [0, 0, 0];
  return null;
}

function prefixOf(container) {
  return PREFIXES.find((pfx) => container.matches(`.${pfx}`)) || null;
}

function variantOf(container, pfx) {
  if (!pfx) return null;
  const item = container.querySelector(`.${pfx}__item`);
  const style = (item && item.getAttribute('style')) || '';
  const m = style.match(/background(?:-color)?\s*:\s*([^;]+)/i);
  const rgb = parseColor(m && m[1]);
  if (!rgb) return null;
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max <= 40) return 'dark';
  if (min >= 245) return 'light';
  if (max - min <= 20 && min >= 150) return 'grey';
  if (b > r + 40 && b > g + 40) return 'blue';
  return null;
}

function hasContent(node) {
  if (node.nodeType === 3) return node.textContent.trim().length > 0;
  if (node.nodeType !== 1) return false;
  if (node.matches('img, picture, iframe, video, table, hr')) return true;
  return node.textContent.replace(/ /g, ' ').trim().length > 0 || !!node.querySelector('img, picture, iframe, video');
}

function buildLabel(document, item, pfx) {
  const p = document.createElement('p');
  if (!pfx) {
    // expandable-content: plain label text (+ optional sub label), shown bold
    const label = item.querySelector('.expandable-content-label');
    const sub = label && label.querySelector('.expandable-content-label-sub');
    const subText = sub ? sub.textContent.replace(/\s+/g, ' ').trim() : '';
    if (sub) sub.remove();
    const t = label ? label.textContent.replace(/\s+/g, ' ').trim() : '';
    if (t) {
      const s = document.createElement('strong');
      s.textContent = t;
      p.append(s);
    }
    if (subText) p.append(` ${subText}`);
    return p;
  }
  const img = item.querySelector(`.${pfx}__image img`);
  if (img && img.getAttribute('src')) p.append(img);
  const text = item.querySelector(`.${pfx}__text`) || item.querySelector(`.${pfx}__button`);
  if (text) {
    const strong = text.querySelector('strong');
    if (strong && strong.textContent.trim()) {
      const s = document.createElement('strong');
      s.textContent = strong.textContent.trim();
      p.append(s);
    }
    // everything besides the bold lead-in (spans, or bare text once a cleanup unwrapped them)
    const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();
    let trailing = norm(text.textContent);
    const lead = strong ? norm(strong.textContent) : '';
    if (lead && trailing.startsWith(lead)) trailing = norm(trailing.slice(lead.length));
    else if (lead) trailing = norm(trailing.replace(lead, ''));
    if (trailing) p.append(` ${trailing}`);
    if (!strong && !trailing) {
      const t = text.textContent.replace(/\s+/g, ' ').trim();
      if (t) p.append(t);
    }
  }
  return p;
}

function buildBody(document, item, pfx) {
  const wrap = pfx
    ? (item.querySelector(`.${pfx}__content .${pfx}__wrap`) || item.querySelector(`.${pfx}__content`))
    : item.querySelector('.expandable-content-text');
  if (!wrap) return [];
  // loose text directly in the wrapper (esg-accordion) becomes a paragraph
  return [...wrap.childNodes].filter(hasContent).map((n) => {
    if (n.nodeType !== 3 || pfx === 'm-accordion') return n;
    const p = document.createElement('p');
    p.textContent = n.textContent.replace(/\s+/g, ' ').trim();
    return p;
  });
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    done.add(container);

    const pfx = prefixOf(container);
    const itemSel = pfx ? `.${pfx}__item` : '.expandable-content-item';
    const items = [...container.querySelectorAll(itemSel)];
    if (!items.length) return;

    const cells = [];
    items.forEach((item) => {
      const label = buildLabel(document, item, pfx);
      const body = buildBody(document, item, pfx);
      if (!label.textContent.trim() && !label.querySelector('img') && !body.length) return;
      cells.push([label, body.length ? body : '']);
    });
    if (!cells.length) return;

    const variant = variantOf(container, pfx);
    const block = WebImporter.Blocks.createBlock(document, {
      name: variant ? `${BLOCK} (${variant})` : BLOCK,
      cells,
    });

    const title = pfx ? container.querySelector(`.${pfx}__title`) : null;
    if (title && title.textContent.trim()) {
      const h = document.createElement(/^H[1-6]$/.test(title.tagName) ? title.tagName.toLowerCase() : 'h2');
      h.textContent = title.textContent.trim();
      container.before(h);
    }
    // Intro copy (`.m-accordion__desc`, or any other non-item, non-title content of the wrapper)
    // stays as default content between the heading and the block; replacing the whole container
    // would otherwise drop it.
    const wrapper = items[0].parentElement;
    [...wrapper.children]
      .filter((c) => c !== title && !c.matches(itemSel) && !c.querySelector(itemSel) && hasContent(c))
      .forEach((c) => {
        const kids = c.matches(`.${pfx || 'm-accordion'}__desc, div`) ? [...c.childNodes].filter(hasContent) : [c];
        kids.forEach((k) => {
          if (k.nodeType === 3) {
            const p = document.createElement('p');
            p.textContent = k.textContent.trim();
            container.before(p);
          } else container.before(k);
        });
      });
    container.replaceWith(block);
  });
}
