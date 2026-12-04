/* eslint-disable */
/* global WebImporter */

/**
 * Parser: cards-icon
 * Source: builder.io section on alumni pages (`.homepage-network__container` /
 *   `#po-main-container`) holding three or more `.builder-column`s, each an icon image wrapped
 *   in a link plus a short label.
 * Block shape (blocks/cards-icon/README.md): one row per card,
 *   cell 1 = icon image, cell 2 = short label (linked when the source icon is linked).
 * The source link wraps only the image, so it is rebuilt on the label text.
 */

const BLOCK = 'cards-icon';
const COLUMNS = ':scope > div > div > .builder-column';
const DONE = new WeakMap();

// builder.io sections are rendered from alumni.capco.com; their relative URLs belong to that host
const BUILDER_ORIGIN = 'https://alumni.capco.com';
function builderUrl(url) {
  if (!url) return '';
  if (url.startsWith('//')) return `https:${url}`;
  if (url.startsWith('/') && !url.startsWith('/-/media')) return `${BUILDER_ORIGIN}${url}`;
  return url;
}

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

function findContainer(element) {
  let node = element;
  while (node && node.nodeType === 1) {
    if (node.querySelectorAll(COLUMNS).length >= 1) return node;
    node = node.parentElement;
  }
  const inner = [...element.querySelectorAll('div')].find((d) => d.querySelectorAll(COLUMNS).length >= 3);
  return inner || element;
}

function textBlocks(document, column) {
  const out = [];
  const texts = column.querySelectorAll('[data-testid="builder-component-text"]');
  const scopes = texts.length ? [...texts] : [column];
  scopes.forEach((scope) => {
    const paras = [...scope.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li')];
    if (paras.length) {
      paras.forEach((p) => {
        const t = p.textContent.replace(/\s+/g, ' ').trim();
        if (t) out.push(t);
      });
    } else {
      const t = scope.textContent.replace(/\s+/g, ' ').trim();
      if (t) out.push(t);
    }
  });
  return out;
}

export default function parse(element, { document }) {
  const done = claimed(document);
  const container = findContainer(element);
  if (done.has(container)) return;
  done.add(container);

  const columns = [...container.querySelectorAll(COLUMNS)];
  const items = columns.length ? columns : [container];

  const cells = [];
  items.forEach((col) => {
    const img = col.querySelector('img');
    const link = col.querySelector('a[href]');
    const href = link ? builderUrl(link.getAttribute('href')) : '';
    const texts = textBlocks(document, col);
    if (!img && !texts.length) return;

    const iconCell = [];
    if (img && img.getAttribute('src')) {
      const i = document.createElement('img');
      i.src = builderUrl(img.getAttribute('src'));
      i.alt = img.getAttribute('alt') || '';
      iconCell.push(i);
    }

    const textCell = texts.map((t, idx) => {
      const p = document.createElement('p');
      if (idx === 0 && href) {
        const a = document.createElement('a');
        a.href = href;
        a.textContent = t;
        p.append(a);
      } else {
        p.textContent = t;
      }
      return p;
    });
    if (!textCell.length && href) {
      const p = document.createElement('p');
      const a = document.createElement('a');
      a.href = href;
      a.textContent = href;
      p.append(a);
      textCell.push(p);
    }

    cells.push([iconCell.length ? iconCell : '', textCell.length ? textCell : '']);
  });
  if (!cells.length) return;

  const block = WebImporter.Blocks.createBlock(document, { name: BLOCK, cells });
  container.replaceWith(block);
}
