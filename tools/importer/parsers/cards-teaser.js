/* eslint-disable */
/* global WebImporter */

/**
 * Parser: cards-teaser  (option: text-over-image)
 * Sources:
 *   - `.m-flash .m-flash__card-wrap:has(> a.m-flash__card)` link flip cards: background image in
 *     the card style, optional icon, `.m-flash__rte` (heading + text), `button.m-flash__btn` CTA
 *     label, `.m-flash__back-rte` back-side text. The whole card is an <a> (with an invalid nested
 *     <button>), so cards are iterated on the stable `.m-flash__front` wrapper and paired with
 *     their link / background by document order.
 *   - `.banner-refreshed` (pageInstance on /solutions/capco-digital): background image + content.
 *   - (option `staggered`) legacy `body > .vertical-articles` tiles (`li.article`): image from `.article-background-image img`
 *     or the `.article-content` background-image style, `h2`, text, optional `a.article-button` CTA.
 *     `.vertical-articles-title` text stays as default content before the block.
 *   - (option `promo`) legacy `body > .promo-container` single promo banner: `.promo` background-image
 *     (or `data-desktop`), `.promo__title`, `.promo__text` paragraphs and `a.btn-big` CTA -> one teaser.
 * Block shape (blocks/cards-teaser/README.md): one row per teaser,
 *   cell 1 (optional) = image, cell 2 = heading, text, CTA link (last link).
 * `.m-flash__title` / `.m-flash__desc` stay as default content before the block.
 */

const BLOCK = 'cards-teaser';
const VARIANT = 'text-over-image';
const ORIGIN = 'https://www.capco.com';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();

function absolute(src) {
  if (!src) return '';
  if (src.startsWith('//')) return `https:${src}`;
  if (src.startsWith('/')) return `${ORIGIN}${src}`;
  return src;
}

