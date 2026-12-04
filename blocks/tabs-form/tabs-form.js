/*
 * Tabs Form block
 * Tabbed panels (e.g. "Contact us" / "Subscribe for latest insights"), each holding a form
 * or other complex content.
 * Authored rows: [tab label] | [panel content]
 * Panel content may be inline content, or a single link to a fragment path
 * (under /fragments/, or authored as a bare URL) which is loaded with loadFragment.
 * Rows with only one cell use that cell as both label (first heading/line) and panel.
 * Option: "light" (styling hook only).
 */
import { toClassName } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';

let blockCount = 0;

function fragmentPath(panel) {
  const links = panel.querySelectorAll('a[href]');
  if (links.length !== 1) return null;
  const link = links[0];
  // only treat as fragment when the link is the whole panel content
  if (panel.textContent.trim() !== link.textContent.trim()) return null;
  try {
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return null;
    // a fragment link lives under /fragments/ or is authored as a bare URL/path
    const bare = link.textContent.trim() === link.getAttribute('href') || link.textContent.trim() === url.href;
    if (!url.pathname.includes('/fragments/') && !bare) return null;
    return url.pathname.replace(/\.plain\.html$|\.html$/, '');
  } catch (e) {
    return null;
  }
}

/**
 * Loads a panel fragment. Local preview serves authored content under /content,
 * DA/EDS serves it at the site root: try /content first only when the page itself is there.
 */
async function fetchFragment(path) {
  if (window.location.pathname.startsWith('/content/') && !path.startsWith('/content/')) {
    const local = await loadFragment(`/content${path}`);
    if (local) return local;
  }
  return loadFragment(path);
}

export default async function decorate(block) {
  blockCount += 1;
  const prefix = `tabs-form-${blockCount}`;
  const rows = [...block.children].filter((row) => row.children.length);

  const tablist = document.createElement('div');
  tablist.className = 'tabs-form-list';
  tablist.setAttribute('role', 'tablist');
  const panels = [];
  const usedIds = new Set();

  rows.forEach((row, i) => {
    const cells = [...row.children];
    let labelCell = cells[0];
    let panelCell = cells.length > 1 ? cells.slice(1) : null;
    if (!panelCell) {
      const first = labelCell.firstElementChild;
      panelCell = [labelCell];
      labelCell = document.createElement('div');
      if (first && /^H[1-6]$|^P$/.test(first.tagName)) labelCell.append(first);
      else labelCell.textContent = `Tab ${i + 1}`;
    }
    const label = labelCell.textContent.trim() || `Tab ${i + 1}`;
    let id = `${prefix}-${toClassName(label) || i}`;
    while (usedIds.has(id)) id = `${id}-${i}`;
    usedIds.add(id);

    const panel = document.createElement('div');
    panel.className = 'tabs-form-panel';
    panel.id = `${id}-panel`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `${id}-tab`);
    panel.setAttribute('aria-hidden', i !== 0);
    panelCell.forEach((cell) => {
      while (cell.firstChild) panel.append(cell.firstChild);
    });

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tabs-form-tab';
    button.id = `${id}-tab`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-selected', i === 0);
    button.tabIndex = i === 0 ? 0 : -1;
    button.textContent = label;
    tablist.append(button);
    panels.push(panel);
  });

  const select = (index) => {
    [...tablist.children].forEach((btn, i) => {
      btn.setAttribute('aria-selected', i === index);
      btn.tabIndex = i === index ? 0 : -1;
    });
    panels.forEach((p, i) => p.setAttribute('aria-hidden', i !== index));
  };

  tablist.addEventListener('click', (e) => {
    const btn = e.target.closest('.tabs-form-tab');
    if (btn) select([...tablist.children].indexOf(btn));
  });
  tablist.addEventListener('keydown', (e) => {
    const buttons = [...tablist.children];
    const current = buttons.indexOf(document.activeElement);
    if (current < 0) return;
    let next = null;
    if (e.key === 'ArrowRight') next = (current + 1) % buttons.length;
    if (e.key === 'ArrowLeft') next = (current - 1 + buttons.length) % buttons.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = buttons.length - 1;
    if (next !== null) {
      e.preventDefault();
      select(next);
      buttons[next].focus();
    }
  });

  block.replaceChildren(tablist, ...panels);

  await Promise.all(panels.map(async (panel) => {
    const path = fragmentPath(panel);
    if (!path) return;
    const fragment = await fetchFragment(path);
    if (fragment) {
      const sections = [...fragment.querySelectorAll(':scope > .section')];
      panel.replaceChildren(...(sections.length ? sections : [...fragment.childNodes]));
    }
  }));
}
