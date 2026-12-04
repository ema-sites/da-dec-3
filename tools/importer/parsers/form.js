/* eslint-disable */
/* global WebImporter */

/**
 * Parser: form  (option: boxed-heading); tabs-form.js inlines the same field rules for its fragments
 * Sources (page-templates.json instances[]):
 *   - `#main > .m-hubspot`  embedded HubSpot form (fields, legal rich text, consent checkboxes)
 *   - `.m-quiz__start .m-quiz__left > .m-quiz__border-box`  email-capture box -> boxed-heading
 *   - (pageInstance) `#main > div.m-insights-filter`  keyword/topic filter form
 * Block shape (blocks/form/README.md):
 *   field rows:  Label (trailing * = required) | Type | Placeholder or options list | Help text
 *   text rows:   single cell rich text (heading, privacy / consent copy)
 *   (config rows Action/Confirmation/Redirect are not emitted, see below)
 * Fields, text and submit are emitted in source document order. HubSpot tracking inputs
 * (hs_context, empty tokens) are skipped; meaningful hidden values (e.g. form_type) are kept.
 */

const BLOCK = 'form';
const ROOTS = ['.m-hubspot', '.m-quiz__border-box', '.m-insights-filter', 'form'];
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/[\s ]+/g, ' ').trim();

function findContainers(element) {
  for (const sel of ROOTS) {
    const up = element.closest(sel);
    if (up) {
      // a bare <form> inside a known wrapper: use the wrapper
      if (sel === 'form') {
        const wrap = up.closest('.m-hubspot, .m-quiz__border-box, .m-insights-filter');
        return [wrap || up];
      }
      return [up];
    }
  }
  for (const sel of ROOTS) {
    const found = [...element.querySelectorAll(sel)];
    const top = found.filter((f) => !found.some((o) => o !== f && o.contains(f)));
    if (top.length) return top;
  }
  return [element];
}

function labelFor(control, root) {
  const id = control.getAttribute('id');
  if (id) {
    let lbl = null;
    try { lbl = root.querySelector(`label[for="${id.replace(/"/g, '\\"')}"]`); } catch (e) { lbl = null; }
    if (lbl && clean(lbl.textContent)) return clean(lbl.textContent);
  }
  const wrapLabel = control.closest('label');
  if (wrapLabel && clean(wrapLabel.textContent)) return clean(wrapLabel.textContent);
  const field = control.closest('.hs-form-field, .field, .m-form__group');
  const fl = field && field.querySelector('label');
  if (fl && clean(fl.textContent)) return clean(fl.textContent);
  let prev = control.previousElementSibling;
  while (prev) {
    if (prev.tagName === 'LABEL' && clean(prev.textContent)) return clean(prev.textContent);
    prev = prev.previousElementSibling;
  }
  return '';
}

function helpFor(control) {
  const field = control.closest('.hs-form-field, .field');
  if (!field) return '';
  const legend = field.querySelector('legend.hs-field-desc, .hs-field-desc');
  return legend ? clean(legend.textContent) : '';
}

function optionsList(document, select) {
  const ul = document.createElement('ul');
  [...select.querySelectorAll('option')].forEach((o, i) => {
    const t = clean(o.textContent);
    if (!t) return;
    // skip placeholder options ("Please Select", disabled first option, empty value at top)
    if (o.disabled || (i === 0 && !o.getAttribute('value'))) return;
    const li = document.createElement('li');
    li.textContent = t;
    ul.append(li);
  });
  return ul;
}

function richRow(document, node) {
  const out = [];
  const nodes = node.matches('p, h1, h2, h3, h4, h5, h6, ul, ol') ? [node] : [...node.children];
  nodes.forEach((n) => {
    if (!clean(n.textContent) && !n.querySelector('img')) return;
    if (/^H[1-6]$/.test(n.tagName)) {
      const h = document.createElement(n.tagName.toLowerCase());
      h.textContent = clean(n.textContent);
      out.push(h);
    } else if (/^(P|UL|OL)$/.test(n.tagName)) {
      out.push(n);
    } else {
      const p = document.createElement('p');
      p.textContent = clean(n.textContent);
      out.push(p);
    }
  });
  return out.length ? [out] : null;
}

