/*
 * Search Results block
 * Banner (optional background image, heading, intro text) with a search field,
 * plus a results list filtered from the site query index.
 * Authored rows (all optional, any order):
 *   - a cell with a picture -> banner background
 *   - a cell with heading / text -> banner copy
 *   - a cell with a link to a *.json index -> results source (default /query-index.json)
 */
import { createOptimizedPicture } from '../../scripts/aem.js';

function optimizePictures(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, true, [{ width: '2000' }]));
  });
}

async function fetchIndex(source) {
  try {
    const resp = await fetch(source);
    if (!resp.ok) return [];
    const json = await resp.json();
    return Array.isArray(json?.data) ? json.data : [];
  } catch (e) {
    return [];
  }
}

function filterData(terms, data) {
  const scored = [];
  data.forEach((item) => {
    const title = `${item.title || ''}`.toLowerCase();
    const meta = `${item.description || ''} ${`${item.path || ''}`.split('/').pop()}`.toLowerCase();
    let score = -1;
    if (terms.every((t) => title.includes(t))) score = 0;
    else if (terms.every((t) => title.includes(t) || meta.includes(t))) score = 1;
    if (score >= 0) scored.push({ score, item });
  });
  return scored.sort((a, b) => a.score - b.score).map((s) => s.item);
}

function renderResult(item) {
  const li = document.createElement('li');
  li.className = 'search-results-item';
  if (item.image) {
    const imgWrap = document.createElement('div');
    imgWrap.className = 'search-results-item-image';
    const img = document.createElement('img');
    img.src = item.image;
    img.alt = '';
    img.loading = 'lazy';
    const pic = document.createElement('picture');
    pic.append(img);
    imgWrap.append(pic);
    optimizePictures(imgWrap);
    li.append(imgWrap);
  }
  const body = document.createElement('div');
  body.className = 'search-results-item-body';
  const h = document.createElement('h3');
  const a = document.createElement('a');
  a.href = item.path || '#';
  a.textContent = item.title || item.path || '';
  h.append(a);
  body.append(h);
  if (item.description) {
    const p = document.createElement('p');
    p.textContent = item.description;
    body.append(p);
  }
  li.append(body);
  return li;
}

export default async function decorate(block) {
  const placeholders = window.placeholders?.default || {};
  let source = `${window.hlx?.codeBasePath || ''}/query-index.json`;
  let picture = null;
  const copy = document.createElement('div');
  copy.className = 'search-results-copy';

  [...block.querySelectorAll(':scope > div > div')].forEach((cell) => {
    const jsonLink = [...cell.querySelectorAll('a[href]')].find((a) => /\.json(\?|$)/.test(a.getAttribute('href')));
    if (jsonLink) {
      source = jsonLink.href;
      jsonLink.closest('p')?.remove();
      jsonLink.remove();
    }
    const pic = cell.querySelector('picture');
    if (pic && !picture) {
      picture = pic;
      pic.closest('p')?.remove();
      pic.remove();
    }
    [...cell.children].forEach((child) => {
      if (child.textContent.trim() || child.querySelector('img')) copy.append(child);
    });
    if (!cell.children.length && cell.textContent.trim()) {
      const p = document.createElement('p');
      p.textContent = cell.textContent.trim();
      copy.append(p);
    }
  });

  const banner = document.createElement('div');
  banner.className = 'search-results-banner';
  if (picture) {
    const bg = document.createElement('div');
    bg.className = 'search-results-background';
    bg.append(picture);
    optimizePictures(bg);
    banner.append(bg);
  }

  const content = document.createElement('div');
  content.className = 'search-results-content';
  content.append(copy);

  const params = new URL(window.location.href).searchParams;
  const form = document.createElement('form');
  form.className = 'search-results-form';
  form.setAttribute('role', 'search');
  const input = document.createElement('input');
  input.type = 'search';
  input.name = 'q';
  input.className = 'search-results-input';
  const ph = placeholders.searchPlaceholder || 'Start typing...';
  input.placeholder = ph;
  input.setAttribute('aria-label', ph);
  input.value = params.get('q') || params.get('search') || '';
  const button = document.createElement('button');
  button.type = 'submit';
  button.className = 'search-results-submit';
  button.setAttribute('aria-label', 'Search');
  form.append(input, button);
  content.append(form);
  banner.append(content);

  const status = document.createElement('p');
  status.className = 'search-results-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const list = document.createElement('ul');
  list.className = 'search-results-list';

  block.replaceChildren(banner, status, list);

  let data = null;
  const run = async () => {
    const value = input.value.trim();
    const url = new URL(window.location.href);
    if (value) url.searchParams.set('q', value);
    else url.searchParams.delete('q');
    window.history.replaceState({}, '', url.toString());
    list.replaceChildren();
    status.textContent = '';
    if (value.length < 2) return;
    if (!data) data = await fetchIndex(source);
    const terms = value.toLowerCase().split(/\s+/).filter(Boolean);
    const results = filterData(terms, data);
    status.textContent = results.length
      ? `${results.length} result${results.length === 1 ? '' : 's'}`
      : (placeholders.searchNoResults || 'No results found.');
    results.forEach((r) => list.append(renderResult(r)));
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    run();
  });
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(run, 300);
  });
  if (input.value) run();
}
