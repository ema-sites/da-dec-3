/* eslint-disable */
/* global WebImporter */

/**
 * Shared-fragment transformer factory.
 *
 * On the listed pages, takes the matching block element from payload.pageBlocks, moves it into a
 * holder div, puts a `fragment` block linking to `path` in its place, runs the block's parser on the
 * element inside the holder, and pushes { element: holder, path } onto params.fragments.
 *
 * Its beforeTransform runs after block discovery (it is a late transformer), so it takes the element
 * from payload.pageBlocks rather than a selector. The import script then skips the element because it
 * is no longer inside the page.
 */
function pageKey(u) {
  try {
    const { pathname } = new URL(u);
    return pathname.replace(/\/$/, '').replace(/\.html?$/, '').toLowerCase() || '/';
  } catch (e) {
    return u;
  }
}

export default function createSharedFragment({ block, pages, path, parser, match, containerSelector }) {
  const pageSet = new Set(pages.map((p) => pageKey(p.startsWith('http') ? p : `https://www.capco.com${p}`)));
  return function sharedFragment(hookName, element, payload) {
    if (hookName !== 'beforeTransform') return;
    const { document, params, pageBlocks } = payload;
    const url = params && params.originalURL;
    if (!url || !pageSet.has(pageKey(url))) return;
    const candidates = (pageBlocks || []).filter((b) => b.name === block && b.element && element.contains(b.element));
    // A page-scoped catalog selector can claim only part of the block (one job column): climb to
    // the block's full container so the whole block becomes the fragment.
    const containerOf = (node) => {
      if (!containerSelector) return node;
      try {
        return node.closest(containerSelector) || node.querySelector(containerSelector);
      } catch (e) {
        return null;
      }
    };
    const target = candidates.find((b) => (match ? match(b.element) : true) && containerOf(b.element));
    if (!target) return;
    const el = containerOf(target.element);
    if (!el || !element.contains(el)) return;
    const holder = document.createElement('div');
    const link = document.createElement('a');
    link.href = path;
    link.textContent = path;
    const fragmentBlock = WebImporter.Blocks.createBlock(document, { name: 'fragment', cells: [[link]] });
    el.replaceWith(fragmentBlock);
    holder.appendChild(el);
    try {
      parser(el, { document, url, params });
    } catch (e) {
      console.error(`Shared fragment ${path}: parser ${block} failed`, e);
    }
    if (!params.fragments.some((f) => f.path === path)) params.fragments.push({ element: holder, path });
  };
}
