// Desktop layout starts at 1200px (matches the source site's switch to the hamburger menu).
const isDesktop = window.matchMedia('(min-width: 1200px)');
const HOVER_CLOSE_DELAY = 200;

let panelCounter = 0;

/**
 * Fetches the nav fragment. Metadata-independent dual fetch:
 * /content first (local preview), then the site root (DA/EDS).
 * @returns {Promise<{doc: HTMLElement, base: string}|null>}
 */
async function fetchNavFragment() {
  let resp = await fetch('/content/nav.plain.html');
  if (!resp.ok) resp = await fetch('/nav.plain.html');
  if (!resp.ok) return null;
  const doc = document.createElement('div');
  doc.innerHTML = await resp.text();
  return { doc, base: resp.url };
}

/**
 * Resolves relative image references against the fragment URL so they work on any page.
 * @param {Element} root fragment root
 * @param {string} base fragment URL
 */
function resolveMedia(root, base) {
  root.querySelectorAll('img[src]').forEach((img) => {
    img.src = new URL(img.getAttribute('src'), base).href;
  });
  root.querySelectorAll('source[srcset]').forEach((source) => {
    const srcset = source.getAttribute('srcset')
      .split(',')
      .map((entry) => {
        const [url, ...rest] = entry.trim().split(/\s+/);
        return [new URL(url, base).href, ...rest].join(' ');
      })
      .join(', ');
    source.setAttribute('srcset', srcset);
  });
}

function el(tag, className, attrs = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  return node;
}

/**
 * Text of a list item's own label (the first paragraph/text before a nested list).
 * @param {HTMLLIElement} li
 */
function ownLabel(li) {
  const p = li.querySelector(':scope > p');
  if (p) return p.textContent.trim();
  const text = [...li.childNodes]
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent)
    .join(' ')
    .trim();
  return text;
}

/**
 * Builds a link list item: <li><a><span>label</span></a></li>
 * @param {HTMLAnchorElement} a source link
 */
function buildPanelLink(a) {
  const li = el('li', 'nav-panel-item');
  const link = el('a', 'nav-panel-link', { href: a.getAttribute('href') });
  const label = el('span', 'nav-panel-link-label');
  label.textContent = a.textContent.trim();
  link.append(label, el('span', 'nav-panel-link-arrow', { 'aria-hidden': 'true' }));
  li.append(link);
  return li;
}

/**
 * Builds a megamenu panel from a top-level list item of the sections list.
 * Groups are nested <li> items (label + list of links).
 * @param {string} title trigger label
 * @param {HTMLUListElement} groupsList nested list of groups
 * @param {string} id panel id
 */
function buildPanel(title, groupsList, id) {
  const panel = el('div', 'nav-panel', { id });

  const panelHeader = el('div', 'nav-panel-header');
  const back = el('button', 'nav-panel-back', { type: 'button', 'aria-label': 'Back to main menu' });
  const panelTitle = el('span', 'nav-panel-title');
  panelTitle.textContent = title;
  panelHeader.append(back, panelTitle);

  const inner = el('div', 'nav-panel-inner');
  const heading = el('h3', 'nav-panel-heading');
  heading.textContent = title;
  const content = el('div', 'nav-panel-content');

  [...groupsList.children].forEach((groupLi, i) => {
    const group = el('div', `nav-panel-group ${i === 0 ? 'nav-panel-group-primary' : 'nav-panel-group-secondary'}`);
    const links = groupLi.querySelectorAll('a');
    const label = ownLabel(groupLi);
    if (label) {
      const groupHeader = el('div', 'nav-panel-label-wrap');
      const labelEl = el('span', 'nav-panel-label');
      labelEl.textContent = label;
      groupHeader.append(labelEl);
      group.append(groupHeader);
    }
    const list = el('ul', 'nav-panel-list');
    if (links.length) {
      links.forEach((a) => list.append(buildPanelLink(a)));
    }
    group.append(list);
    content.append(group);
  });
  if (content.children.length > 1) panel.classList.add('nav-panel-multi');

  inner.append(heading, content);
  panel.append(panelHeader, inner);
  return panel;
}

function getNav(block) {
  return block.querySelector('nav');
}

function closeAllPanels(nav, except) {
  nav.querySelectorAll('.nav-drop[aria-expanded="true"]').forEach((drop) => {
    if (drop === except) return;
    drop.setAttribute('aria-expanded', 'false');
    drop.querySelector('.nav-drop-trigger').setAttribute('aria-expanded', 'false');
  });
  if (!except) nav.classList.remove('nav-sub-open');
}

function openPanel(nav, drop) {
  closeAllPanels(nav, drop);
  drop.setAttribute('aria-expanded', 'true');
  drop.querySelector('.nav-drop-trigger').setAttribute('aria-expanded', 'true');
  if (!isDesktop.matches) nav.classList.add('nav-sub-open');
}

