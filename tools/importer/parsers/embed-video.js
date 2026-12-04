/* eslint-disable */
/* global WebImporter */
import parseTableAgenda from './table-agenda.js';

/**
 * Parser: embed-video
 * Sources (page-templates.json instances[]):
 *   - `section.two-column-text .rich-text-component:has(> iframe)`  legacy rich-text column holding a
 *     YouTube/Vimeo <iframe> (e.g. two videos side by side): one block per iframe.
 *   - `.rich-text-component` / `#main > .m-rich-text` holding a YouTube/Vimeo iframe anywhere in its
 *     rich text (legacy event recordings, inside <p>/<center>): one block per video iframe in place.
 *   - `.c-wide-video-promo`  legacy wide video promo: `__rte` heading + `<video><source mp4>`.
 *   - `body > div[id^="experience-"]` / `body > .embed-container`  full-page immersive experience
 *     (campaign microsites): a Ceros (view.ceros.com) or Framer site iframe that IS the page. Becomes
 *     `embed-video (experience)`: row 1 the experience URL link; optional rows `Aspect ratio` and
 *     `Mobile aspect ratio` (width / height, from the Ceros wrapper's data-aspectratio /
 *     data-mobile-aspectratio). A wrapper with no usable URL (empty src) is dropped. A broken
 *     embed whose src holds escaped embed markup still yields the Ceros URL found inside it.
 * Block shape (EDS embed convention; blocks/embed-video/embed-video.js reads heading, picture and
 *   link anywhere in the block): one row, one cell: optional heading, optional poster image above
 *   the video URL link (YouTube, Vimeo or MP4).
 * Non-heading copy of a wide promo stays as default content before the block.
 */

const BLOCK = 'embed-video';
const VIDEO_RE = /youtube\.com|youtube-nocookie\.com|youtu\.be|vimeo\.com|\.(mp4|webm)(\?|$)/i;
const DONE = new WeakMap();
const LAST = new WeakMap();
const INLINE_WRAP = /^(P|CENTER|CENTRE|SPAN|FONT|STRONG|EM|B|I|A|H[1-6])$/;

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/[\s ]+/g, ' ').trim();

function absolute(src) {
  if (!src) return '';
  if (src.startsWith('//')) return `https:${src}`;
  return src;
}

function linkPara(document, href) {
  const p = document.createElement('p');
  const a = document.createElement('a');
  a.href = href;
  a.textContent = href;
  p.append(a);
  return p;
}

function heading(document, el) {
  const text = clean(el && el.textContent);
  if (!text) return null;
  const h = document.createElement(/^H[1-6]$/.test(el.tagName) ? el.tagName.toLowerCase() : 'h2');
  h.textContent = text;
  return h;
}

function poster(document, root) {
  const v = root.querySelector('video[poster]');
  const img = root.querySelector('img');
  const src = (v && v.getAttribute('poster')) || (img && (img.getAttribute('src') || img.getAttribute('data-src'))) || '';
  if (!src || src.startsWith('data:')) return null;
  const i = document.createElement('img');
  i.src = absolute(src);
  i.alt = (img && img.getAttribute('alt')) || '';
  return i;
}

function block(document, parts) {
  return WebImporter.Blocks.createBlock(document, { name: BLOCK, cells: [[parts.filter(Boolean)]] });
}

function parseWidePromo(document, promo) {
  const source = promo.querySelector('video source[src], video[src], iframe[src]');
  const src = source ? absolute(source.getAttribute('src')) : '';
  if (!src) return;
  const rte = promo.querySelector('.c-wide-video-promo__rte');
  const h = heading(document, (rte || promo).querySelector('h1, h2, h3, h4'));
  if (rte) {
    [...rte.children].filter((c) => !/^H[1-6]$/.test(c.tagName) && clean(c.textContent)).forEach((c) => promo.before(c));
  }
  promo.replaceWith(block(document, [h, poster(document, promo), linkPara(document, src)]));
}

function parseRichTextIframes(document, rt) {
  [...rt.querySelectorAll('iframe')].forEach((iframe) => {
    const src = absolute(iframe.getAttribute('src') || iframe.getAttribute('data-src'));
    // only video players become blocks; maps, forms and other embeds are left alone
    if (!src || !VIDEO_RE.test(src)) return;
    const b = block(document, [linkPara(document, src)]);
    // an iframe inside inline/paragraph wrappers (<p>, <center>, <span>) goes after the outermost
    // one, so the block never ends up nested in a paragraph; an emptied wrapper is dropped
    let top = iframe;
    while (top.parentElement && top.parentElement !== rt && INLINE_WRAP.test(top.parentElement.tagName)) top = top.parentElement;
    if (top === iframe) { iframe.replaceWith(b); return; }
    (LAST.get(top) || top).after(b);
    LAST.set(top, b);
    iframe.remove();
    if (!clean(top.textContent) && !top.querySelector('img, picture, iframe, video')) top.remove();
  });
}

const EXPERIENCE_RE = /https?:\/\/(?:view\.ceros\.com|[a-z0-9-]+\.framer\.(?:website|app))\/[^\s'"<>]*/i;

function isExperience(el) {
  return /^experience-/.test(el.id || '') || el.classList.contains('embed-container');
}

function parseExperience(document, root) {
  const iframe = root.querySelector('iframe');
  let src = absolute((iframe && (iframe.getAttribute('src') || iframe.getAttribute('data-src'))) || '').trim();
  if (!src || !/^https?:\/\//i.test(src) || /%3Ciframe|%3Cdiv/i.test(src) || src.startsWith('https://www.capco.com/')) {
    // broken embed (escaped markup in src/attributes): take the first experience URL in the markup
    const m = (root.outerHTML || '').replace(/&amp;/g, '&').match(EXPERIENCE_RE);
    src = m ? m[0].trim() : '';
  }
  // the broken embed's escaped markup leaks a stray `' style='border:0'>` text node after it
  const next = root.nextSibling;
  if (next && next.nodeType === 3 && /^\s*'[^<>]*>\s*$/.test(next.textContent)) next.remove();
  if (!src) { root.remove(); return; }
  const cells = [[linkPara(document, src)]];
  const attr = (name) => (root.getAttribute(name) || (iframe && iframe.getAttribute(name)) || '').trim();
  const ratio = attr('data-aspectratio');
  const mobile = attr('data-mobile-aspectratio');
  if (/^[0-9.]+$/.test(ratio)) cells.push(['Aspect ratio', ratio]);
  if (/^[0-9.]+$/.test(mobile)) cells.push(['Mobile aspect ratio', mobile]);
  root.replaceWith(WebImporter.Blocks.createBlock(document, { name: `${BLOCK} (experience)`, cells }));
}

export default function parse(element, { document }) {
  const done = claimed(document);
  if (isExperience(element)) {
    if (done.has(element)) return;
    done.add(element);
    parseExperience(document, element);
    return;
  }
  const promo = element.closest('.c-wide-video-promo') || element.querySelector('.c-wide-video-promo');
  if (promo) {
    if (done.has(promo)) return;
    done.add(promo);
    parseWidePromo(document, promo);
    return;
  }
  const rt = element.closest('.rich-text-component') || element;
  if (done.has(rt)) return;
  done.add(rt);
  // a legacy table inside the same rich text would otherwise be skipped by block discovery (its
  // container is already claimed by this block) and html2md would turn it into a bogus block:
  // convert source tables to table-agenda first, before any block table exists in the container
  if (rt.querySelector('table')) parseTableAgenda(rt, { document });
  parseRichTextIframes(document, rt);
}
