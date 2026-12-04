/**
 * Fetches the footer fragment. Metadata-independent dual fetch:
 * /content first (local preview), then the site root (DA/EDS).
 * @returns {Promise<{doc: HTMLElement, base: string}|null>}
 */
async function fetchFooterFragment() {
  let resp = await fetch('/content/footer.plain.html');
  if (!resp.ok) resp = await fetch('/footer.plain.html');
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
}

/**
 * Links to another host open in a new tab, except plain-text links in link lists
 * (navigation and legal lists stay in the same tab).
 * @param {Element} root
 */
function decorateLinkTargets(root) {
  root.querySelectorAll('a[href]').forEach((a) => {
    let url;
    try {
      url = new URL(a.getAttribute('href'), window.location.href);
    } catch (e) {
      return;
    }
    if (url.host === window.location.host || !/^https?:$/.test(url.protocol)) return;
    const isTextListLink = a.closest('li') && !a.querySelector('img');
    if (isTextListLink) return;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  });
}

/**
 * Classifies one content column so CSS can style it.
 * @param {Element} col section element from the fragment
 */
function decorateColumn(col) {
  col.classList.add('footer-col');
  col.querySelectorAll(':scope > ul').forEach((ul) => {
    const links = [...ul.querySelectorAll('a')];
    const iconList = links.length > 0 && links.every((a) => a.querySelector('img') && !a.textContent.trim());
    ul.classList.add(iconList ? 'footer-social' : 'footer-links');
    if (iconList) {
      // Render each authored icon image as a CSS mask so hover can recolor it (as on the source).
      links.forEach((a) => {
        const img = a.querySelector('img');
        if (img.alt) a.setAttribute('aria-label', img.alt);
        a.style.setProperty('--footer-icon', `url("${img.src}")`);
        a.classList.add('footer-icon');
        img.remove();
      });
    }
  });
  col.querySelectorAll(':scope > p').forEach((p) => {
    const link = p.querySelector('a');
    if (!link) return;
    if (link.querySelector('img')) {
      p.classList.add('footer-brand');
    } else if (p.textContent.trim() === link.textContent.trim()) {
      p.classList.add('footer-cta');
      link.classList.add('footer-cta-link');
    }
  });
}

/**
 * Builds a full-width band with a centered inner wrapper.
 * @param {string} name band modifier
 * @param {Element[]} children
 */
function buildBand(name, children) {
  const band = document.createElement('div');
  band.className = `footer-band footer-${name}`;
  const inner = document.createElement('div');
  inner.className = 'footer-inner';
  inner.append(...children);
  band.append(inner);
  return band;
}

/**
 * loads and decorates the footer
 * @param {Element} block The footer block element
 */
export default async function decorate(block) {
  const fragment = await fetchFooterFragment();
  block.textContent = '';
  if (!fragment) return;

  const { doc, base } = fragment;
  resolveMedia(doc, base);
  decorateLinkTargets(doc);

  const sections = [...doc.querySelectorAll(':scope > div')];
  if (!sections.length) return;

  // The last section is the bottom (copyright / legal) bar; the others are columns.
  const creditsSection = sections.length > 1 ? sections.pop() : null;
  sections.forEach(decorateColumn);
  block.append(buildBand('main', sections));

  if (creditsSection) {
    const creditChildren = [...creditsSection.children];
    creditChildren.forEach((child) => {
      if (child.tagName === 'P') child.classList.add('footer-copyright');
      if (child.tagName === 'UL') child.classList.add('footer-legal');
    });
    block.append(buildBand('credits', creditChildren));
  }
}