function setSearchOpen(block, open) {
  const bar = block.querySelector('.nav-search');
  const toggle = block.querySelector('.nav-search-toggle');
  if (!bar || !toggle) return;
  bar.hidden = !open;
  block.classList.toggle('nav-search-open', open);
  toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) bar.querySelector('input[type="text"]').focus();
}

function toggleMenu(block, forceExpanded = null) {
  const nav = getNav(block);
  const expanded = forceExpanded !== null ? !forceExpanded : nav.getAttribute('aria-expanded') === 'true';
  const button = block.querySelector('.nav-hamburger button');
  nav.setAttribute('aria-expanded', expanded ? 'false' : 'true');
  button.setAttribute('aria-expanded', expanded ? 'false' : 'true');
  button.setAttribute('aria-label', expanded ? 'Open menu' : 'Close menu');
  // lock page scroll while the mobile drawer is open (source: body overflow hidden)
  document.body.style.overflow = !expanded && !isDesktop.matches ? 'hidden' : '';
  if (expanded) closeAllPanels(nav);
}

/**
 * Builds the search bar (form controls live in JS; copy and action come from the fragment link).
 * @param {HTMLAnchorElement} link search link from the fragment
 */
function buildSearch(link) {
  const url = new URL(link.getAttribute('href'), window.location.href);
  const label = link.textContent.trim();
  const bar = el('div', 'nav-search', { role: 'search', 'aria-label': `Site ${label.toLowerCase()}` });
  bar.hidden = true;
  const inner = el('div', 'nav-search-inner');
  const form = el('form', 'nav-search-form', { action: url.pathname, method: 'get', autocomplete: 'off' });
  const labelEl = el('label', 'nav-sr-only', { for: 'nav-search-term' });
  labelEl.textContent = label;
  const input = el('input', 'nav-search-input', {
    id: 'nav-search-term', name: 'q', type: 'text', placeholder: label,
  });
  form.append(labelEl, input);
  url.searchParams.forEach((value, name) => {
    form.append(el('input', '', { type: 'hidden', name, value }));
  });
  const submit = el('button', 'nav-search-submit', { type: 'submit', 'aria-label': `Submit ${label.toLowerCase()}` });
  form.append(submit);
  const close = el('button', 'nav-search-close', { type: 'button', 'aria-label': `Close ${label.toLowerCase()} panel` });
  inner.append(form, close);
  bar.append(inner);
  return bar;
}

/**
 * loads and decorates the header, mainly the nav
 * @param {Element} block The header block element
 */
