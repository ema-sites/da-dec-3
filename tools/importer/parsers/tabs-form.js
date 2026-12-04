/* eslint-disable */
/* global WebImporter */

/**
 * Parser: tabs-form  (option: light)
 * Source: `.m-form-tabs .m-form-tabs__wrap`: `.m-form-tabs__list-tab` buttons paired by document
 *   order with `.m-form-tabs__content` panels, each holding an embedded HubSpot form.
 * Block shape (blocks/tabs-form/README.md): one row per tab: cell 1 tab label, cell 2 panel.
 *   tabs-form.js loads a panel with loadFragment when the cell is a single /fragments/ link, so
 *   each panel cell holds that link and the panel content (a `form` block, same shape as
 *   parsers/form.js) goes onto params.fragments as { element, path }.
 * Fragment path: /fragments/forms/<tab-label-slug>-<first 8 chars of the HubSpot form id>, so
 *   pages embedding the same HubSpot form share one fragment.
 * Variant: `light` for `u-bg-theme--black` sections (catalog variants v_a48f9d506899 /
 *   v_53397c2c2ed3-1); grey and white sections are plain.
 */

const BLOCK = 'tabs-form';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/[\s ]+/g, ' ').trim();

const slug = (t) => clean(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function findContainers(element) {
  const up = element.closest('.m-form-tabs__wrap');
  if (up) return [up];
  const section = element.closest('.m-form-tabs');
  if (section) {
    const w = section.querySelector('.m-form-tabs__wrap');
    return [w || section];
  }
  const down = [...element.querySelectorAll('.m-form-tabs__wrap')];
  return down.length ? down : [element];
}

/* ---- form block cells (same rules as parsers/form.js; kept inline so the parser is standalone) ---- */

function labelFor(control, root) {
  const id = control.getAttribute('id');
  if (id) {
    let lbl = null;
    try { lbl = root.querySelector(`label[for="${id.replace(/"/g, '\\"')}"]`); } catch (e) { lbl = null; }
    if (lbl && clean(lbl.textContent)) return clean(lbl.textContent);
  }
  const wrapLabel = control.closest('label');
  if (wrapLabel && clean(wrapLabel.textContent)) return clean(wrapLabel.textContent);
  const field = control.closest('.hs-form-field, .field');
  const fl = field && field.querySelector('label');
  if (fl && clean(fl.textContent)) return clean(fl.textContent);
  return '';
}

function helpFor(control) {
  const field = control.closest('.hs-form-field, .field');
  const legend = field && field.querySelector('legend.hs-field-desc, .hs-field-desc');
  return legend ? clean(legend.textContent) : '';
}

function optionsList(document, select) {
  const ul = document.createElement('ul');
  [...select.querySelectorAll('option')].forEach((o, i) => {
    const t = clean(o.textContent);
    if (!t || o.disabled || (i === 0 && !o.getAttribute('value'))) return;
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

function fieldRow(document, control, root) {
  const tag = control.tagName;
  const type = (control.getAttribute('type') || '').toLowerCase();
  if (tag === 'BUTTON' || (tag === 'INPUT' && type === 'submit')) {
    const label = clean(tag === 'BUTTON' ? control.textContent : control.getAttribute('value')) || 'Submit';
    return [label, 'submit', '', ''];
  }
  if (tag === 'INPUT' && type === 'hidden') {
    const name = control.getAttribute('name') || '';
    const value = control.getAttribute('value') || '';
    if (!value || /^hs_/i.test(name) || value.trim().startsWith('{')) return null;
    return [labelFor(control, root) || name, 'hidden', value, ''];
  }
  let label = labelFor(control, root);
  if (tag === 'INPUT' && (type === 'checkbox' || type === 'radio')) {
    const own = control.closest('label');
    if (own && clean(own.textContent)) label = clean(own.textContent);
  }
  if (!label) label = control.getAttribute('placeholder') || control.getAttribute('name') || '';
  const starred = /\*\s*$/.test(label);
  label = label.replace(/\s*\*$/, '');
  if (control.hasAttribute('required') || starred) label = `${label}*`;
  // options of a multi-checkbox group share the group's help text (emitted on the group row)
  const help = control.closest('.inputs-list.multi-container') ? '' : helpFor(control);
  if (tag === 'SELECT') return [label, 'select', optionsList(document, control), help];
  if (tag === 'TEXTAREA') return [label, 'textarea', control.getAttribute('placeholder') || '', help];
  const known = ['text', 'email', 'tel', 'url', 'number', 'date', 'checkbox', 'radio'];
  const t = known.includes(type) ? (type === 'radio' ? 'checkbox' : type) : 'text';
  return [label, t, control.getAttribute('placeholder') || '', help];
}

function formCells(document, form) {
  const cells = [];
  const UNITS = 'input, select, textarea, button, .hs-richtext';
  [...form.querySelectorAll(UNITS)]
    .filter((u) => !u.closest('.hs-richtext') || u.matches('.hs-richtext'))
    .forEach((u) => {
      if (u.matches('.hs-richtext')) {
        const r = richRow(document, u);
        if (r) cells.push(r);
        return;
      }
      if (u.tagName === 'BUTTON' && (u.getAttribute('type') || 'submit') !== 'submit') return;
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
      const row = fieldRow(document, u, form);
      if (row) cells.push(row);
    });
  return cells;
}

/* ---- panel -> fragment ---- */

function formId(form) {
  if (!form) return '';
  const m = `${form.getAttribute('id') || ''} ${form.getAttribute('class') || ''}`.match(/hsForm_([0-9a-f-]{8,})/i);
  if (m) return m[1];
  const action = form.getAttribute('action') || '';
  const a = action.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  return a ? a[1] : '';
}

function panelFragment(document, panel, label, index) {
  const element = document.createElement('div');
  const form = panel.querySelector('form');
  // copy outside the form (panel intro text) stays as default content above the form block
  [...panel.querySelectorAll('h1, h2, h3, h4, h5, h6, p')]
    .filter((n) => !form || !form.contains(n))
    .forEach((n) => { if (clean(n.textContent)) element.append(n); });
  if (form) {
    const cells = formCells(document, form);
    if (cells.some((r) => r.length > 1)) {
      element.append(WebImporter.Blocks.createBlock(document, { name: 'form', cells }));
    }
  }
  if (!element.children.length) return null;
  const id = formId(form);
  const base = slug(label) || `tab-${index + 1}`;
  const path = `/fragments/forms/${base}${id ? `-${id.slice(0, 8).toLowerCase()}` : ''}`;
  return { element, path };
}

export default function parse(element, { document, params }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    done.add(container);

    const tabs = [...container.querySelectorAll('.m-form-tabs__list-tab, [role="tab"]')];
    const panels = [...container.querySelectorAll('.m-form-tabs__content')];
    const count = Math.max(tabs.length, panels.length);
    if (!count) return;

    const cells = [];
    for (let i = 0; i < count; i += 1) {
      const label = clean(tabs[i] && tabs[i].textContent) || `Tab ${i + 1}`;
      const panel = panels[i];
      let panelCell = '';
      if (panel) {
        const frag = panelFragment(document, panel, label, i);
        if (frag) {
          const a = document.createElement('a');
          a.href = frag.path;
          a.textContent = frag.path;
          panelCell = a;
          if (params && Array.isArray(params.fragments)) {
            if (!params.fragments.some((f) => f.path === frag.path)) params.fragments.push(frag);
          }
        }
      }
      cells.push([label, panelCell]);
    }

    const section = container.closest('.m-form-tabs') || container;
    const light = /u-bg-theme--black/.test(section.getAttribute('class') || '');
    const block = WebImporter.Blocks.createBlock(document, {
      name: light ? `${BLOCK} (light)` : BLOCK,
      cells,
    });
    container.replaceWith(block);
  });
}