function fieldRow(document, control, root, state) {
  const tag = control.tagName;
  const type = (control.getAttribute('type') || '').toLowerCase();

  if (tag === 'BUTTON' || (tag === 'INPUT' && type === 'submit')) {
    const label = clean(tag === 'BUTTON' ? control.textContent : control.getAttribute('value')) || 'Submit';
    state.submit = true;
    return [label, 'submit', '', ''];
  }

  if (tag === 'INPUT' && type === 'hidden') {
    const name = control.getAttribute('name') || '';
    const value = control.getAttribute('value') || '';
    if (!value || /^hs_|^currentpage$/i.test(name) || value.trim().startsWith('{')) return null;
    const label = labelFor(control, root) || name;
    return [label, 'hidden', value, ''];
  }

  let label = labelFor(control, root);
  if (tag === 'INPUT' && (type === 'checkbox' || type === 'radio')) {
    const own = control.closest('label');
    if (own && clean(own.textContent)) label = clean(own.textContent);
  }
  if (!label) label = control.getAttribute('placeholder') || control.getAttribute('name') || '';
  label = label.replace(/\s*\*$/, '');
  if (control.hasAttribute('required') || /\*\s*$/.test(labelFor(control, root))) label = `${label}*`;
  // options of a multi-checkbox group share the group's help text (emitted on the group row)
  const help = control.closest('.inputs-list.multi-container') ? '' : helpFor(control);

  if (tag === 'SELECT') return [label, 'select', optionsList(document, control), help];
  if (tag === 'TEXTAREA') return [label, 'textarea', control.getAttribute('placeholder') || '', help];
  const known = ['text', 'email', 'tel', 'url', 'number', 'date', 'checkbox', 'radio'];
  const t = known.includes(type) ? (type === 'radio' ? 'checkbox' : type) : 'text';
  return [label, t, control.getAttribute('placeholder') || '', help];
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    done.add(container);

    const form = container.matches('form') ? container : container.querySelector('form');
    const cells = [];
    const state = { submit: false };

    // headings / copy outside the <form> (e.g. quiz box title) come first
    [...container.querySelectorAll('h1, h2, h3, h4, h5, h6, p')]
      .filter((n) => !form || !form.contains(n))
      .filter((n) => !n.closest('.m-form__text'))
      .forEach((n) => {
        const r = richRow(document, n);
        if (r) cells.push(r);
      });

    const scope = form || container;
    const UNITS = 'input, select, textarea, button, .hs-richtext, .m-form__text';
    const units = [...scope.querySelectorAll(UNITS)]
      .filter((u) => !u.closest('.hs-richtext') || u.matches('.hs-richtext'));
    units.forEach((u) => {
      if (u.matches('.hs-richtext, .m-form__text')) {
        // the filter form repeats its visible text as the field label; skip the duplicate
        if (u.matches('.m-form__text')) return;
        const r = richRow(document, u);
        if (r) cells.push(r);
        return;
      }
      if (u.tagName === 'BUTTON' && (u.getAttribute('type') || 'submit') !== 'submit') return;
      // multi-checkbox group: keep the group label as a text row before its first option
      const multi = u.matches('input[type="checkbox"]') && u.closest('.inputs-list.multi-container, .hs-fieldtype-checkbox');
      if (multi && multi.querySelector('input[type="checkbox"]') === u) {
        const field = multi.closest('.hs-form-field, .field') || multi.parentElement;
        const gl = field && [...field.querySelectorAll('label')].find((l) => !l.closest('.inputs-list'));
        if (gl && clean(gl.textContent)) {
          const p = document.createElement('p');
          p.textContent = clean(gl.textContent);
          const groupRow = [p];
          const gh = helpFor(u);
          if (gh) {
            const hp = document.createElement('p');
            hp.textContent = gh;
            groupRow.push(hp);
          }
          cells.push([groupRow]);
        }
      }
      const row = fieldRow(document, u, scope, state);
      if (row) cells.push(row);
    });

    // No Action row: the source posts multipart data to HubSpot (forms.hsforms.com), which the
    // block's JSON POST cannot reproduce; the submit endpoint is configured on the EDS side.

    if (!cells.some((r) => r.length > 1)) return;

    const boxed = container.matches('.m-quiz__border-box') || !!container.closest('.m-quiz');
    const block = WebImporter.Blocks.createBlock(document, {
      name: boxed ? `${BLOCK} (boxed-heading)` : BLOCK,
      cells,
    });
    container.replaceWith(block);
  });
}
