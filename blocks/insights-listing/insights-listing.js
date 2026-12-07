import { createOptimizedPicture, toClassName } from '../../scripts/aem.js';

/*
 * Insights listing: keyword + topic filter, a 13/12-per-page card grid and pagination, rendered
 * client-side from an EDS query index (see README.md). URL parameters match capco.com:
 * ?currentpage=N&topic=<topic value>&q=<keyword>.
 */

const DEFAULT_INDEX = '/perspectives/capco-perspectives/query-index.json';
const FIRST_PAGE_SIZE = 13; // page 1: one featured card + 12
const PAGE_SIZE = 12;
const WINDOW = 2; // page numbers shown either side of the current page
const FETCH_LIMIT = 1000;

const DEFAULT_TOPICS = [
  ['ai and rpa', 'AI & RPA'],
  ['blockchain and cryptocurrency', 'Blockchain & cryptocurrency'],
  ['brexit', 'Brexit'],
  ['capital markets', 'Capital Markets'],
  ['cyber security', 'Cyber security'],
  ['data', 'Data'],
  ['digital banking open banking and api', 'Digital banking, open banking/API'],
  ['energy', 'Energy'],
  ['esg', 'ESG'],
  ['financial inclusion', 'Financial inclusion'],
  ['insurance', 'Insurance'],
  ['microservices', 'Microservices'],
  ['payments and cards', 'Payments and cards'],
  ['regulation', 'Regulation'],
  ['ways of working', 'Ways of working'],
  ['wealth and asset management', 'Wealth & asset management'],
];

