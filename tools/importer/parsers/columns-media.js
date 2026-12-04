/* eslint-disable */
/* global WebImporter */

/**
 * Parser: columns-media
 * Source: builder.io two-column section on alumni pages (`#po-main-container` /
 *   `.homepage-network__container`): exactly two `.builder-column`s, one with rich text
 *   (`builder-component-text`) and one with an image or a video embed (`builder-component-video`
 *   embedly iframe, or an image linked to YouTube).
 * Block shape (blocks/columns-media/README.md): one row, two cells in source order:
 *   text cell (heading, paragraphs, links, linked badge images) and media cell
 *   (image, or poster image + YouTube/Vimeo/MP4 link that the block turns into a player).
 * Legacy source: `section.two-column-text .two-column-container` (`.column-1` / `.column-2`, each a
 *   `.rich-text-component`): a column holding only an image or a video iframe is the media cell,
 *   the other keeps its rich text as-is (paragraphs, lists, links).
 * New-design source: `#main > .m-two-col-rte .m-two-col-rte__wrap` (two `.m-two-col-rte__col`, each a
 *   `.rich-text-component`): parsed like the legacy two-column text (text + text, or text + image).
 * Legacy source (option `case-study`): `.case-study-container article.case-study` success-story promo: `.case-study__content`
 *   (super-title, h2, text, `a.btn-big` CTA -> bold button link) beside `.case-study__image` img.
 * Variant: `grey` for the video variant (catalog v_bec056bd3269 is the only grey instance and the
 *   only one with an embedded video player); everything else is plain.
 */

const BLOCK = 'columns-media';
const COLUMNS = ':scope > div > div > .builder-column';
const VIDEO_RE = /youtube\.com|youtu\.be|vimeo\.com|\.mp4(\?|$)/i;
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

const clean = (t) => (t || '').replace(/[\s﻿]+/g, ' ').trim();

function findContainer(element) {
  let node = element;
  while (node && node.nodeType === 1) {
    if (node.querySelectorAll(COLUMNS).length >= 2) return node;
    node = node.parentElement;
  }
  const inner = [...element.querySelectorAll('div')].find((d) => d.querySelectorAll(COLUMNS).length >= 2);
  return inner || element;
}

function makeImg(document, src, alt) {
  const img = document.createElement('img');
  img.src = builderUrl(src);
  img.alt = alt || '';
  return img;
}

function linkP(document, href, text) {
  const p = document.createElement('p');
  const a = document.createElement('a');
  a.href = builderUrl(href);
  a.textContent = text || href;
  p.append(a);
  return p;
}

/** embedly iframe -> { url, poster } */
function videoFromIframe(iframe) {
  const src = iframe.getAttribute('src') || '';
  let url = src;
  let poster = '';
  try {
    const u = new URL(src, 'https://www.capco.com/');
    if (/embedly/.test(u.hostname)) {
      url = u.searchParams.get('url') || u.searchParams.get('src') || src;
      poster = u.searchParams.get('image') || '';
    }
  } catch (e) { /* keep raw src */ }
  return { url, poster };
}

function isMediaColumn(col) {
  if (col.querySelector('iframe, video, [data-testid="builder-component-video"]')) return true;
  const text = [...col.querySelectorAll('[data-testid="builder-component-text"]')].map((t) => clean(t.textContent)).join('');
  return !!col.querySelector('img') && !text;
}

function mediaCell(document, col) {
  const out = [];
  const iframe = col.querySelector('iframe');
  if (iframe) {
    const { url, poster } = videoFromIframe(iframe);
    if (poster) out.push(makeImg(document, poster, iframe.getAttribute('title') || ''));
    if (url) out.push(linkP(document, url, url));
    return out;
  }
  const video = col.querySelector('video');
  if (video) {
    const src = video.getAttribute('src') || (video.querySelector('source') || { getAttribute: () => '' }).getAttribute('src');
    const poster = video.getAttribute('poster');
    if (poster) out.push(makeImg(document, poster, ''));
    if (src) out.push(linkP(document, src, src));
    return out;
  }
  const img = col.querySelector('img');
  if (img && img.getAttribute('src')) out.push(makeImg(document, img.getAttribute('src'), img.getAttribute('alt')));
  const link = col.querySelector('a[href]');
  if (link) {
    const href = link.getAttribute('href');
    // an image linked to a video becomes a poster + video link; other links are kept as a CTA
    out.push(linkP(document, href, VIDEO_RE.test(href) ? href : (clean(link.textContent) || href)));
  }
  return out;
}

function cleanParagraph(document, p) {
  const c = p.cloneNode(true);
  c.querySelectorAll('.ql-cursor').forEach((n) => n.remove());
  c.querySelectorAll('span').forEach((s) => s.replaceWith(...s.childNodes));
  c.removeAttribute('style');
  c.querySelectorAll('a[href]').forEach((a) => a.setAttribute('href', builderUrl(a.getAttribute('href'))));
  c.querySelectorAll('[style]').forEach((n) => n.removeAttribute('style'));
  return c;
}

function fontSize(p) {
  let max = 0;
  [p, ...p.querySelectorAll('[style]')].forEach((n) => {
    const m = (n.getAttribute('style') || '').match(/font-size:\s*(\d+)px/);
    if (m) max = Math.max(max, Number(m[1]));
  });
  return max;
}

