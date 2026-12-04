/* eslint-disable */
/* global WebImporter */

/**
 * Parser: cards-tile
 * Source: `.m-flash .m-flash__card-wrap:has(> div.m-flash__card)` (non-link flip cards). pageInstances
 *   select single cards, so the parser climbs to `.m-flash` and emits it once.
 * Each `div.m-flash__card`: `.m-flash__front` (background image in style, optional icon,
 *   `.m-flash__rte` heading/text, optional `.m-flash__btn`), `.m-flash__back-rte` back-side text.
 * Block shape (blocks/cards-tile/README.md): one row per tile,
 *   cell 1 (optional) = background image, cell 2 = icon, heading, sub-heading, description, link.
 * `.m-flash__title` / `.m-flash__desc` stay as default content before the block.
 */

const BLOCK = 'cards-tile';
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
  const m = style.match(/background-image\s*:\s*url\(\s*(?:&quot;|["'])?([^"')]*?)(?:&quot;|["'])?\s*\)/i);
  const url = m ? m[1].replace(/&quot;/g, '').trim() : '';
  return url && !url.startsWith('data:') ? absolute(url) : '';
}

function makeImg(document, src, alt) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt || '';
  return img;
}

function findContainers(element) {
  const flash = element.closest('.m-flash');
  if (flash) return [flash];
  const wrap = element.closest('.m-flash__card-wrap');
  if (wrap) return [wrap];
  const down = [...element.querySelectorAll('.m-flash')];
  return down.length ? down : [element];
}

function contentNodes(document, root) {
  if (!root) return [];
  const out = [];
  [...root.childNodes].forEach((n) => {
    if (n.nodeType === 3) {
      const t = clean(n.textContent);
      if (t) {
        const p = document.createElement('p');
        p.textContent = t;
        out.push(p);
      }
      return;
    }
    if (n.nodeType !== 1 || /^(BR|STYLE|SCRIPT)$/.test(n.tagName)) return;
    if (!clean(n.textContent) && !n.querySelector('img')) return;
    out.push(n);
  });
  return out;
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    done.add(container);

    const cards = [...container.querySelectorAll('div.m-flash__card')];
    if (!cards.length) return;

    const cells = [];
    cards.forEach((card) => {
      const front = card.querySelector('.m-flash__front') || card;
      const imageCell = [];
      const bg = bgUrl(front) || bgUrl(card);
      if (bg) imageCell.push(makeImg(document, bg, ''));

      const body = [];
      const icon = front.querySelector('.m-flash__icon img');
      if (icon) {
        const src = icon.getAttribute('src') || icon.getAttribute('data-src');
        if (src && !src.startsWith('data:')) {
          const p = document.createElement('p');
          p.append(makeImg(document, absolute(src), icon.getAttribute('alt') || ''));
          body.push(p);
        }
      }
      let headingDone = false;
      contentNodes(document, front.querySelector('.m-flash__rte')).forEach((n) => {
        if (!headingDone && /^H[1-6]$/.test(n.tagName)) {
          headingDone = true;
          const h = document.createElement('h3');
          h.textContent = clean(n.textContent);
          body.push(h);
        } else body.push(n);
      });
      // back side: headings become bold paragraphs so the tile keeps a single heading
      contentNodes(document, card.querySelector('.m-flash__back-rte')).forEach((n) => {
        if (/^H[1-6]$/.test(n.tagName)) {
          const p = document.createElement('p');
          const s = document.createElement('strong');
          s.textContent = clean(n.textContent);
          p.append(s);
          body.push(p);
        } else body.push(n);
      });

      const btn = front.querySelector('.m-flash__btn');
      const btnLink = btn && (btn.closest('a[href]') || btn.querySelector('a[href]'));
      if (btn && btnLink && clean(btn.textContent)) {
        const p = document.createElement('p');
        const a = document.createElement('a');
        a.href = btnLink.getAttribute('href');
        a.textContent = clean(btn.textContent);
        p.append(a);
        body.push(p);
      }

      if (!imageCell.length && !body.length) return;
      cells.push([imageCell.length ? imageCell : '', body.length ? body : '']);
    });
    if (!cells.length) return;

    const block = WebImporter.Blocks.createBlock(document, { name: BLOCK, cells });

    if (container.matches('.m-flash')) {
      const title = container.querySelector('.m-flash__title');
      if (title && clean(title.textContent)) {
        const h = document.createElement('h2');
        h.textContent = clean(title.textContent);
        container.before(h);
      }
      const desc = container.querySelector('.m-flash__desc');
      if (desc && clean(desc.textContent)) {
        const p = document.createElement('p');
        p.append(...desc.childNodes);
        while (p.lastChild && p.lastChild.nodeName === 'BR') p.lastChild.remove();
        container.before(p);
      }
    }
    container.replaceWith(block);
  });
}
