import { toClassName } from '../../scripts/aem.js';

const RESERVED = ['action', 'button', 'placeholder', 'keyword'];

function cellText(cell) {
  return cell ? cell.textContent.trim() : '';
}

function readOptions(cell) {
  if (!cell) return [];
  const items = cell.querySelectorAll('li');
  if (items.length) return [...items].map((li) => li.textContent.trim()).filter(Boolean);
  return cellText(cell).split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
}

/**
 * Job search: keyword input, any number of filter dropdowns and a search button.
 * Rows are key/value pairs:
 *   Placeholder | Enter keyword or job ID   (adds the keyword input, param "q")
 *   <Filter name> | list of options          (adds a dropdown; first option = "all")
 *   Button | Search                          (adds the submit button)
 *   Action | /careers/jobs                   (target URL; defaults to the current page)
 * Submits as GET with non-empty params only.
 * @param {Element} block
 */
export default function decorate(block) {
  const params = new URLSearchParams(window.location.search);
  const form = document.createElement('form');
  form.className = 'job-search-form';
  form.setAttribute('role', 'search');
  form.method = 'get';

  let placeholder;
  let buttonLabel;
  let action;
  const filters = [];

  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (!cells.length) return;
    if (cells.length === 1) {
      // single cell: list = filter, text = keyword placeholder
      const options = cells[0].querySelector('li') ? readOptions(cells[0]) : [];
      if (options.length) filters.push({ name: `filter-${filters.length + 1}`, options });
      else if (cellText(cells[0]) && placeholder === undefined) placeholder = cellText(cells[0]);
      return;
    }
    const key = toClassName(cellText(cells[0]));
    const value = cells[1];
    if (key === 'action') {
      const link = value.querySelector('a');
      action = link ? link.href : cellText(value);
    } else if (key === 'button') {
      buttonLabel = cellText(value) || 'Search';
    } else if (key === 'placeholder' || key === 'keyword') {
      placeholder = cellText(value);
    } else if (key && !RESERVED.includes(key)) {
      const options = readOptions(value);
      if (options.length) filters.push({ name: key, label: cellText(cells[0]), options });
    }
  });

  if (action) form.action = action;

  if (placeholder !== undefined) {
    const keyword = document.createElement('input');
    keyword.type = 'search';
    keyword.name = 'q';
    keyword.className = 'job-search-keyword';
    keyword.placeholder = placeholder || 'Enter keyword or job ID';
    keyword.setAttribute('aria-label', keyword.placeholder);
    keyword.value = params.get('q') || '';
    form.append(keyword);
  }

  const hasButton = buttonLabel !== undefined || placeholder !== undefined;

  filters.forEach(({ name, label, options }) => {
    const select = document.createElement('select');
    select.name = name;
    select.className = 'job-search-filter';
    options.forEach((opt, i) => {
      const option = document.createElement('option');
      option.value = i === 0 ? '' : opt;
      option.textContent = opt;
      if (i > 0 && params.get(name) === opt) option.selected = true;
      select.append(option);
    });
    if (!hasButton && label) {
      // dropdown-only (sidebar) filters show their name as a visible label above the dropdown
      const field = document.createElement('div');
      field.className = 'job-search-field';
      select.id = `job-search-${name}-${document.querySelectorAll('.job-search-field').length + 1}`;
      const labelEl = document.createElement('label');
      labelEl.className = 'job-search-label';
      labelEl.htmlFor = select.id;
      labelEl.textContent = label;
      field.append(labelEl, select);
      form.append(field);
    } else {
      select.setAttribute('aria-label', label || options[0]);
      form.append(select);
    }
  });

  if (hasButton) {
    const button = document.createElement('button');
    button.type = 'submit';
    button.className = 'job-search-button';
    const text = buttonLabel || 'Search';
    button.setAttribute('aria-label', text);
    const span = document.createElement('span');
    span.className = 'job-search-button-label';
    span.textContent = text;
    button.append(span);
    form.append(button);
  } else {
    // dropdown-only variant: apply the filter on change
    block.classList.add('job-search-filters-only');
    form.querySelectorAll('select').forEach((select) => {
      select.addEventListener('change', () => form.requestSubmit());
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new URLSearchParams(window.location.search);
    new FormData(form).forEach((value, key) => {
      const v = String(value).trim();
      if (v) data.set(key, v);
      else data.delete(key);
    });
    const target = new URL(form.getAttribute('action') || window.location.pathname, window.location.href);
    target.search = data.toString();
    window.location.href = target.toString();
  });

  block.replaceChildren(form);
}
