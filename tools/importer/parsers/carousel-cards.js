/* eslint-disable */
/* global WebImporter */

/**
 * Parser: carousel-cards
 * Source: `.o-stories-carousel > .o-stories-carousel__carousel` (slick slider of `.m-article-card`s).
 *   Slick clones (`.slick-cloned`) are skipped; duplicate slides (same link + title) are dropped.
 *   The section title (`.o-stories-carousel__title`) sits outside the carousel and stays as
 *   default content.
 * Block shape (blocks/carousel-cards/README.md): one row per card,
 *   cell 1 = image, cell 2 = eyebrow/date paragraph, heading, summary, author line, link.
 * Variant (variants.json / catalog):
 *   section `u-bg-theme--grey`                          -> white-cards
 *   per-section button colour (inline <style> `.aNNN .a-button { background }`):
 *     purple hue (#4e0068, #491d8c)                     -> purple
 *     teal (#005F65)                                    -> cyan
 *     black button on a black section, or logo cards    -> logo
 *   otherwise                                           -> plain
 * Legacy source: `.horizontal-slider > .horizontal-slider__content` (career "Meet our people"
 *   slick slider of `.horizontal-slider__slide`: image, overlay link, "01." number, h3 caption)
 *   -> numbered-caption. The block renders the numbers itself, so the source number is dropped;
 *   the slider title (`.horizontal-slider__title`) stays default content.
 *   `.horizontal-slider--rfp` report sliders with teal `.u-bg-teal` slides (insurance-survey
 *   "Other reports" DOWNLOAD NOW tiles) -> numbered-caption + teal.
 */

const BLOCK = 'carousel-cards';
const ROOT = '.o-stories-carousel__carousel, .horizontal-slider__content';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();

function findContainers(element) {
  const up = element.closest(ROOT);
  if (up) return [up];
  const down = [...element.querySelectorAll(ROOT)];
  if (down.length) return down;
  const slider = element.closest('.m-slider') || element.querySelector('.m-slider');
  return [slider || element];
}

function hexToRgb(v) {
  if (!v) return null;
  const s = v.trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3})$/);
  if (m) return m[1].split('').map((c) => parseInt(c + c, 16));
  m = s.match(/^#([0-9a-f]{6})/);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  return m ? [m[1], m[2], m[3]].map(Number) : null;
}

function buttonColor(document, section) {
  const key = (section.className.match(/\ba\d+\b/) || [])[0];
  if (!key) return null;
  let color = null;
  document.querySelectorAll('style').forEach((st) => {
    if (color) return;
    const t = st.textContent || '';
    const i = t.indexOf(`.${key} .a-button {`);
    if (i < 0) return;
    const m = t.slice(i, i + 300).match(/background(?:-color)?\s*:\s*([^;]+);/);
    if (m) color = m[1].trim();
  });
  return color;
}

function variantOf(document, container, cards) {
  if (container.matches('.horizontal-slider__content')) {
    // insurance-survey "Other reports" (`.horizontal-slider--rfp`, teal `.u-bg-teal` slides): its own look
    const rfpTeal = container.closest('.horizontal-slider--rfp') && container.querySelector('.horizontal-slider__slide.u-bg-teal');
    return rfpTeal ? 'numbered-caption, teal' : 'numbered-caption';
  }
  const section = container.closest('.o-stories-carousel');
  if (!section) return null;
  const cls = section.className || '';
  if (/u-bg-theme--grey/.test(cls)) return 'white-cards';
  const rgb = hexToRgb(buttonColor(document, section));
  const logoCards = cards.length > 0 && cards.every((c) => !c.querySelector('.m-article-card__image-wrap, .m-article-card__desc'));
  if (rgb) {
    const [r, g, b] = rgb;
    if (r > 50 && b > 80 && g < 60 && b > g + 40) return 'purple';
    if (r < 40 && g > 70 && b > 70 && Math.abs(g - b) < 40) return 'cyan';
    if (Math.max(r, g, b) <= 30 && /u-bg-theme--black/.test(cls)) return 'logo';
  }
  if (logoCards && /u-bg-theme--black/.test(cls)) return 'logo';
  return null;
}

function para(document, text) {
  const p = document.createElement('p');
  p.textContent = text;
  return p;
}

function parseCard(document, card) {
  const link = [...card.querySelectorAll('a[href]')].find((x) => x.getAttribute('href')) || (card.closest('a[href]'));
  const href = link ? link.getAttribute('href') : '';

  const imageCell = [];
  const img = card.querySelector('img');
  if (img) {
    const src = img.getAttribute('src') || img.getAttribute('data-src') || '';
    if (src && !src.startsWith('data:')) {
      const i = document.createElement('img');
      i.src = src;
      i.alt = img.getAttribute('alt') || '';
      imageCell.push(i);
    }
  }

  const body = [];
  const tag = clean((card.querySelector('.m-article-card__tag') || {}).textContent);
  const date = clean((card.querySelector('time, .m-article-card__date') || {}).textContent);
  const eyebrow = [tag, date].filter(Boolean).join(' | ');
  if (eyebrow) body.push(para(document, eyebrow));

  const titleEl = card.querySelector('.m-article-card__title, h1, h2, h3, h4');
  const title = titleEl ? clean(titleEl.textContent) : '';
  if (title) {
    const h = document.createElement('h3');
    h.textContent = title;
    body.push(h);
  }

  const desc = card.querySelector('.m-article-card__desc');
  if (desc) {
    const ps = [...desc.querySelectorAll('p')].map((p) => clean(p.textContent.replace(/ /g, ' '))).filter(Boolean);
    const texts = ps.length ? ps : [clean(desc.textContent.replace(/ /g, ' '))].filter(Boolean);
    texts.forEach((t) => body.push(para(document, t)));
  }

  const authorName = clean((card.querySelector('.a-author__name') || {}).textContent);
  if (authorName) {
    const label = clean((card.querySelector('.a-author__label') || {}).textContent);
    body.push(para(document, [label, authorName].filter(Boolean).join(' ')));
  }

  const time = clean((card.querySelector('.m-article-card__time') || {}).textContent);
  if (time) body.push(para(document, time));

  if (href) {
    const btn = card.querySelector('.m-article-card__footer .a-button, .a-button');
    const p = document.createElement('p');
    const a = document.createElement('a');
    a.href = href;
    a.textContent = (btn && clean(btn.textContent)) || title || href;
    p.append(a);
    body.push(p);
  }

  return { key: `${href}|${title}`, row: [imageCell.length ? imageCell : '', body.length ? body : ''], empty: !imageCell.length && !body.length };
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    done.add(container);

    let cards = [...container.querySelectorAll('.m-article-card')];
    if (!cards.length) cards = [...container.querySelectorAll('.m-slider__slide')];
    if (!cards.length) cards = [...container.querySelectorAll('.horizontal-slider__slide')];
    cards = cards.filter((c) => !c.closest('.slick-cloned'));
    if (!cards.length) return;

    const seen = new Set();
    const cells = [];
    cards.forEach((card) => {
      const { key, row, empty } = parseCard(document, card);
      if (empty || seen.has(key)) return;
      seen.add(key);
      cells.push(row);
    });
    if (!cells.length) return;

    const variant = variantOf(document, container, cards);
    const block = WebImporter.Blocks.createBlock(document, {
      name: variant ? `${BLOCK} (${variant})` : BLOCK,
      cells,
    });
    container.replaceWith(block);
  });
}
