/* eslint-disable */
/* global WebImporter */

/**
 * Parser: cards-label-tile
 * Source: legacy Sitecore spot list (`.spot-list-layout .spot-holder`). pageInstances select a
 *   single `figure.spot-image`, so the parser climbs to `.spot-holder` and emits it once.
 * Each spot (`.spot-layout`): `span.spot-label` (tile label), `figure` with a linked
 *   `<bg-image desktop-src>` background, `h2.spot-title`, `.spot-description`, optional `.spot-date`.
 *   Text-only spots (`.spot-with-text.overlay`, /solutions/finance-risk-and-compliance): `span.label`,
 *   `h2.title > a`, `div.text`, an empty full-card `a.spot-link` -> label, linked title, text.
 * Block shape (blocks/cards-label-tile/README.md): one row per tile, a single cell
 *   (extra content is merged into the tile): label, image, linked title, description.
 * Agenda-table cells mis-tagged as label tiles are left for the table-agenda parser.
 */

const BLOCK = 'cards-label-tile';
const ORIGIN = 'https://www.capco.com';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

function findContainers(element) {
  const up = element.closest('.spot-holder') || element.closest('.spot-list-layout');
  if (up) return [up];
  const down = [...element.querySelectorAll('.spot-holder')];
  return down.length ? down : [element];
}

const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();

function absolute(src) {
  if (!src) return '';
  if (/^(https?:)?\/\//.test(src)) return src.startsWith('//') ? `https:${src}` : src;
  if (src.startsWith('/')) return `${ORIGIN}${src}`;
  return src;
}

function spotImage(document, spot) {
  const bg = spot.querySelector('bg-image');
  let src = bg && (bg.getAttribute('desktop-src') || bg.getAttribute('tablet-src') || bg.getAttribute('mobile-src'));
  if (!src) {
    const img = spot.querySelector('img[src]');
    src = img && img.getAttribute('src');
  }
  if (!src || src.startsWith('data:') || /backgroundImage/.test(src)) return null;
  const img = document.createElement('img');
  img.src = absolute(src);
  // source <img> is a Vue background placeholder without alt text
  img.alt = (bg && bg.getAttribute('alt')) || '';
  return img;
}

function parseSpot(document, spot) {
  const cell = [];
  const label = spot.querySelector('.spot-label') || spot.querySelector('.spot-with-text > .label');
  const labelText = label ? clean(label.textContent.replace(/ /g, ' ')) : '';
  if (labelText) {
    const p = document.createElement('p');
    p.textContent = labelText;
    cell.push(p);
  }

  const link = spot.querySelector('figure a[href], .spot-image a[href]');
  // text-only spots link the title (and an empty full-card overlay link) instead of an image
  const textLink = link ? null : spot.querySelector('.title a[href], .spot-title a[href], a.spot-link[href]');
  const href = (link || textLink) ? (link || textLink).getAttribute('href') : '';
  const img = spotImage(document, spot);
  if (img) {
    const p = document.createElement('p');
    p.append(img);
    cell.push(p);
  }

  const title = spot.querySelector('.spot-title, h1, h2, h3, h4');
  const titleText = title ? clean(title.textContent) : '';
  if (titleText) {
    const h = document.createElement('h3');
    if (href) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = titleText;
      h.append(a);
    } else {
      h.textContent = titleText;
    }
    cell.push(h);
  } else if (href) {
    const p = document.createElement('p');
    const a = document.createElement('a');
    a.href = href;
    a.textContent = labelText || href;
    p.append(a);
    cell.push(p);
  }

  // the live (Vue-rendered) image link carries a hover CTA such as "Read more"
  const linkText = link ? clean(link.textContent) : '';
  if (href && linkText) {
    const p = document.createElement('p');
    const a = document.createElement('a');
    a.href = href;
    a.textContent = linkText;
    p.append(a);
    cell.push(p);
  }

  const desc = spot.querySelector('.spot-description') || spot.querySelector('.spot-with-text > .text');
  if (desc && clean(desc.textContent)) {
    const blocks = [...desc.children].filter((c) => /^(P|UL|OL|H[1-6]|TABLE|BLOCKQUOTE)$/.test(c.tagName));
    if (blocks.length) {
      blocks.forEach((b) => cell.push(b));
    } else {
      const p = document.createElement('p');
      p.append(...desc.childNodes);
      cell.push(p);
    }
  }
  return cell;
}

export default function parse(element, { document }) {
  const done = claimed(document);
  // the catalog also tagged the agenda table header cell ("TIME") as a label tile;
  // agenda tables belong to table-agenda, so leave them untouched here
  if (!element.closest('.spot-holder, .spot-list-layout') && element.closest('table')) return;
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    done.add(container);

    let spots = [...container.querySelectorAll('.spot-layout')];
    if (!spots.length) spots = [...container.querySelectorAll('figure.spot-image')].map((f) => f.parentElement || f);
    if (!spots.length) return;

    const cells = [];
    spots.forEach((spot) => {
      const cell = parseSpot(document, spot);
      if (cell.length) cells.push([cell]);
    });
    if (!cells.length) return;

    const block = WebImporter.Blocks.createBlock(document, { name: BLOCK, cells });
    container.replaceWith(block);
  });
}
