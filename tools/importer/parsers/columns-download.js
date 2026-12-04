/* eslint-disable */
/* global WebImporter */

/**
 * Parser: columns-download
 * Source: legacy Sitecore article PDF block (`.details-page-article .article-pdf-block`):
 *   `.image-holder img` (document cover), `.text-holder .title` (document title),
 *   `.download-btn a.btn-big` (DOWNLOAD) plus a duplicate empty overlay `a.download-link`.
 *   pageInstances select the same `div.article-pdf-block`; the parser climbs to it from any child.
 * Block shape (columns convention, blocks/columns-download/README.md): one row per download with
 *   the same three columns: cover image | title text | download link (rendered as a button).
 *   A missing image/title stays an empty cell (the block drops empty cells); a block with no link
 *   and no title is removed.
 */

const ORIGIN = 'https://www.capco.com';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/[\s ﻿]+/g, ' ').trim();

function absolute(src) {
  if (!src) return '';
  if (src.startsWith('//')) return `https:${src}`;
  if (src.startsWith('/')) return `${ORIGIN}${src}`;
  return src;
}

function findContainers(element) {
  const up = element.closest('.article-pdf-block');
  if (up) return [up];
  const down = [...element.querySelectorAll('.article-pdf-block')];
  return down.length ? down : [element];
}

function parseRow(document, holder) {
  const row = [];
  const srcImg = holder.querySelector('.image-holder img[src], img[src]');
  const src = srcImg && srcImg.getAttribute('src');
  if (src && !src.startsWith('data:')) {
    const img = document.createElement('img');
    img.src = absolute(src);
    img.alt = srcImg.getAttribute('alt') || '';
    row.push(img);
  } else {
    row.push('');
  }

  const titleEl = holder.querySelector('.text-holder .title, .text-holder, .title');
  const title = titleEl ? clean(titleEl.textContent) : '';
  if (title) {
    const p = document.createElement('p');
    p.textContent = title;
    row.push(p);
  } else {
    row.push('');
  }

  const link = [...holder.querySelectorAll('a[href]')].find((a) => clean(a.textContent))
    || holder.querySelector('a[href]');
  if (link) {
    const a = document.createElement('a');
    a.href = absolute(link.getAttribute('href'));
    a.textContent = clean(link.textContent) || 'Download';
    const p = document.createElement('p');
    p.append(a);
    row.push(p);
  } else {
    row.push('');
  }
  return { row, useful: !!(title || link) };
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((holder) => {
    if (done.has(holder)) return;
    done.add(holder);
    const { row, useful } = parseRow(document, holder);
    if (!useful) {
      if (holder.isConnected) holder.remove();
      return;
    }
    const block = WebImporter.Blocks.createBlock(document, { name: 'columns-download', cells: [row] });
    holder.replaceWith(block);
  });
}
