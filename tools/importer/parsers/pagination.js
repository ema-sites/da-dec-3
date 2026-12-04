/* eslint-disable */
/* global WebImporter */

/**
 * Parser: pagination
 * Source: `.o-insights__wrap > .a-pagination` (JS-driven <button>s, no hrefs):
 *   `button.a-pagination__left` / `__right` arrows (disabled when at the ends),
 *   `button.a-pagination__btn` page numbers (`.active` = current), `--dots` = ellipsis.
 * Block shape (blocks/pagination/README.md): one row with the items in order ("<", page links,
 *   "...", ">"), one cell per item (pagination.js walks all cells); the current page is bold
 *   and unlinked, a disabled arrow is plain text.
 * Page links are rebuilt as `?currentpage=N` (the listing's own GET parameter, see the
 * insights filter form's hidden `currentpage` input), relative to the current page.
 */

const BLOCK = 'pagination';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();

function findContainers(element) {
  const up = element.closest('.a-pagination');
  if (up) return [up];
  const down = [...element.querySelectorAll('.a-pagination')];
  return down.length ? down : [element];
}

// query-only href: resolves against the listing page it sits on
const pageHref = (n) => `?currentpage=${n}`;

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    done.add(container);

    const pages = [...container.querySelectorAll('.a-pagination__btn')];
    const activeBtn = container.querySelector('.a-pagination__btn.active, .a-pagination__btn[aria-current]');
    const current = activeBtn ? parseInt(clean(activeBtn.textContent), 10) : NaN;
    const numbers = pages.map((b) => parseInt(clean(b.textContent), 10)).filter((n) => !Number.isNaN(n));
    const last = numbers.length ? Math.max(...numbers) : NaN;

    // one cell per item (the block walks every cell in order), so each source button stays a unit
    const items = [];
    const add = (node) => {
      const p = document.createElement('p');
      p.append(node);
      items.push(p);
    };
    const link = (href, text) => {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = text;
      return a;
    };

    const left = container.querySelector('.a-pagination__left');
    if (left) {
      const disabled = left.hasAttribute('disabled') || Number.isNaN(current) || current <= 1;
      add(disabled ? document.createTextNode('<') : link(pageHref(current - 1), '<'));
    }

    pages.forEach((btn) => {
      const text = clean(btn.textContent);
      if (!text) return;
      if (btn.classList.contains('a-pagination__btn--dots') || /^(\.\.\.|…)$/.test(text)) {
        add(document.createTextNode('...'));
        return;
      }
      const n = parseInt(text, 10);
      if (btn === activeBtn) {
        const s = document.createElement('strong');
        s.textContent = text;
        add(s);
      } else if (!Number.isNaN(n)) {
        add(link(pageHref(n), text));
      } else {
        add(document.createTextNode(text));
      }
    });

    const right = container.querySelector('.a-pagination__right');
    if (right) {
      const disabled = right.hasAttribute('disabled') || Number.isNaN(current) || (!Number.isNaN(last) && current >= last);
      add(disabled ? document.createTextNode('>') : link(pageHref(current + 1), '>'));
    }

    if (!items.length) return;
    const block = WebImporter.Blocks.createBlock(document, { name: BLOCK, cells: [items] });
    container.replaceWith(block);
  });
}
