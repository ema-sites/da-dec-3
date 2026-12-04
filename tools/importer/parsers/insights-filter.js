/* eslint-disable */
/* global WebImporter */

/**
 * Parser: insights-filter
 * Source: `.o-insights .m-insights-filter` (keyword + topic GET filter on the insights listing).
 * Block shape (blocks/insights-filter/README.md): single-cell rows in order label, placeholder,
 * topics, button when all four exist (README positional form), otherwise key/value rows:
 *   Label | "Filter insights:"
 *   Placeholder | keyword input placeholder
 *   Topics | list of topics (first item is the "all" option)
 *   Button | submit label
 *   Action | listing URL (only when the source form declares one; always key/value)
 */

const BLOCK = 'insights-filter';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/[\s ]+/g, ' ').trim();

function findContainers(element) {
  const up = element.closest('.m-insights-filter');
  if (up) return [up];
  const down = [...element.querySelectorAll('.m-insights-filter')];
  return down.length ? down : [element];
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    done.add(container);

    const form = container.querySelector('form') || container;
    const cells = [];

    const labelText = clean((form.querySelector('.m-form__text') || {}).textContent)
      || clean((form.querySelector('label') || {}).textContent);
    if (labelText) cells.push(['Label', labelText]);

    const input = form.querySelector('input[type="search"], input[type="text"], input[name="q"]');
    const placeholder = input ? (input.getAttribute('placeholder') || '') : '';
    if (placeholder) cells.push(['Placeholder', placeholder]);

    const select = form.querySelector('select');
    if (select) {
      const ul = document.createElement('ul');
      [...select.querySelectorAll('option')].forEach((o) => {
        const t = clean(o.textContent);
        if (!t) return;
        const li = document.createElement('li');
        li.textContent = t;
        ul.append(li);
      });
      if (ul.children.length) cells.push(['Topics', ul]);
    }

    const submit = form.querySelector('input[type="submit"], button[type="submit"], button:not([type])');
    const buttonText = submit
      ? clean(submit.tagName === 'INPUT' ? submit.getAttribute('value') : submit.textContent)
      : '';
    if (buttonText) cells.push(['Button', buttonText]);

    const action = form.getAttribute && form.getAttribute('action');
    if (action) {
      const a = document.createElement('a');
      a.href = action;
      a.textContent = action;
      cells.push(['Action', a]);
    }

    if (!cells.length) return;

    // README: single-cell rows are read positionally (label, placeholder, topics, button).
    // Use that compact form when all four are present; otherwise keep explicit key/value rows.
    const keys = cells.map((r) => r[0]);
    const positional = ['Label', 'Placeholder', 'Topics', 'Button'];
    if (positional.every((k, i) => keys[i] === k)) {
      cells.forEach((r, i) => { if (i < positional.length) cells[i] = [r[1]]; });
    }

    const block = WebImporter.Blocks.createBlock(document, { name: BLOCK, cells });
    container.replaceWith(block);
  });
}