function textCell(document, col) {
  const out = [];
  let heading = false;
  [...col.querySelectorAll(':scope > div')].forEach((comp) => {
    const kind = comp.getAttribute('data-testid') || '';
    if (kind === 'builder-component-text') {
      comp.querySelectorAll('p, h1, h2, h3, h4, h5, h6, ul, ol').forEach((p) => {
        if (p.parentElement.closest('ul, ol')) return;
        if (!clean(p.textContent) && !p.querySelector('img')) return;
        if (/^H[1-6]$/.test(p.tagName)) {
          heading = true;
          const h = document.createElement(p.tagName.toLowerCase());
          h.textContent = clean(p.textContent);
          out.push(h);
          return;
        }
        if (p.tagName === 'P' && !heading && fontSize(p) >= 24) {
          heading = true;
          const big = [...p.querySelectorAll('[style]')].filter((n) => /font-size:\s*(2[4-9]|[3-9]\d)px/.test(n.getAttribute('style')));
          const strong = p.querySelector('strong');
          // "Lead-in: rest" paragraphs keep the bold lead-in as the heading text
          const hText = clean((strong && strong.textContent) || (big[0] && big[0].textContent) || p.textContent);
          const h = document.createElement('h2');
          h.textContent = hText;
          out.push(h);
          const rest = clean(p.textContent).replace(hText, '').trim();
          if (rest) {
            const rp = document.createElement('p');
            rp.textContent = rest;
            out.push(rp);
          }
          return;
        }
        out.push(cleanParagraph(document, p));
      });
    } else {
      // image / badge components inside the text column (e.g. app-store badges)
      const img = comp.querySelector('img');
      const link = comp.querySelector('a[href]');
      if (img && img.getAttribute('src')) {
        const p = document.createElement('p');
        const i = makeImg(document, img.getAttribute('src'), img.getAttribute('alt'));
        if (link) {
          const a = document.createElement('a');
          a.href = builderUrl(link.getAttribute('href'));
          a.append(i);
          p.append(a);
        } else p.append(i);
        out.push(p);
      } else if (link && clean(link.textContent)) {
        out.push(linkP(document, link.getAttribute('href'), clean(link.textContent)));
      } else if (clean(comp.textContent)) {
        const p = document.createElement('p');
        p.textContent = clean(comp.textContent);
        out.push(p);
      }
    }
  });
  return out;
}

function legacyMediaCell(document, col) {
  const iframe = col.querySelector('iframe[src]');
  if (iframe) return [linkP(document, iframe.getAttribute('src'), iframe.getAttribute('src'))];
  const img = col.querySelector('img');
  return img && img.getAttribute('src') ? [makeImg(document, img.getAttribute('src'), img.getAttribute('alt'))] : [];
}

function legacyTextCell(col) {
  const rt = col.querySelector('.rich-text-component') || col;
  return [...rt.childNodes].filter((n) => (n.nodeType === 1 && (clean(n.textContent) || n.querySelector('img'))) || (n.nodeType === 3 && clean(n.textContent)));
}

function parseTwoColumnText(document, container) {
  const columns = [...container.querySelectorAll(':scope > .column-1, :scope > .column-2, :scope > .m-two-col-rte__col')];
  if (!columns.length) return;
  const row = columns.map((col) => {
    const media = !clean(col.textContent) && col.querySelector('img, iframe');
    const cell = media ? legacyMediaCell(document, col) : legacyTextCell(col);
    return cell.length ? cell : '';
  });
  if (row.every((c) => c === '')) return;
  container.replaceWith(WebImporter.Blocks.createBlock(document, { name: BLOCK, cells: [row] }));
}

function parseCaseStudy(document, container) {
  const study = container.querySelector('.case-study') || container;
  const content = study.querySelector('.case-study__content');
  const text = [];
  if (content) {
    [...content.children].forEach((n) => {
      if (!clean(n.textContent) && !n.querySelector('img')) return;
      if (n.tagName === 'A') {
        const p = document.createElement('p');
        const strong = document.createElement('strong');
        const a = document.createElement('a');
        a.href = n.getAttribute('href') || '';
        a.textContent = clean(n.textContent);
        strong.append(a);
        p.append(strong);
        text.push(p);
      } else text.push(n);
    });
  }
  const img = study.querySelector('.case-study__image img');
  const media = img && img.getAttribute('src') ? [makeImg(document, img.getAttribute('src'), img.getAttribute('alt'))] : [];
  if (!text.length && !media.length) return;
  container.replaceWith(WebImporter.Blocks.createBlock(document, { name: `${BLOCK} (case-study)`, cells: [[text.length ? text : '', media.length ? media : '']] }));
}

export default function parse(element, { document }) {
  const done = claimed(document);
  const caseStudy = element.closest('.case-study-container') || element.querySelector('.case-study-container');
  if (caseStudy) {
    if (done.has(caseStudy)) return;
    done.add(caseStudy);
    parseCaseStudy(document, caseStudy);
    return;
  }
  const legacy = element.closest('.two-column-container, .m-two-col-rte__wrap') || element.querySelector('.two-column-container, .m-two-col-rte__wrap');
  if (legacy) {
    if (done.has(legacy)) return;
    done.add(legacy);
    parseTwoColumnText(document, legacy);
    return;
  }
  const container = findContainer(element);
  if (done.has(container)) return;
  done.add(container);

  const columns = [...container.querySelectorAll(COLUMNS)];
  if (!columns.length) return;

  let hasVideo = false;
  const row = columns.map((col) => {
    if (isMediaColumn(col)) {
      if (col.querySelector('iframe, video')) hasVideo = true;
      const m = mediaCell(document, col);
      return m.length ? m : '';
    }
    const t = textCell(document, col);
    return t.length ? t : '';
  });
  if (row.every((c) => c === '')) return;

  const block = WebImporter.Blocks.createBlock(document, {
    name: hasVideo ? `${BLOCK} (grey)` : BLOCK,
    cells: [row],
  });
  container.replaceWith(block);
}