function bgUrl(el) {
  if (!el) return '';
  const style = el.getAttribute('style') || '';
  const m = style.match(/background-image\s*:\s*url\(\s*(?:&quot;|["'])?([^"')&]*(?:&(?!quot;)[^"')&]*)*)(?:&quot;|["'])?\s*\)/i);
  const url = m ? m[1].trim() : '';
  return url && !url.startsWith('data:') ? absolute(url) : '';
}

function makeImg(document, src, alt) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt || '';
  return img;
}

function findContainers(element) {
  const promo = element.closest('.promo-container');
  if (promo) return [promo];
  const flash = element.closest('.m-flash');
  if (flash) return [flash];
  const vertical = element.closest('.vertical-articles');
  if (vertical) return [vertical];
  const banner = element.closest('.banner-refreshed');
  if (banner) return [banner];
  const down = [...element.querySelectorAll('.m-flash, .banner-refreshed, .vertical-articles, .promo-container')];
  return down.length ? down : [element];
}

function rteNodes(rte) {
  if (!rte) return [];
  return [...rte.childNodes].filter((n) => {
    if (n.nodeType === 3) return n.textContent.trim().length > 0;
    if (n.nodeType !== 1) return false;
    if (n.tagName === 'BR' || n.tagName === 'STYLE' || n.tagName === 'SCRIPT') return false;
    return clean(n.textContent).length > 0 || !!n.querySelector('img');
  });
}

function flashRows(document, container) {
  const cards = [...container.querySelectorAll('a.m-flash__card')];
  const fronts = [...container.querySelectorAll('.m-flash__front')];
  const units = fronts.length ? fronts : cards;
  const rows = [];
  units.forEach((front, idx) => {
    const card = front.closest('.m-flash__card') || cards[idx] || null;
    const linkEl = (front.closest('a[href]')) || (cards[idx] && cards[idx].getAttribute('href') ? cards[idx] : null);
    const href = linkEl ? linkEl.getAttribute('href') : '';

    const imageCell = [];
    const bg = bgUrl(card);
    if (bg) imageCell.push(makeImg(document, bg, ''));

    const body = [];
    const icon = front.querySelector('.m-flash__icon img');
    if (icon) {
      const src = icon.getAttribute('src') || icon.getAttribute('data-src');
      if (src && !src.startsWith('data:')) body.push(makeImg(document, absolute(src), icon.getAttribute('alt') || ''));
    }
    const rte = front.querySelector('.m-flash__rte');
    const nodes = rteNodes(rte);
    // normalise the card heading to h3
    let headingText = '';
    nodes.forEach((n) => {
      if (n.nodeType === 1 && /^H[1-6]$/.test(n.tagName) && !headingText) {
        headingText = clean(n.textContent);
        const h = document.createElement('h3');
        h.textContent = headingText;
        body.push(h);
      } else if (n.nodeType === 3) {
        const p = document.createElement('p');
        p.textContent = clean(n.textContent);
        body.push(p);
      } else {
        body.push(n);
      }
    });

    const back = (card && card.querySelector('.m-flash__back-rte')) || null;
    rteNodes(back).forEach((n) => {
      if (n.nodeType === 3) {
        const p = document.createElement('p');
        p.textContent = clean(n.textContent);
        body.push(p);
      } else body.push(n);
    });

    const btn = front.querySelector('.m-flash__btn');
    const btnText = btn ? clean(btn.textContent) : '';
    if (href) {
      if (btnText) {
        const p = document.createElement('p');
        const a = document.createElement('a');
        a.href = href;
        a.textContent = btnText;
        p.append(a);
        body.push(p);
      } else {
        const h = body.find((n) => n.tagName === 'H3');
        if (h) {
          const a = document.createElement('a');
          a.href = href;
          a.textContent = h.textContent;
          h.textContent = '';
          h.append(a);
        } else {
          const p = document.createElement('p');
          const a = document.createElement('a');
          a.href = href;
          a.textContent = headingText || href;
          p.append(a);
          body.push(p);
        }
      }
    }

    if (!imageCell.length && !body.length) return;
    rows.push([imageCell.length ? imageCell : '', body.length ? body : '']);
  });
  return rows;
}

function bannerRows(document, banner) {
  const imageCell = [];
  const bg = bgUrl(banner);
  if (bg) imageCell.push(makeImg(document, bg, ''));
  const body = [];
  [...banner.querySelectorAll(':scope > h1, :scope > h2, :scope > h3')].forEach((h) => {
    if (clean(h.textContent)) {
      const nh = document.createElement(h.tagName.toLowerCase());
      nh.textContent = clean(h.textContent);
      body.push(nh);
    }
  });
  const content = banner.querySelector('.banner-content') || banner;
  const nodes = [...content.children].filter((c) => !/^H[1-6]$/.test(c.tagName) || content !== banner)
    .filter((c) => clean(c.textContent) || c.querySelector('img'));
  nodes.forEach((n, i) => {
    // first short paragraph acts as the banner title when no heading exists
    if (i === 0 && !body.length && n.tagName === 'P' && clean(n.textContent).length < 90 && !n.querySelector('a')) {
      const h = document.createElement('h2');
      h.textContent = clean(n.textContent);
      body.push(h);
    } else body.push(n);
  });
  banner.querySelectorAll('a[href]').forEach((a) => {
    if (!content.contains(a) && clean(a.textContent)) {
      const p = document.createElement('p');
      p.append(a);
      body.push(p);
    }
  });
  if (!imageCell.length && !body.length) return [];
  return [[imageCell.length ? imageCell : '', body.length ? body : '']];
}

function verticalRows(document, container) {
  const rows = [];
  const seen = new Set();
  container.querySelectorAll('li.article').forEach((li) => {
    // the rendered page can repeat a tile (responsive/clone copies): keep the first of identical tiles
    const key = clean(li.textContent);
    if (key && seen.has(key)) return;
    seen.add(key);
    const content = li.querySelector('.article-content') || li;
    const imageCell = [];
    const img = li.querySelector('.article-background-image img, img');
    const src = img ? (img.getAttribute('src') || img.getAttribute('data-src') || '') : '';
    if (src && !src.startsWith('data:')) imageCell.push(makeImg(document, absolute(src), img.getAttribute('alt') || ''));
    else {
      const bg = bgUrl(content);
      if (bg) imageCell.push(makeImg(document, bg, ''));
    }
    const body = [];
    [...content.children].forEach((n) => {
      if (n.matches('.article-background-image') || n.tagName === 'STYLE' || n.tagName === 'SCRIPT') return;
      const text = clean(n.textContent);
      if (!text && !n.querySelector('img')) return;
      if (/^H[1-6]$/.test(n.tagName)) {
        const h = document.createElement('h3');
        h.textContent = text;
        body.push(h);
      } else if (n.tagName === 'A') {
        const p = document.createElement('p');
        const a = document.createElement('a');
        a.href = n.getAttribute('href') || '';
        a.textContent = text;
        p.append(a);
        body.push(p);
      } else body.push(n);
    });
    if (!imageCell.length && !body.length) return;
    rows.push([imageCell.length ? imageCell : '', body.length ? body : '']);
  });
  return rows;
}

function promoRows(document, container) {
  const promo = container.querySelector('.promo') || container;
  const src = bgUrl(promo) || absolute(container.getAttribute('data-desktop') || container.getAttribute('data-mobile') || '');
  const imageCell = src ? [makeImg(document, src, '')] : [];
  const body = [];
  const title = clean((container.querySelector('.promo__title, h1, h2, h3') || {}).textContent);
  if (title) { const h = document.createElement('h3'); h.textContent = title; body.push(h); }
  const text = container.querySelector('.promo__text') || promo;
  text.querySelectorAll('p').forEach((p) => {
    const t = clean(p.textContent);
    if (!t || p.closest('.promo__title')) return;
    const np = document.createElement('p'); np.textContent = t; body.push(np);
  });
  [...text.querySelectorAll('a[href]')].filter((a) => clean(a.textContent) && !a.closest('p')).forEach((a) => {
    const p = document.createElement('p'); const link = document.createElement('a');
    link.href = absolute(a.getAttribute('href')); link.textContent = clean(a.textContent);
    p.append(link); body.push(p);
  });
  if (!imageCell.length && !body.length) return [];
  return [[imageCell.length ? imageCell : '', body.length ? body : '']];
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    done.add(container);

    if (container.matches('.promo-container')) {
      const rows = promoRows(document, container);
      if (rows.length) container.replaceWith(WebImporter.Blocks.createBlock(document, { name: `${BLOCK} (promo)`, cells: rows }));
      return;
    }
    const isBanner = container.matches('.banner-refreshed');
    const isVertical = container.matches('.vertical-articles');
    let cells;
    if (isBanner) cells = bannerRows(document, container);
    else if (isVertical) cells = verticalRows(document, container);
    else cells = flashRows(document, container);
    if (!cells.length) return;

    const block = WebImporter.Blocks.createBlock(document, { name: `${BLOCK} (${isVertical ? 'staggered' : VARIANT})`, cells });

    if (isVertical) {
      const titleWrap = container.querySelector('.vertical-articles-title');
      // the heading only: the wrapper also holds an invisible opacity:0 text-measure copy
      const title = titleWrap && (titleWrap.querySelector('h1, h2, h3') || titleWrap);
      if (title && clean(title.textContent)) {
        const h = document.createElement('h2');
        h.textContent = clean(title.textContent);
        container.before(h);
      }
    } else if (!isBanner) {
      const intro = [];
      const title = container.querySelector('.m-flash__title');
      if (title && clean(title.textContent)) {
        const h = document.createElement('h2');
        h.textContent = clean(title.textContent);
        intro.push(h);
      }
      const desc = container.querySelector('.m-flash__desc');
      if (desc && clean(desc.textContent)) {
        const p = document.createElement('p');
        p.append(...desc.childNodes);
        while (p.lastChild && p.lastChild.nodeName === 'BR') p.lastChild.remove();
        intro.push(p);
      }
      intro.forEach((n) => container.before(n));
    }
    container.replaceWith(block);
  });
}
