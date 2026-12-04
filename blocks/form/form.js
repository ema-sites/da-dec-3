import { toClassName } from '../../scripts/aem.js';

const FIELD_TYPES = ['text', 'email', 'tel', 'url', 'number', 'date', 'select', 'textarea', 'checkbox', 'radio', 'hidden', 'submit'];
const CONFIG_KEYS = ['action', 'confirmation', 'redirect'];

let fieldCounter = 0;

function cellText(cell) {
  return cell ? cell.textContent.trim() : '';
}

/**
 * Reads select/radio options from a list (ul/ol) or a comma/newline separated string.
 */
function readOptions(cell) {
  if (!cell) return [];
  const items = cell.querySelectorAll('li');
  if (items.length) return [...items].map((li) => li.textContent.trim()).filter(Boolean);
  return cellText(cell).split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
}

function buildField(label, type, extraCell, helpCell) {
  const required = /\*\s*$/.test(label);
  const cleanLabel = label.replace(/\*\s*$/, '').trim();
  const name = toClassName(cleanLabel) || `field-${fieldCounter}`;
  fieldCounter += 1;
  const id = `form-${name}-${fieldCounter}`;

  const wrapper = document.createElement('div');
  wrapper.className = `form-field form-field-${type}`;

  if (type === 'submit') {
    const button = document.createElement('button');
    button.type = 'submit';
    button.className = 'button';
    button.textContent = cleanLabel || 'Submit';
    wrapper.append(button);
    return wrapper;
  }

  if (type === 'hidden') {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = cellText(extraCell);
    wrapper.append(input);
    return wrapper;
  }

  const labelEl = document.createElement('label');
  labelEl.htmlFor = id;
  labelEl.textContent = cleanLabel;
  if (required) {
    const mark = document.createElement('span');
    mark.className = 'form-required';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '*';
    labelEl.append(mark);
  }

  let help;
  if (helpCell && cellText(helpCell)) {
    help = document.createElement('div');
    help.className = 'form-help';
    help.id = `${id}-help`;
    help.append(...helpCell.childNodes);
  }

  let control;
  if (type === 'select') {
    control = document.createElement('select');
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Please Select';
    control.append(placeholder);
    readOptions(extraCell).forEach((opt) => {
      const option = document.createElement('option');
      option.value = opt;
      option.textContent = opt;
      control.append(option);
    });
  } else if (type === 'textarea') {
    control = document.createElement('textarea');
    control.rows = 4;
    control.placeholder = cellText(extraCell);
  } else if (type === 'checkbox') {
    control = document.createElement('input');
    control.type = 'checkbox';
    control.value = 'true';
  } else {
    control = document.createElement('input');
    control.type = type;
    control.placeholder = cellText(extraCell);
  }
  control.id = id;
  control.name = name;
  if (required) control.required = true;
  if (help) control.setAttribute('aria-describedby', help.id);

  if (type === 'checkbox') {
    wrapper.append(control, labelEl);
    if (help) wrapper.append(help);
  } else {
    wrapper.append(labelEl);
    if (help) wrapper.append(help);
    wrapper.append(control);
  }
  return wrapper;
}

async function handleSubmit(form, config, block) {
  const submit = form.querySelector('button[type="submit"]');
  if (submit) submit.disabled = true;
  const data = Object.fromEntries(new FormData(form).entries());
  try {
    if (config.action) {
      const resp = await fetch(config.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data }),
      });
      if (!resp.ok) throw new Error(`Form submission failed: ${resp.status}`);
    }
    if (config.redirect) {
      window.location.href = config.redirect;
      return;
    }
    const message = document.createElement('div');
    message.className = 'form-confirmation';
    message.setAttribute('role', 'status');
    message.textContent = config.confirmation || 'Thank you. Your submission has been received.';
    form.replaceWith(message);
    block.classList.add('form-submitted');
  } catch (e) {
    let error = form.querySelector('.form-error');
    if (!error) {
      error = document.createElement('div');
      error.className = 'form-error';
      error.setAttribute('role', 'alert');
      form.append(error);
    }
    error.textContent = 'Something went wrong. Please try again.';
    if (submit) submit.disabled = false;
  }
}

/**
 * Form block.
 * Rows with one cell: rich text (headings, notes) kept in place.
 * Rows with 2+ cells: Label (* = required) | Type | Placeholder or options | Help text.
 * Config rows: Action | URL, Confirmation | message, Redirect | URL.
 * @param {Element} block
 */
export default function decorate(block) {
  const form = document.createElement('form');
  form.className = 'form-body';
  form.noValidate = false;
  const config = {};
  let heading;

  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (!cells.length) return;

    const first = cellText(cells[0]);
    const key = first.toLowerCase();

    if (cells.length >= 2 && CONFIG_KEYS.includes(key)) {
      const link = cells[1].querySelector('a');
      config[key] = link ? link.href : cellText(cells[1]);
      return;
    }

    const rawType = cells.length >= 2 ? cellText(cells[1]).toLowerCase() : '';
    if (cells.length >= 2 && FIELD_TYPES.includes(rawType)) {
      form.append(buildField(first, rawType, cells[2], cells[3]));
      return;
    }

    // rich text row (heading, intro, legal copy) or unrecognised row
    const text = document.createElement('div');
    text.className = 'form-text';
    cells.forEach((cell) => text.append(...cell.childNodes));
    if (!text.textContent.trim() && !text.querySelector('picture, img')) return;
    if (!heading && !form.querySelector('.form-field') && text.querySelector('h1, h2, h3, h4, h5, h6')) {
      heading = text;
      heading.className = 'form-heading';
      return;
    }
    form.append(text);
  });

  if (!form.querySelector('button[type="submit"]')) {
    form.append(buildField('Submit', 'submit'));
  }

  // compact forms (up to two fields + submit, e.g. filter bars, email capture) lay out in one row
  const fields = form.querySelectorAll('.form-field:not(.form-field-hidden)');
  if (fields.length <= 3) {
    form.classList.add('form-inline');
    // compact selects show their label as the empty option ("All topics"), as on the source
    form.querySelectorAll('.form-field-select').forEach((field) => {
      const label = field.querySelector('label');
      const placeholder = field.querySelector('option[value=""]');
      if (label && placeholder) placeholder.textContent = label.textContent.replace(/\*$/, '');
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    handleSubmit(form, config, block);
  });

  block.replaceChildren(...(heading ? [heading, form] : [form]));
}
