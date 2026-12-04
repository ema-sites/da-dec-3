/* eslint-disable */
/* global WebImporter */

/**
 * Parser: hero-topic  (no options)
 * Sources (page-templates.json instances[]):
 *   - `body > .o-banner:has(> video)`  topic hub hero (/ai): direct child `video.o-banner__video`
 *     (mp4 source, autoplay/muted/loop), `.o-banner__left` h1 title, `.o-banner__text` lead
 *     (often only a <br>), `p.o-banner__cat-intro`, `.o-banner__flex` category tag links, and an
 *     OPTIONAL `.o-banner__right .o-banner__campaign` slick slider of featured `.m-card`s
 *   - per-page catalog selectors may point inside the banner; the parser climbs to `.o-banner`
 * Block shape (EDS hero convention, blocks/hero-topic/README.md rows 1-2):
 *   row 1 = background: link to the video (link text = URL only), or picture
 *   row 2 = h1, intro paragraphs, list of topic tag links (+ stat paragraphs when present)
 * The featured campaign cards become a `carousel-cards` block right after the hero (slick
 * clones and duplicates skipped), as the hero-banner parser does for `.o-banner__campaign`.
 * Every part except the title is conditional: instances differ in lead, tags and campaign.
 */

const BLOCK = 'hero-topic';
const ORIGIN = 'https://www.capco.com';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/[\s ﻿]+/g, ' ').trim();

function absolute(url) {
  if (!url) return '';
  if (url.startsWith('//')) return `https:${url}`;
  if (url.startsWith('/')) return `${ORIGIN}${url}`;
  return url;
}

function findContainers(element) {
  const up = element.closest('.o-banner');
  if (up) return [up];
  const down = [...element.querySelectorAll('.o-banner')].filter((d) => !d.parentElement.closest('.o-banner'));
  return down.length ? [down[0]] : [];
}

function makeImg(document, src, alt) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt || '';
  return img;
}

function para(document, text) {
  const p = document.createElement('p');
  p.textContent = text;
  return p;
}

function mediaCell(document, container) {
  const video = container.querySelector(':scope > video');
  if (video) {
    const source = video.querySelector('source[src]');
    const src = absolute((source && source.getAttribute('src')) || video.getAttribute('src') || '');
    if (src) {
      const p = document.createElement('p');
      const a = document.createElement('a');
      a.href = src;
      a.textContent = src;
      p.append(a);
      return [p];
    }
  }
  const img = container.querySelector(':scope > img, :scope > picture img');
  if (img && img.getAttribute('src')) return [makeImg(document, absolute(img.getAttribute('src')), img.getAttribute('alt'))];
  return [];
}

function contentCell(document, container) {
  const out = [];
  const left = container.querySelector('.o-banner__left') || container;
  const title = clean((left.querySelector('.o-banner__title, h1, h2') || {}).textContent);
  if (title) {
    const h = document.createElement('h1');
    h.textContent = title;
    out.push(h);
  }
  left.querySelectorAll('.o-banner__text, .o-banner__cat-intro').forEach((n) => {
    const ps = [...n.querySelectorAll('p')].map((p) => clean(p.textContent)).filter(Boolean);
    (n.tagName === 'P' || !ps.length ? [clean(n.textContent)] : ps).filter(Boolean)
      .forEach((t) => out.push(para(document, t)));
  });
  const tags = [...left.querySelectorAll('.o-banner__flex a, .o-banner__flex .a-category')]
    .filter((a, i, all) => all.indexOf(a) === i && clean(a.textContent));
  if (tags.length) {
    const ul = document.createElement('ul');
    tags.forEach((a) => {
      const li = document.createElement('li');
      const href = a.getAttribute('href');
      if (href) {
        const link = document.createElement('a');
        link.href = absolute(href);
        link.textContent = clean(a.textContent);
        li.append(link);
      } else li.textContent = clean(a.textContent);
      ul.append(li);
    });
    out.push(ul);
  }
  // stat cards (topic banners without a campaign slider)
  container.querySelectorAll('.o-banner__right .m-icon-card').forEach((card) => {
    const name = clean((card.querySelector('.m-icon-card__name') || {}).textContent);
    const label = clean((card.querySelector('.m-icon-card__label') || {}).textContent);
    if (!name && !label) return;
    const p = document.createElement('p');
    if (name) {
      const strong = document.createElement('strong');
      strong.textContent = name;
      p.append(strong);
    }
    if (label) p.append(name ? ` ${label}` : label);
    out.push(p);
  });
  return out;
}

/** `.o-banner__campaign` featured cards -> carousel-cards block (image | eyebrow, h3, text, link). */
function campaignBlock(document, container) {
  const campaign = container.querySelector('.o-banner__campaign');
  if (!campaign) return null;
  const seen = new Set();
  const rows = [];
  [...campaign.querySelectorAll('.m-card')].filter((c) => !c.closest('.slick-cloned')).forEach((card) => {
    const link = card.querySelector('a[href]') || card.closest('a[href]');
    const href = link ? absolute(link.getAttribute('href')) : '';
    const title = clean((card.querySelector('.m-card__title, h2, h3') || {}).textContent);
    const key = `${href}|${title}`;
    if (seen.has(key) || (!href && !title)) return;
    seen.add(key);
    const img = card.querySelector('img');
    const src = img && (img.getAttribute('src') || img.getAttribute('data-src'));
    const imgCell = src && !src.startsWith('data:') ? [makeImg(document, absolute(src), img.getAttribute('alt'))] : '';
    const body = [];
    const eyebrow = [clean((card.querySelector('.m-card__tag') || {}).textContent), clean((card.querySelector('time, .m-card__date') || {}).textContent)].filter(Boolean).join(' | ');
    if (eyebrow) body.push(para(document, eyebrow));
    if (title) {
      const h = document.createElement('h3');
      h.textContent = title;
      body.push(h);
    }
    const desc = card.querySelector('.m-card__desc');
    if (desc) {
      const ps = [...desc.querySelectorAll('p')].map((p) => clean(p.textContent)).filter(Boolean);
      (ps.length ? ps : [clean(desc.textContent)]).filter(Boolean).forEach((t) => body.push(para(document, t)));
    }
    const time = clean((card.querySelector('.m-card__time') || {}).textContent);
    if (time) body.push(para(document, time));
    if (href) {
      const p = document.createElement('p');
      const a = document.createElement('a');
      a.href = href;
      a.textContent = clean((card.querySelector('.m-card__btn') || {}).textContent) || title || href;
      p.append(a);
      body.push(p);
    }
    if (!imgCell && !body.length) return;
    rows.push([imgCell, body.length ? body : '']);
  });
  if (!rows.length) return null;
  return WebImporter.Blocks.createBlock(document, { name: 'carousel-cards', cells: rows });
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container) || container.matches('main, #main, body')) return;
    done.add(container);
    const media = mediaCell(document, container);
    const content = contentCell(document, container);
    if (!media.length && !content.length) return;
    const cells = [[media.length ? media : ''], [content.length ? content : '']];
    const block = WebImporter.Blocks.createBlock(document, { name: BLOCK, cells });
    const campaign = campaignBlock(document, container);
    if (campaign) container.replaceWith(block, campaign);
    else container.replaceWith(block);
  });
}