export default async function decorate(block) {
  const fragment = await fetchNavFragment();
  if (!fragment) return;
  const { doc, base } = fragment;
  resolveMedia(doc, base);

  const sections = [...doc.children].filter((child) => child.tagName === 'DIV');
  const brandSection = sections.find((s) => s.querySelector('img')) || sections[0];
  const menuSection = sections.find((s) => s !== brandSection && s.querySelector('li ul'));
  const toolsSections = sections.filter((s) => s !== brandSection && s !== menuSection);

  block.textContent = '';
  const nav = el('nav', '', { id: 'nav', 'aria-expanded': 'false', 'aria-label': 'Main navigation' });
  const bar = el('div', 'nav-bar');

  // brand
  const brand = el('div', 'nav-brand');
  const brandLink = brandSection.querySelector('a');
  if (brandLink) {
    const a = el('a', 'nav-brand-link', { href: brandLink.getAttribute('href') });
    const img = brandLink.querySelector('img');
    if (img) {
      img.removeAttribute('width');
      img.removeAttribute('height');
      img.loading = 'eager';
      a.append(img);
      a.setAttribute('aria-label', img.alt || brandLink.textContent.trim());
    } else {
      a.textContent = brandLink.textContent.trim();
    }
    brand.append(a);
  }

  // sections (megamenu triggers + panels)
  const navSections = el('div', 'nav-sections');
  const navList = el('ul', 'nav-list');
  const topList = menuSection ? menuSection.querySelector('ul') : null;
  if (topList) {
    [...topList.children].forEach((li) => {
      const label = ownLabel(li);
      const groups = li.querySelector(':scope > ul');
      const item = el('li', 'nav-item');
      if (groups) {
        panelCounter += 1;
        const id = `nav-panel-${panelCounter}`;
        item.classList.add('nav-drop');
        item.setAttribute('aria-expanded', 'false');
        const trigger = el('button', 'nav-drop-trigger', { type: 'button', 'aria-expanded': 'false', 'aria-controls': id });
        const text = el('span', 'nav-drop-label');
        text.textContent = label;
        trigger.append(
          text,
          el('span', 'nav-drop-chevron', { 'aria-hidden': 'true' }),
          el('span', 'nav-drop-arrow', { 'aria-hidden': 'true' }),
        );
        item.append(trigger, buildPanel(label, groups, id));
      } else {
        const a = li.querySelector('a');
        if (a) {
          const link = el('a', 'nav-drop-trigger', { href: a.getAttribute('href') });
          link.textContent = a.textContent.trim();
          item.append(link);
        }
      }
      navList.append(item);
    });
  }
  navSections.append(navList);

  // tools: CTA links + search
  const tools = el('div', 'nav-tools');
  const ctas = [];
  let searchBar = null;
  toolsSections.forEach((section) => {
    section.querySelectorAll('a').forEach((a) => {
      const href = a.getAttribute('href') || '';
      const path = new URL(href, window.location.href).pathname;
      if (!searchBar && /search/i.test(path)) {
        searchBar = buildSearch(a);
        const toggle = el('button', 'nav-search-toggle', {
          type: 'button', 'aria-label': `Open ${a.textContent.trim().toLowerCase()}`, 'aria-expanded': 'false', 'aria-controls': 'nav-search-term',
        });
        tools.append(toggle);
      } else {
        const cta = el('div', 'nav-cta');
        const link = el('a', 'nav-cta-link', { href });
        link.textContent = a.textContent.trim();
        cta.append(link);
        ctas.push(cta);
      }
    });
  });

  // hamburger (shown below the desktop breakpoint)
  const hamburger = el('div', 'nav-hamburger');
  const hamburgerButton = el('button', '', {
    type: 'button', 'aria-controls': 'nav', 'aria-label': 'Open menu', 'aria-expanded': 'false',
  });
  hamburgerButton.innerHTML = '<span class="nav-hamburger-line"></span><span class="nav-hamburger-line"></span><span class="nav-hamburger-line"></span>';
  hamburger.append(hamburgerButton);
  tools.append(hamburger);

  // same shape as the source: nav (menu + CTA) sits between brand and tools;
  // it is display: contents on desktop and becomes the drawer on mobile
  nav.append(navSections, ...ctas);
  bar.append(brand, nav, tools);
  const top = el('div', 'nav-top');
  top.append(bar);

  const navWrapper = el('div', 'nav-wrapper');
  if (searchBar) navWrapper.append(searchBar);
  navWrapper.append(top);
  block.append(navWrapper);

  // --- behaviour ---
  const closeTimers = new WeakMap();
  nav.querySelectorAll('.nav-drop').forEach((drop) => {
    const trigger = drop.querySelector('.nav-drop-trigger');
    let hovered = false;
    drop.addEventListener('mouseenter', () => {
      hovered = true;
      if (!isDesktop.matches) return;
      clearTimeout(closeTimers.get(drop));
      openPanel(nav, drop);
    });
    drop.addEventListener('mouseleave', () => {
      hovered = false;
      if (!isDesktop.matches) return;
      closeTimers.set(drop, setTimeout(() => {
        drop.setAttribute('aria-expanded', 'false');
        trigger.setAttribute('aria-expanded', 'false');
      }, HOVER_CLOSE_DELAY));
    });
    trigger.addEventListener('click', () => {
      clearTimeout(closeTimers.get(drop));
      // keyboard/touch: clicking an open trigger that is not under the pointer closes it
      if (isDesktop.matches && drop.getAttribute('aria-expanded') === 'true' && !hovered) {
        closeAllPanels(nav);
        return;
      }
      openPanel(nav, drop);
    });
    drop.querySelector('.nav-panel-back').addEventListener('click', () => {
      closeAllPanels(nav);
      trigger.focus();
    });
  });

  hamburgerButton.addEventListener('click', () => toggleMenu(block));

  const searchToggle = tools.querySelector('.nav-search-toggle');
  if (searchToggle && searchBar) {
    searchToggle.addEventListener('click', () => {
      closeAllPanels(nav);
      setSearchOpen(block, true);
    });
    searchBar.querySelector('.nav-search-close').addEventListener('click', () => {
      setSearchOpen(block, false);
      searchToggle.focus();
    });
  }

  document.addEventListener('click', (e) => {
    if (!isDesktop.matches) return;
    if (!nav.contains(e.target)) closeAllPanels(nav);
  });

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape') return;
    if (block.classList.contains('nav-search-open')) {
      setSearchOpen(block, false);
      return;
    }
    const open = nav.querySelector('.nav-drop[aria-expanded="true"]');
    if (open) {
      closeAllPanels(nav);
      open.querySelector('.nav-drop-trigger').focus();
    } else if (!isDesktop.matches && nav.getAttribute('aria-expanded') === 'true') {
      toggleMenu(block, false);
      hamburgerButton.focus();
    }
  });

  // reset state when crossing the desktop breakpoint
  isDesktop.addEventListener('change', () => {
    closeAllPanels(nav);
    toggleMenu(block, false);
    setSearchOpen(block, false);
  });
}
