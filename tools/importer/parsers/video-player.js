/* eslint-disable */
/* global WebImporter */

/**
 * Parser: video-player  (options: controls)
 * Sources (page-templates.json instances[]):
 *   - `body > .o-banner:has(> video)`  homepage ambient banner: direct children `video` + an
 *     OPTIONAL `.o-banner__content` (overlay copy in `.o-banner__left`, usually empty)
 *   - `#main > .m-two-col-teaser .m-two-col-teaser__img-wrap:has(video)`  only child `video`
 *     (click-to-play: `controls`, no autoplay); the teaser text stays default content
 *   - `body > .hero-background-video:has(video)`  legacy boxed ambient hero video (autoplay, muted,
 *     loop, poster; `.bottom-black-gradient` decoration dropped) -> `ambient-boxed`; the overlay
 *     title / CTAs (`.text-overlay .text-content`, written by the source script) become overlay copy
 *   - per-page catalog selectors may point at the teaser or banner; the parser climbs/descends to
 *     the element holding the <video>
 * Instances disagree on direct-child count (1 vs 2), so the poster and the overlay copy are
 * conditional: each is added only when present.
 * Block shape (EDS Video convention + blocks/video-player/README.md): one row, one cell holding
 *   the link to the video, the optional poster image and any optional overlay heading/text.
 * Variant: `controls` when the source video shows controls and does not autoplay;
 *   `ambient-boxed` for the legacy `.hero-background-video` hero (+ `light` on `body.body-bg-light` pages).
 */

const BLOCK = 'video-player';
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
  const legacy = element.closest('.hero-background-video');
  if (legacy) return [legacy];
  const banner = element.closest('.o-banner');
  if (banner) return [banner];
  const wrap = element.closest('.m-two-col-teaser__img-wrap');
  if (wrap) return [wrap];
  if (element.querySelector(':scope > video, :scope > iframe')) return [element];
  const inner = [...element.querySelectorAll('.m-two-col-teaser__img-wrap, .o-banner')]
    .filter((e) => e.querySelector('video, iframe'));
  if (inner.length) return inner;
  return element.querySelector('video, iframe') ? [element] : [];
}

function videoSrc(container) {
  const video = container.querySelector('video');
  if (video) {
    const source = video.querySelector('source[src]');
    return { video, src: absolute((source && source.getAttribute('src')) || video.getAttribute('src') || '') };
  }
  const iframe = container.querySelector('iframe[src]');
  return { video: null, src: iframe ? absolute(iframe.getAttribute('src')) : '' };
}

/**
 * Optional overlay copy: banners have a content area (`.o-banner__content`, often empty); the
 * legacy `.hero-background-video` gets its title (h1) and CTA links in `.text-overlay
 * .text-content` from the source page script (present in the live DOM, absent from static HTML).
 */
function overlayNodes(document, container) {
  const out = [];
  const content = container.querySelector(':scope > .o-banner__content, :scope > .text-overlay .text-content, :scope > .text-overlay');
  if (!content) return out;
  content.querySelectorAll('h1, h2, p, .o-banner__text').forEach((n) => {
    if (n.parentElement.closest('p, h1, h2, .o-banner__text')) return;
    const t = clean(n.textContent);
    if (!t) return;
    const el = document.createElement(/^H[12]$/.test(n.tagName) ? n.tagName.toLowerCase() : 'p');
    el.textContent = t;
    out.push(el);
  });
  content.querySelectorAll('.text-cta a[href]').forEach((link) => {
    const t = clean(link.textContent);
    if (!t) return;
    const a = document.createElement('a');
    a.href = absolute(link.getAttribute('href'));
    a.textContent = t;
    const p = document.createElement('p');
    p.append(a);
    out.push(p);
  });
  return out;
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container) || container.matches('main, #main, body')) return;
    done.add(container);

    const { video, src } = videoSrc(container);
    if (!src) return;

    const cell = [];
    const p = document.createElement('p');
    const a = document.createElement('a');
    a.href = src;
    a.textContent = src;
    p.append(a);
    cell.push(p);

    const poster = video && video.getAttribute('poster');
    if (poster) {
      const img = document.createElement('img');
      img.src = absolute(poster);
      img.alt = '';
      cell.push(img);
    }

    cell.push(...overlayNodes(document, container));

    const controls = !!video && video.hasAttribute('controls') && !video.hasAttribute('autoplay');
    let variant = controls ? 'controls' : null;
    if (container.matches('.hero-background-video')) {
      // on a light legacy page (body.body-bg-light, careers/india) the boxed video fades into the
      // light page background instead of black: its own look
      const light = document.body && document.body.classList.contains('body-bg-light');
      variant = light ? 'ambient-boxed, light' : 'ambient-boxed';
    }
    const block = WebImporter.Blocks.createBlock(document, {
      name: variant ? `${BLOCK} (${variant})` : BLOCK,
      cells: [[cell]],
    });
    container.replaceWith(block);
  });
}
