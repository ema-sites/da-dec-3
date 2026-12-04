import { toClassName } from '../../scripts/aem.js';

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
 * Reads authored rows as key/value pairs. Single-cell rows are assigned positionally:
 * label, placeholder, topics, button.
 */
function readConfig(block) {
  const config = {};
  const positional = ['label', 'placeholder', 'topics', 'button'];
  let pos = 0;
  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (!cells.length) return;
    const [first, second] = cells;
    if (second) {
      const key = toClassName(cellText(first));
      if (key) config[key] = second;
    } else if (pos < positional.length && (cellText(first) || first.querySelector('li'))) {
      config[positional[pos]] = first;
      pos += 1;
    }
  });
  return config;
}

/**
 * Insights filter: label, keyword input, topic dropdown and filter button.
 * Submits as a GET request (?q=&topic=) to the action URL or the current page.
 * @param {Element} block
 */
export default function decorate(block) {
  const config = readConfig(block);
  const params = new URLSearchParams(window.location.search);

  const form = document.createElement('form');
  form.className = 'insights-filter-form';
  form.setAttribute('role', 'search');
  form.method = 'get';
  const actionCell = config.action;
  const actionLink = actionCell ? actionCell.querySelector('a') : null;
  const action = actionLink ? actionLink.href : cellText(actionCell);
  if (action) form.action = action;

  const labelText = cellText(config.label) || 'Filter insights:';
  const label = document.createElement('p');
  label.className = 'insights-filter-label';
  label.id = 'insights-filter-label';
  label.textContent = labelText;

  const srLabel = (forId, text) => {
    const el = document.createElement('label');
    el.className = 'insights-filter-sr-label';
    el.htmlFor = forId;
    el.textContent = text;
    return el;
  };

  const keywordWrap = document.createElement('div');
  keywordWrap.className = 'insights-filter-keyword';
  const keyword = document.createElement('input');
  keyword.type = 'search';
  keyword.id = 'insights-filter-keyword';
  keyword.name = 'q';
  keyword.placeholder = cellText(config.placeholder) || 'Enter keyword or topic';
  keyword.value = params.get('q') || '';
  keyword.setAttribute('aria-describedby', 'insights-filter-label');
  keywordWrap.append(srLabel(keyword.id, 'Enter your search term'), keyword);

  const fields = [label, keywordWrap];

  const topics = readOptions(config.topics || config.topic);
  if (topics.length) {
    const select = document.createElement('select');
    select.className = 'insights-filter-topic';
    select.id = 'insights-filter-topic';
    select.name = 'topic';
    const [first, ...rest] = topics;
    const all = document.createElement('option');
    all.value = '';
    all.textContent = first;
    select.append(all);
    rest.forEach((topic) => {
      const opt = document.createElement('option');
      opt.value = topic;
      opt.textContent = topic;
      if (params.get('topic') === topic) opt.selected = true;
      select.append(opt);
    });
    fields.push(srLabel(select.id, 'Enter a topic to filter'), select);
  }

  const button = document.createElement('button');
  button.type = 'submit';
  button.className = 'insights-filter-button';
  button.textContent = cellText(config.button) || 'Filter';
  fields.push(button);

  form.append(...fields);
  form.addEventListener('submit', (e) => {
    // drop empty params so URLs stay clean
    e.preventDefault();
    const data = new URLSearchParams();
    new FormData(form).forEach((value, key) => {
      if (String(value).trim()) data.set(key, String(value).trim());
    });
    const target = new URL(form.getAttribute('action') || window.location.pathname, window.location.href);
    target.search = data.toString();
    window.location.href = target.toString();
  });

  block.replaceChildren(form);
}
