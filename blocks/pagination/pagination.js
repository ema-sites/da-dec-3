/*
 * Pagination block
 * Renders a numbered page navigation from authored links.
 * Authored: one or more rows; each cell holds page links (or a list of links).
 * A link whose text is "<", "‹", "prev" or "previous" becomes the previous control,
 * ">", "›" or "next" becomes the next control, "..." / "…" text becomes an ellipsis.
 * The current page is the link matching the current URL, or bold/plain (unlinked) number.
 */

const PREV = /^(<|‹|«|prev|previous)$/i;
const NEXT = /^(>|›|»|next)$/i;
const ELLIPSIS = /^(\.\.\.|…)$/;

const CHEVRONS = {
  prev: 'M5.16016 1.57031L2.48047 4.25L5.16016 6.92969L4.33984 7.75L0.839844 4.25L4.33984 0.75L5.16016 1.57031Z',
  next: 'M1.66016 0.75L5.16016 4.25L1.66016 7.75L0.839844 6.92969L3.51953 4.25L0.839844 1.57031L1.66016 0.75Z',
};

function setChevron(el, dir) {
  el.innerHTML = `<svg width="6" height="8" viewBox="0 0 6 8" fill="none" aria-hidden="true" focusable="false"><path d="${CHEVRONS[dir]}" fill="currentColor"></path></svg>`;
}

function isCurrent(a) {
  try {
    const url = new URL(a.href, window.location.href);
    return url.pathname === window.location.pathname && url.search === window.location.search;
  } catch (e) {
    return false;
  }
}

function collectItems(block) {
  const items = [];
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_ALL);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'A') {
      items.push({ type: 'link', el: node, text: node.textContent.trim() });
    } else if (node.nodeType === Node.TEXT_NODE && !node.parentElement.closest('a')) {
      const parentStrong = node.parentElement.closest('strong, b');
      node.textContent.split(/[\s|,]+/).map((t) => t.trim()).filter(Boolean).forEach((text) => {
        items.push({ type: 'text', text, strong: !!parentStrong });
      });
    }
    node = walker.nextNode();
  }
  return items;
}

export default function decorate(block) {
  const items = collectItems(block);
  if (!items.length) return;

  const nav = document.createElement('nav');
  nav.className = 'pagination-nav';
  nav.setAttribute('aria-label', 'Pagination');
  const ol = document.createElement('ol');
  ol.className = 'pagination-list';

  items.forEach((item) => {
    const li = document.createElement('li');
    const { text } = item;
    if (ELLIPSIS.test(text)) {
      li.className = 'pagination-ellipsis';
      li.setAttribute('aria-hidden', 'true');
      li.textContent = '...';
    } else if (item.type === 'link') {
      const a = document.createElement('a');
      a.href = item.el.href;
      a.textContent = text;
      if (PREV.test(text)) {
        li.className = 'pagination-prev';
        a.setAttribute('aria-label', 'Previous page');
        setChevron(a, 'prev');
      } else if (NEXT.test(text)) {
        li.className = 'pagination-next';
        a.setAttribute('aria-label', 'Next page');
        setChevron(a, 'next');
      } else {
        li.className = 'pagination-page';
        if (isCurrent(item.el)) {
          li.classList.add('pagination-current');
          a.setAttribute('aria-current', 'page');
        }
      }
      li.append(a);
    } else if (PREV.test(text) || NEXT.test(text)) {
      const dir = PREV.test(text) ? 'prev' : 'next';
      li.className = `pagination-${dir}`;
      li.classList.add('pagination-disabled');
      const span = document.createElement('span');
      span.setAttribute('aria-disabled', 'true');
      span.setAttribute('aria-label', dir === 'prev' ? 'Previous page' : 'Next page');
      setChevron(span, dir);
      li.append(span);
    } else {
      // unlinked page number = current page
      li.className = 'pagination-page pagination-current';
      const span = document.createElement('span');
      span.setAttribute('aria-current', 'page');
      span.textContent = text;
      li.append(span);
    }
    ol.append(li);
  });

  nav.append(ol);
  block.replaceChildren(nav);
}
