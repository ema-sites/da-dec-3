/* eslint-disable */
/* global WebImporter */

/**
 * Parser: insights-listing
 * Source: the capco.com insights listing widget `#main > .o-insights` on
 *   /perspectives/capco-perspectives (Vue app over /api/sitecore/Intelligences/IntelligencesListAPI:
 *   .m-insights-filter keyword/topic form, .h-flex-grid card grid, .a-pagination, .o-insights__totals).
 *   Scoped to that page by tools/importer/data/import-options.json (article-contact-form pageBlocks).
 * Block shape (blocks/insights-listing/README.md): key/value rows
 *   Index        | link to the EDS query index the block reads (all cards are rendered client-side)
 *   Label        | "Filter insights:"
 *   Placeholder  | keyword input placeholder
 *   Topics       | list of topic labels, first = the "all topics" option
 *   Button       | filter button label
 * The static first page of cards, the pagination and the totals line are not kept: the block
 * renders them from the index.
 */

const BLOCK = 'insights-listing';
const INDEX = '/perspectives/capco-perspectives/query-index.json';

const clean = (t) => (t || '').replace(/[\s ]+/g, ' ').trim();

export default function parse(element, { document }) {
  const container = element.closest('.o-insights') || element;
  const form = container.querySelector('.m-insights-filter form, form') || container;
  const cells = [];

  const link = document.createElement('a');
  link.href = INDEX;
  link.textContent = INDEX;
  cells.push(['Index', link]);

  const label = clean((form.querySelector('.m-form__text') || {}).textContent);
  if (label) cells.push(['Label', label]);

  const input = form.querySelector('input[name="q"], input[type="search"]');
  const placeholder = input ? clean(input.getAttribute('placeholder')) : '';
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
  const button = submit ? clean(submit.tagName === 'INPUT' ? submit.getAttribute('value') : submit.textContent) : '';
  if (button) cells.push(['Button', button]);

  const block = WebImporter.Blocks.createBlock(document, { name: BLOCK, cells });
  container.replaceWith(block);
}
