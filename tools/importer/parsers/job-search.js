/* eslint-disable */
/* global WebImporter */

/**
 * Parser: job-search
 * Sources (page-templates.json instances[]), legacy Sitecore careers search (/careers/job-search):
 *   - `.careers-search > .careers-search__input`  search bar; direct children (each optional):
 *                                                 `input` (placeholder), `.careers-search__dropdown`
 *                                                 (location `<select>`), icon-only `button`
 *   - `.careers-search__filters`                  filter sidebar: `h2` title (kept as default content),
 *                                                 one `.careers-search__filter` per dropdown (`label` +
 *                                                 `.careers-search__dropdown`), "Clear all" reset button
 *                                                 (dropped: it only resets client state)
 *   - a lone `.careers-search__dropdown` (catalog per-page selector, 2 children: `select` +
 *     custom `.careers-search__dropdown-list`): climbs to its sidebar / search bar when there is one,
 *     else becomes a sidebar block on its own.
 * Block shape (blocks/job-search/README.md): key/value rows
 *   Placeholder | <placeholder> ; <Filter name> | <ul> of options (first = "all") ; Button | Search
 *   The sidebar becomes `job-search (sidebar)`: filter rows only (dropdowns apply on change).
 * Options come from the `<select>` option texts, else from the duplicate custom dropdown
 * `<ul>` (`li` texts). The job results are server data: the list (`.careers-search__list`) goes to
 * cards-job (job-list); the search itself is not functional on EDS.
 */

const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/[\s ﻿]+/g, ' ').trim();

function safeClosest(el, sel) {
  try { return el.closest(sel); } catch (e) { return null; }
}

const BAR = '.careers-search__input';
const SIDEBAR = '.careers-search__filters';
const DROPDOWN = '.careers-search__dropdown';

function findContainers(element) {
  for (const sel of [BAR, SIDEBAR]) {
    const up = safeClosest(element, sel);
    if (up) return [up];
  }
  let found = [];
  try { found = [...element.querySelectorAll(`${BAR}, ${SIDEBAR}`)]; } catch (e) { found = []; }
  found = found.filter((f) => !found.some((o) => o !== f && o.contains(f)));
  return found.length ? found : [element];
}

function optionTexts(dropdown) {
  const select = dropdown.querySelector('select');
  let texts = select ? [...select.querySelectorAll('option')].map((o) => clean(o.textContent)) : [];
  texts = texts.filter(Boolean);
  if (!texts.length) {
    texts = [...dropdown.querySelectorAll('li')].map((li) => clean(li.textContent)).filter(Boolean);
  }
  return texts;
}

function optionList(document, texts) {
  const ul = document.createElement('ul');
  texts.forEach((t) => {
    const li = document.createElement('li');
    li.textContent = t;
    ul.append(li);
  });
  return ul;
}

const sentence = (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();

// filter name: the dropdown's label, else derived from its "All <names>" first option
function filterName(dropdown, texts) {
  const filter = safeClosest(dropdown, '.careers-search__filter');
  const label = filter && filter.querySelector('label');
  const text = clean(label && label.textContent);
  if (text) return sentence(text);
  const m = (texts[0] || '').match(/^all\s+(.+?)s?$/i);
  return m ? sentence(m[1]) : 'Filter';
}

function filterRows(document, root) {
  const dropdowns = root.matches(DROPDOWN) ? [root] : [...root.querySelectorAll(DROPDOWN)];
  const rows = [];
  dropdowns.forEach((dropdown) => {
    const texts = optionTexts(dropdown);
    if (texts.length) rows.push([filterName(dropdown, texts), optionList(document, texts)]);
  });
  return rows;
}

function parseSearchBar(document, bar) {
  const rows = [];
  const input = bar.querySelector('input[type="text"], input[type="search"], input:not([type])');
  if (input) rows.push(['Placeholder', clean(input.getAttribute('placeholder')) || 'Enter keyword or job ID']);
  rows.push(...filterRows(document, bar));
  const btn = bar.querySelector('button');
  if (btn || input) rows.push(['Button', clean(btn && (btn.textContent || btn.getAttribute('aria-label'))) || 'Search']);
  if (!rows.length) {
    bar.remove();
    return;
  }
  bar.replaceWith(WebImporter.Blocks.createBlock(document, { name: 'job-search', cells: rows }));
}

function parseSidebar(document, sidebar) {
  const rows = filterRows(document, sidebar);
  sidebar.querySelectorAll('.careers-search__filter-clear').forEach((b) => b.remove());
  const filters = sidebar.matches(DROPDOWN) ? [sidebar] : [...sidebar.querySelectorAll('.careers-search__filter')];
  if (!rows.length) {
    filters.forEach((f) => f.remove());
    return;
  }
  const block = WebImporter.Blocks.createBlock(document, { name: 'job-search (sidebar)', cells: rows });
  if (filters.length) {
    filters[0].replaceWith(block);
    filters.slice(1).forEach((f) => f.remove());
  } else {
    sidebar.append(block);
  }
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    done.add(container);
    const isBar = container.matches(BAR) || !!container.querySelector('input');
    if (isBar) parseSearchBar(document, container);
    else parseSidebar(document, container);
  });
}