const CHEVRONS = {
  prev: 'M5.16016 1.57031L2.48047 4.25L5.16016 6.92969L4.33984 7.75L0.839844 4.25L4.33984 0.75L5.16016 1.57031Z',
  next: 'M1.66016 0.75L5.16016 4.25L1.66016 7.75L0.839844 6.92969L3.51953 4.25L0.839844 1.57031L1.66016 0.75Z',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const text = (v) => (v === undefined || v === null ? '' : String(v).replace(/\s+/g, ' ').trim());

/**
 * Topic label → source filter value
 * ("Digital banking, open banking/API" → "digital banking open banking and api").
 */
export function topicValue(label) {
  return text(label).toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\//g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined && content !== null) node.textContent = content;
  return node;
}

/* ---------- authored config ---------- */

function readConfig(block) {
  const config = {};
  [...block.children].forEach((row) => {
    const [keyCell, valueCell] = row.children;
    if (!keyCell) return;
    if (!valueCell) {
      // a bare link anywhere is the index URL
      const a = keyCell.querySelector('a[href]');
      if (a && !config.index) config.index = a.getAttribute('href');
      return;
    }
    const key = toClassName(text(keyCell.textContent));
    if (!key) return;
    if (key === 'index') {
      const a = valueCell.querySelector('a[href]');
      config.index = a ? a.getAttribute('href') : text(valueCell.textContent);
    } else if (key === 'topics') {
      const items = valueCell.querySelectorAll('li');
      config.topics = items.length
        ? [...items].map((li) => text(li.textContent)).filter(Boolean)
        : text(valueCell.textContent).split(/\n|;/).map(text).filter(Boolean);
    } else {
      config[key] = text(valueCell.textContent);
    }
  });
  return config;
}

/** [{ value, label }], first entry = "all topics" (value ''). */
function topicOptions(config) {
  const known = new Map(DEFAULT_TOPICS.map(([value, label]) => [label.toLowerCase(), value]));
  const authored = config.topics && config.topics.length ? config.topics : null;
  if (!authored) {
    return [{ value: '', label: 'All topics' }, ...DEFAULT_TOPICS.map(([value, label]) => ({ value, label }))];
  }
  const [all, ...rest] = authored;
  return [{ value: '', label: all }, ...rest.map((label) => ({
    value: known.get(label.toLowerCase()) || topicValue(label),
    label,
  }))];
}

function indexUrl(config) {
  const override = new URLSearchParams(window.location.search).get('index');
  const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  return (local && override) || config.index || DEFAULT_INDEX;
}

/* ---------- data ---------- */

async function fetchIndex(url) {
  const rows = [];
  let offset = 0;
  let total = Infinity;
  while (offset < total) {
    const u = new URL(url, window.location.href);
    u.searchParams.set('offset', offset);
    u.searchParams.set('limit', FETCH_LIMIT);
    // eslint-disable-next-line no-await-in-loop
    const resp = await fetch(u);
    if (!resp.ok) throw new Error(`${resp.status} ${u}`);
    // eslint-disable-next-line no-await-in-loop
    const json = await resp.json();
    const data = Array.isArray(json.data) ? json.data : [];
    rows.push(...data);
    total = Number(json.total);
    if (!Number.isFinite(total)) total = rows.length;
    if (!data.length) break;
    offset += data.length;
  }
  return rows;
}

function formatDate(iso) {
  const m = text(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${m[3]} ${MONTHS[Number(m[2]) - 1] || ''} ${m[1]}`;
}

const listSplit = (v) => text(v).split(',').map(text).filter(Boolean);

function normalize(row, labelByValue) {
  const topicValues = listSplit(row.topicValues).map((v) => v.toLowerCase());
  const order = Number.parseFloat(row.listingOrder);
  const item = {
    path: text(row.path),
    title: text(row.listingTitle) || text(row.title),
    // a listed card with an empty description stays empty, as on the source
    description: text(row.listingTitle) ? text(row.listingDescription) : text(row.description),
    image: text(row.listingImage) || text(row.image),
    tag: text(row.tag),
    topicValues,
    topicLabels: topicValues.map((v) => labelByValue.get(v) || v),
    date: text(row.date),
    displayDate: text(row.displayDate) || formatDate(row.date),
    author: text(row.author),
    readTime: text(row.readTime),
    order: Number.isFinite(order) ? order : null,
  };
  item.haystack = [item.title, text(row.title), item.description, text(row.description),
    item.tag, text(row.topics), ...item.topicLabels, item.author].join(' \n ').toLowerCase();
  return item;
}

/** Listing Order ascending, then Publication Date (newest first), then title. */
function compare(a, b) {
  const ao = a.order === null ? Infinity : a.order;
  const bo = b.order === null ? Infinity : b.order;
  if (ao !== bo) return ao - bo;
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return a.title.localeCompare(b.title);
}

function filterItems(items, { q, topic }) {
  const terms = text(q).toLowerCase().split(' ').filter(Boolean);
  const t = topic ? topicValue(topic) : '';
  return items.filter((item) => (!t || item.topicValues.some((v) => topicValue(v) === t))
    && terms.every((term) => item.haystack.includes(term)));
}

/* ---------- URL state ---------- */

function readState() {
  const params = new URLSearchParams(window.location.search);
  const page = Number.parseInt(params.get('currentpage'), 10);
  return {
    q: text(params.get('q')),
    topic: text(params.get('topic')),
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

function stateHref({ q, topic, page }) {
  const params = new URLSearchParams(window.location.search);
  ['q', 'currentpage', 'topic'].forEach((k) => params.delete(k));
  const out = new URLSearchParams();
  if (q) out.set('q', q);
  out.set('currentpage', String(page));
  out.set('topic', topic || '');
  params.forEach((value, key) => out.append(key, value)); // keep unrelated params (e.g. ?index=)
  return `${window.location.pathname}?${out.toString()}`;
}

const pageCount = (total) => (total <= FIRST_PAGE_SIZE
  ? 1 : 1 + Math.ceil((total - FIRST_PAGE_SIZE) / PAGE_SIZE));

function pageSlice(items, page) {
  if (page === 1) return items.slice(0, FIRST_PAGE_SIZE);
  const start = FIRST_PAGE_SIZE + (page - 2) * PAGE_SIZE;
  return items.slice(start, start + PAGE_SIZE);
}

/* ---------- rendering ---------- */

function cardImage(src, alt, width, height) {
  if (!src) return null;
  let url;
  try { url = new URL(src, window.location.href); } catch (e) { return null; }
  if (url.origin === window.location.origin) {
    const breakpoints = width > 400
      ? [{ media: '(min-width: 600px)', width: '1200' }, { width: '750' }]
      : [{ width: '750' }];
    const picture = createOptimizedPicture(url.pathname + url.search, alt, false, breakpoints);
    const img = picture.querySelector('img');
    img.width = width;
    img.height = height;
    return picture;
  }
  const img = document.createElement('img');
  img.src = url.href;
  img.alt = alt;
  img.loading = 'lazy';
  img.width = width;
  img.height = height;
  return img;
}

function author(item) {
  if (!item.author) return null;
  const wrap = el('div', 'insights-listing-author');
  wrap.append(el('span', 'insights-listing-author-label', 'Author:'), el('span', 'insights-listing-author-name', item.author));
  return wrap;
}

function meta(item) {
  const wrap = el('div', 'insights-listing-meta');
  wrap.append(el('span', 'insights-listing-tag', item.tag));
  if (item.displayDate) {
    const time = el('time', 'insights-listing-date', item.displayDate);
    if (item.date) time.dateTime = item.date;
    wrap.append(time);
  }
  return wrap;
}

function featuredCard(item) {
  const card = el('article', 'insights-listing-card insights-listing-card-featured');
  const media = el('div', 'insights-listing-media');
  const img = cardImage(item.image, item.title, 585, 388);
  if (img) media.append(img);
  const body = el('div', 'insights-listing-body');
  const title = el('h2', 'insights-listing-title');
  if (item.path) {
    const a = el('a', 'insights-listing-title-link', item.title);
    a.href = item.path;
    title.append(a);
  } else title.textContent = item.title;
  body.append(meta(item), title);
  if (item.description) body.append(el('div', 'insights-listing-description', item.description));
  const by = author(item);
  if (by) body.append(by);
  const footer = el('div', 'insights-listing-footer');
  if (item.path) {
    const more = el('a', 'insights-listing-button', 'Read more');
    more.href = item.path;
    more.setAttribute('aria-label', `Read more: ${item.title}`);
    footer.append(more);
  }
  if (item.readTime) footer.append(el('span', 'insights-listing-time', item.readTime));
  body.append(footer);
  card.append(media, body);
  return card;
}

function gridCard(item) {
  const card = el('article', 'insights-listing-card');
  const link = el(item.path ? 'a' : 'div', 'insights-listing-link');
  if (item.path) link.href = item.path;
  const media = el('div', 'insights-listing-media');
  const img = cardImage(item.image, item.title, 345, 240);
  if (img) media.append(img);
  const body = el('div', 'insights-listing-body');
  // an empty description still keeps its 15px bottom margin, as on the source
  body.append(meta(item), el('h2', 'insights-listing-title', item.title), el('div', 'insights-listing-description', item.description));
  const by = author(item);
  if (by) body.append(by);
  const footer = el('div', 'insights-listing-footer');
  if (item.path) footer.append(el('span', 'insights-listing-button', 'Read more'));
  if (item.readTime) footer.append(el('span', 'insights-listing-time', item.readTime));
  body.append(footer);
  link.append(media, body);
  card.append(link);
  return card;
}

function chevron(dir) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '6');
  svg.setAttribute('height', '8');
  svg.setAttribute('viewBox', '0 0 6 8');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', CHEVRONS[dir]);
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  return svg;
}

/** Page numbers as on capco.com: 1, current ± 2, last; "..." for every gap. */
export function pageItems(current, last) {
  const items = [1];
  const start = Math.max(2, current - WINDOW);
  const end = Math.min(last - 1, current + WINDOW);
  if (start > 2) items.push('...');
  for (let n = start; n <= end; n += 1) items.push(n);
  if (end < last - 1) items.push('...');
  if (last > 1) items.push(last);
  return items;
}

function pagination(state, last, go) {
  const nav = el('nav', 'insights-listing-pagination');
  nav.setAttribute('aria-label', 'Pagination');
  const ol = el('ol', 'insights-listing-pages');
  const link = (page, className, label) => {
    const li = el('li', className);
    const a = el('a');
    a.href = stateHref({ ...state, page });
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      go({ ...state, page });
    });
    if (label) a.setAttribute('aria-label', label);
    li.append(a);
    ol.append(li);
    return a;
  };
  const arrow = (dir, page, enabled) => {
    const className = `insights-listing-${dir}`;
    const label = dir === 'prev' ? 'Previous page' : 'Next page';
    if (enabled) {
      link(page, className, label).append(chevron(dir));
      return;
    }
    const li = el('li', `${className} insights-listing-disabled`);
    const span = el('span');
    span.setAttribute('aria-disabled', 'true');
    span.setAttribute('aria-label', label);
    span.append(chevron(dir));
    li.append(span);
    ol.append(li);
  };

  arrow('prev', state.page - 1, state.page > 1);
  pageItems(state.page, last).forEach((n) => {
    if (n === '...') {
      const li = el('li', 'insights-listing-page insights-listing-ellipsis', '...');
      li.setAttribute('aria-hidden', 'true');
      ol.append(li);
    } else if (n === state.page) {
      const li = el('li', 'insights-listing-page insights-listing-current');
      const span = el('span', null, String(n));
      span.setAttribute('aria-current', 'page');
      li.append(span);
      ol.append(li);
    } else {
      link(n, 'insights-listing-page', `Page ${n}`).textContent = String(n);
    }
  });
  arrow('next', state.page + 1, state.page < last);
  nav.append(ol);
  return nav;
}

function renderResults(results, items, state, config, go) {
  const matches = filterItems(items, state);
  if (!matches.length) {
    results.replaceChildren(el('p', 'insights-listing-empty', config['no-results'] || 'No posts available.'));
    return state;
  }
  const last = pageCount(matches.length);
  const current = { ...state, page: Math.min(Math.max(1, state.page), last) };
  const pageRows = pageSlice(matches, current.page);

  const grid = el('ul', 'insights-listing-grid');
  pageRows.forEach((item, i) => {
    const featured = current.page === 1 && i === 0;
    const li = el('li', `insights-listing-item${featured ? ' insights-listing-item-featured' : ''}`);
    li.append(featured ? featuredCard(item) : gridCard(item));
    grid.append(li);
  });

  const footer = el('div', 'insights-listing-nav');
  if (last > 1) footer.append(pagination(current, last, go));
  footer.append(el('p', 'insights-listing-totals', `Showing ${pageRows.length} out of ${matches.length}`));
  results.replaceChildren(grid, footer);
  return current;
}

function buildForm(config, options) {
  const form = el('form', 'insights-listing-form');
  form.setAttribute('role', 'search');
  form.noValidate = true;
  const uid = Math.random().toString(36).slice(2, 8);

  const label = el('p', 'insights-listing-label', config.label || 'Filter insights:');
  label.id = `insights-listing-label-${uid}`;

  const srLabel = (forId, content) => {
    const l = el('label', 'insights-listing-sr-only', content);
    l.htmlFor = forId;
    return l;
  };

  const keyword = el('input', 'insights-listing-keyword');
  keyword.type = 'search';
  keyword.name = 'q';
  keyword.id = `insights-listing-q-${uid}`;
  keyword.autocomplete = 'off';
  keyword.placeholder = config.placeholder || 'Enter keyword or topic';
  keyword.setAttribute('aria-describedby', label.id);

  const select = el('select', 'insights-listing-topic');
  select.name = 'topic';
  select.id = `insights-listing-topic-${uid}`;
  options.forEach(({ value, label: optLabel }) => {
    const opt = el('option', null, optLabel);
    opt.value = value;
    select.append(opt);
  });
  const selectWrap = el('div', 'insights-listing-select');
  selectWrap.append(select);

  const button = el('button', 'insights-listing-button-filter', config.button || 'Filter');
  button.type = 'submit';

  form.append(
    label,
    srLabel(keyword.id, 'Enter your search term'),
    keyword,
    srLabel(select.id, 'Enter a topic to filter'),
    selectWrap,
    button,
  );
  return { form, keyword, select };
}

/**
 * @param {Element} block
 */
export default async function decorate(block) {
  const config = readConfig(block);
  const options = topicOptions(config);
  const labelByValue = new Map(options.filter((o) => o.value).map((o) => [o.value, o.label]));
  const showUnlisted = /^(show|yes|true|on)$/i.test(config.unlisted || '');

  const filter = el('div', 'insights-listing-filter');
  const { form, keyword, select } = buildForm(config, options);
  filter.append(form);
  const results = el('div', 'insights-listing-results');
  results.setAttribute('aria-live', 'polite');
  block.replaceChildren(filter, results);

  let items = [];
  const syncForm = (state) => {
    keyword.value = state.q;
    const t = topicValue(state.topic);
    const match = options.find((o) => o.value && topicValue(o.value) === t);
    select.value = match ? match.value : '';
  };
  const render = (state) => {
    syncForm(state);
    return renderResults(results, items, state, config, (next) => {
      window.history.pushState(null, '', stateHref(next));
      render(next);
      const { top } = block.getBoundingClientRect();
      if (top < 0) block.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const next = { q: text(keyword.value), topic: select.value, page: 1 };
    window.history.pushState(null, '', stateHref(next));
    render(next);
  });
  window.addEventListener('popstate', () => render(readState()));

  syncForm(readState());
  try {
    const rows = await fetchIndex(indexUrl(config));
    items = rows
      .map((row) => normalize(row, labelByValue))
      .filter((item) => item.path && item.title && (showUnlisted || item.order !== null))
      .sort(compare);
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('insights-listing: could not load the index', e);
    items = [];
  }
  render(readState());
}
