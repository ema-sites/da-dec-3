import { createOptimizedPicture } from '../../scripts/aem.js';

function optimizeImages(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
}

/* Split a plain-text paragraph ("Tag | Date", "Author: Name") into styled spans. */
function splitParts(p, separator, classNames) {
  if (p.children.length) return;
  const parts = p.textContent.trim().split(separator);
  if (parts.length !== classNames.length || parts.some((part) => !part)) return;
  p.replaceChildren(...parts.map((text, i) => {
    const span = document.createElement('span');
    span.className = classNames[i];
    span.textContent = text;
    return span;
  }));
}

/* Tag body paragraphs: author line, reading time, call-to-action link, summary. */
function classifyParagraphs(body) {
  const footerParts = [];
  body.querySelectorAll('p').forEach((p) => {
    if (p.classList.contains('carousel-cards-card-eyebrow')) return;
    const text = p.textContent.trim();
    const links = p.querySelectorAll('a[href]');
    if (links.length === 1 && links[0].textContent.trim() === text) {
      p.classList.add('carousel-cards-card-cta');
      footerParts.push(p);
    } else if (/^\d+\s+minutes?\s+read$/i.test(text)) {
      p.classList.add('carousel-cards-card-time');
      footerParts.push(p);
    } else if (/^author:/i.test(text)) {
      p.classList.add('carousel-cards-card-author');
      if (!p.children.length) {
        const label = document.createElement('span');
        label.className = 'carousel-cards-card-author-label';
        label.textContent = 'Author:';
        const name = document.createElement('span');
        name.className = 'carousel-cards-card-author-name';
        name.textContent = text.replace(/^author:\s*/i, '');
        p.replaceChildren(label, name);
      }
    } else if (!p.classList.contains('carousel-cards-card-number')) {
      p.classList.add('carousel-cards-card-desc');
    }
  });
  if (!footerParts.length) return;
  const footer = document.createElement('div');
  footer.className = 'carousel-cards-card-footer';
  // call-to-action first, reading time after (source footer order)
  const isCta = (p) => p.classList.contains('carousel-cards-card-cta');
  footer.append(...footerParts.filter(isCta), ...footerParts.filter((p) => !isCta(p)));
  body.append(footer);
}

function buildCard(row, index) {
  const li = document.createElement('li');
  li.className = 'carousel-cards-card';
  const cells = [...row.children];
  cells.forEach((cell) => {
    if (!cell.textContent.trim() && !cell.querySelector('picture, img')) return;
    const onlyPicture = cell.querySelector('picture, img')
      && !cell.textContent.trim();
    cell.className = onlyPicture ? 'carousel-cards-card-image' : 'carousel-cards-card-body';
    li.append(cell);
  });

  // A row that is just a link + plain content (no cells structure) still renders.
  if (!li.children.length && row.textContent.trim()) {
    const body = document.createElement('div');
    body.className = 'carousel-cards-card-body';
    while (row.firstChild) body.append(row.firstChild);
    li.append(body);
  }

  const body = li.querySelector('.carousel-cards-card-body');
  if (body) {
    const heading = body.querySelector('h1, h2, h3, h4, h5, h6');
    if (heading) {
      heading.classList.add('carousel-cards-card-title');
      const prev = heading.previousElementSibling;
      if (prev && prev.tagName === 'P' && !prev.querySelector('a')) {
        prev.classList.add('carousel-cards-card-eyebrow');
        splitParts(prev, /\s+\|\s+/, ['carousel-cards-card-tag', 'carousel-cards-card-date']);
      }
    }
    classifyParagraphs(body);
    // Make the whole card clickable when it holds exactly one link.
    const links = li.querySelectorAll('a[href]');
    if (links.length === 1) li.classList.add('carousel-cards-card-linked');
  }

  li.dataset.cardIndex = index;
  return li;
}

function updateState(block, track, prevBtn, nextBtn, progress) {
  const max = track.scrollWidth - track.clientWidth;
  const pos = track.scrollLeft;
  if (prevBtn) prevBtn.disabled = pos <= 1;
  if (nextBtn) nextBtn.disabled = pos >= max - 1;
  if (progress) {
    const visible = max > 0 ? track.clientWidth / track.scrollWidth : 1;
    const ratio = max > 0 ? pos / max : 0;
    progress.style.setProperty('--carousel-cards-progress-size', `${Math.max(visible, 0.1) * 100}%`);
    progress.style.setProperty('--carousel-cards-progress-pos', `${ratio * (1 - visible) * 100}%`);
  }
  block.classList.toggle('carousel-cards-scrollable', max > 1);
}

function scrollByCard(track, dir) {
  const card = track.querySelector('.carousel-cards-card');
  if (!card) return;
  const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
  track.scrollBy({ left: dir * (card.offsetWidth + gap), behavior: 'smooth' });
}

export default function decorate(block) {
  const rows = [...block.children].filter((row) => row.textContent.trim() || row.querySelector('picture, img'));

  block.setAttribute('role', 'region');
  block.setAttribute('aria-roledescription', 'Carousel');

  const track = document.createElement('ul');
  track.className = 'carousel-cards-track';
  rows.forEach((row, idx) => {
    const card = buildCard(row, idx);
    if (block.classList.contains('numbered-caption')) {
      const body = card.querySelector('.carousel-cards-card-body');
      if (body && !body.querySelector('.carousel-cards-card-number')) {
        const num = document.createElement('span');
        num.className = 'carousel-cards-card-number';
        num.textContent = `${String(idx + 1).padStart(2, '0')}.`;
        body.prepend(num);
      }
    }
    if (card.children.length) track.append(card);
  });
  optimizeImages(track);

  block.replaceChildren(track);
  if (track.children.length < 2) return;

  const controls = document.createElement('div');
  controls.className = 'carousel-cards-controls';
  const progress = document.createElement('div');
  progress.className = 'carousel-cards-progress';
  progress.setAttribute('aria-hidden', 'true');
  const nav = document.createElement('div');
  nav.className = 'carousel-cards-nav';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'carousel-cards-prev';
  prevBtn.setAttribute('aria-label', 'Previous');
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'carousel-cards-next';
  nextBtn.setAttribute('aria-label', 'Next');
  nav.append(prevBtn, nextBtn);
  controls.append(progress, nav);
  block.append(controls);

  prevBtn.addEventListener('click', () => scrollByCard(track, -1));
  nextBtn.addEventListener('click', () => scrollByCard(track, 1));
  const refresh = () => updateState(block, track, prevBtn, nextBtn, progress);
  track.addEventListener('scroll', refresh, { passive: true });
  window.addEventListener('resize', refresh);
  requestAnimationFrame(refresh);
}
