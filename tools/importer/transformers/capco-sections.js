/* eslint-disable */
/* global WebImporter */

/**
 * capco.com section transformer.
 *
 * beforeTransform: resolve every template section (first matching selector), order the targets
 * by document position and insert an <hr> before every non-first section while the parser targets
 * still exist. Styled sections get a temporary data-excat-section-id on their <hr>; a styled first
 * section gets a temporary marked <hr> (data-excat-section-first) as well.
 *
 * Sections whose element has no text and no media are skipped (no empty sections).
 *
 * afterTransform: for every marker (reverse order) insert a Section Metadata block (Style) after
 * the surviving section element (or the block that replaced it), remove the marker attribute, and
 * drop the first section's temporary <hr>.
 */

const MARKER = 'data-excat-section-id';
const FIRST = 'data-excat-section-first';

function isEmpty(el) {
  if ((el.textContent || '').replace(/[\s\u00a0\u200b\ufeff]/g, '')) return false;
  return !el.querySelector('img, picture, video, iframe, form, input, select, textarea, [style*="background-image"]');
}

function resolveTargets(document, sections) {
  const seen = [];
  sections.forEach((section) => {
    const selectors = Array.isArray(section.selector) ? section.selector : [section.selector];
    let el = null;
    for (const s of selectors) {
      if (!s) continue;
      try { el = document.querySelector(s); } catch (e) { el = null; }
      if (el) break;
    }
    if (!el || el === document.body) return;
    // an empty source section (no text, no media, e.g. a slide-less legacy hero slider or an empty
    // intro-component) would only produce an empty section, or a lone Section Metadata block
    if (isEmpty(el)) return;
    if (seen.some((t) => t.el === el || t.el.contains(el) || el.contains(t.el))) return;
    seen.push({ section, el });
  });
  // eslint-disable-next-line no-bitwise
  seen.sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1));
  return seen;
}

const MEDIA = 'img, picture, video, iframe, table, form, input, select, textarea';
const isMeta = (t) => /^\s*section metadata\s*$/i.test(((t.rows && t.rows[0]) || t).textContent || '');

/** true when a fragment holds nothing but Section Metadata blocks and empty markup */
function segmentIsEmpty(fragment) {
  fragment.querySelectorAll('table').forEach((t) => { if (t.rows && t.rows[0] && isMeta(t.rows[0])) t.remove(); });
  fragment.querySelectorAll('div.section-metadata').forEach((d) => d.remove());
  if ((fragment.textContent || '').replace(/[\s\u00a0\u200b\ufeff]/g, '')) return false;
  return !fragment.querySelector(MEDIA);
}

/**
 * Drop sections that ended up empty after parsing (only a Section Metadata block, or nothing):
 * e.g. a legacy hero slider whose slides never rendered. The section's <hr> goes with it.
 */
function removeEmptySections(document, root) {
  if (!root || typeof document.createRange !== 'function') return;
  // with no <hr> the whole page is one segment: a page whose only section emptied (e.g. an embed
  // with no URL) would otherwise keep a lone Section Metadata block
  const hrs = [...root.querySelectorAll('hr')];
  let end = null; // boundary that closes the current segment (null = end of root)
  for (let k = hrs.length; k >= 0; k -= 1) {
    const range = document.createRange();
    if (k === 0) range.setStart(root, 0); else range.setStartAfter(hrs[k - 1]);
    if (end) range.setEndBefore(end); else range.setEnd(root, root.childNodes.length);
    if (segmentIsEmpty(range.cloneContents())) {
      range.deleteContents();
      if (k > 0) hrs[k - 1].remove();
      else if (end) { end.remove(); end = null; }
      // `end` stays: the previous segment now runs up to it
    } else if (k > 0) {
      end = hrs[k - 1];
    }
  }
}

export default function transform(hookName, element, payload) {
  const document = (payload && payload.document) || element.ownerDocument;
  const template = payload && payload.template;
  const sections = (template && template.sections) || [];
  if (sections.length < 2) return;

  if (hookName === 'beforeTransform') {
    const targets = resolveTargets(document, sections);
    for (let i = targets.length - 1; i >= 0; i -= 1) {
      const { section, el } = targets[i];
      if (i > 0 || section.style) {
        const hr = document.createElement('hr');
        if (section.style) hr.setAttribute(MARKER, section.id);
        if (i === 0) hr.setAttribute(FIRST, 'true');
        el.before(hr);
      }
    }
  }

  if (hookName === 'afterTransform') {
    const markers = [...document.querySelectorAll(`hr[${MARKER}], hr[${FIRST}]`)].reverse();
    markers.forEach((hr) => {
      const id = hr.getAttribute(MARKER);
      const section = id && sections.find((s) => s.id === id);
      if (section && section.style) {
        let anchor = hr.nextElementSibling;
        if (!anchor || anchor.tagName === 'HR') anchor = hr;
        const meta = WebImporter.Blocks.createBlock(document, {
          name: 'Section Metadata',
          cells: { style: section.style },
        });
        anchor.after(meta);
      }
      hr.removeAttribute(MARKER);
      if (hr.hasAttribute(FIRST)) hr.remove();
    });
    removeEmptySections(document, element || document.body);
  }
}
