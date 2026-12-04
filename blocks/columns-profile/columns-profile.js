import { createOptimizedPicture } from '../../scripts/aem.js';

function isEmpty(el) {
  return !el.textContent.trim() && !el.querySelector('picture, img, video, iframe');
}

/* A paragraph whose whole text is one link (standalone call-to-action). */
function isLinkOnly(p) {
  const links = p.querySelectorAll('a[href]');
  return links.length === 1 && links[0].textContent.trim() === p.textContent.trim();
}

/* Source cards are one big link; a click anywhere on a single-link card follows that link. */
function linkWholeCard(card) {
  const link = card.querySelector('a[href]');
  card.addEventListener('click', (e) => {
    if (e.target.closest('a, button') || window.getSelection()?.toString()) return;
    link.click();
  });
}

/* Split a plain-text paragraph ("Tag | Date") into styled spans. */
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

/* Tag card body parts: eyebrow, title, author, call-to-action, reading time, summary. */
function decorateBody(body) {
  const heading = body.querySelector('h1, h2, h3, h4, h5, h6');
  if (heading) {
    heading.classList.add('columns-profile-card-title');
    const prev = heading.previousElementSibling;
    if (prev && prev.tagName === 'P' && !prev.querySelector('a')) {
      prev.classList.add('columns-profile-card-eyebrow');
      splitParts(prev, /\s+\|\s+/, ['columns-profile-card-tag', 'columns-profile-card-date']);
    }
  }

  const footerParts = [];
  body.querySelectorAll('p').forEach((p) => {
    const list = p.closest('ul, ol');
    if (p.classList.contains('columns-profile-card-eyebrow') || (list && body.contains(list))) return;
    const text = p.textContent.trim();
    if (!text && !p.querySelector('picture, img')) return;
    if (isLinkOnly(p)) {
      p.classList.add('columns-profile-card-cta');
      footerParts.push(p);
    } else if (/^\d+\s+minutes?\s+read$/i.test(text)) {
      p.classList.add('columns-profile-card-time');
      footerParts.push(p);
    } else if (/^author:/i.test(text)) {
      p.classList.add('columns-profile-card-author');
      if (!p.children.length) {
        const label = document.createElement('span');
        label.className = 'columns-profile-card-author-label';
        label.textContent = 'Author:';
        const name = document.createElement('span');
        name.className = 'columns-profile-card-author-name';
        name.textContent = text.replace(/^author:\s*/i, '');
        p.replaceChildren(label, name);
      }
    } else {
      p.classList.add('columns-profile-card-desc');
    }
  });
  if (!footerParts.length) return;
  const footer = document.createElement('div');
  footer.className = 'columns-profile-card-footer';
  const isCta = (p) => p.classList.contains('columns-profile-card-cta');
  footer.append(...footerParts.filter(isCta), ...footerParts.filter((p) => !isCta(p)));
  body.append(footer);
}

function buildCard(cells) {
  const card = document.createElement('li');
  card.className = 'columns-profile-card';
  cells.forEach((cell) => {
    if (isEmpty(cell)) return;
    const onlyPicture = cell.querySelector('picture, img') && !cell.textContent.trim();
    cell.className = onlyPicture ? 'columns-profile-card-image' : 'columns-profile-card-body';
    card.append(cell);
  });
  // A single cell holding picture + text: split the leading picture out.
  if (!card.querySelector('.columns-profile-card-image')) {
    const body = card.querySelector('.columns-profile-card-body');
    const pic = body?.querySelector('picture');
    if (pic) {
      const imageWrap = document.createElement('div');
      imageWrap.className = 'columns-profile-card-image';
      const holder = pic.parentElement !== body && !pic.parentElement.textContent.trim()
        ? pic.parentElement : pic;
      imageWrap.append(pic);
      if (holder !== pic) holder.remove();
      card.prepend(imageWrap);
    }
  }
  const body = card.querySelector('.columns-profile-card-body');
  if (body) decorateBody(body);
  if (!body) card.classList.add('columns-profile-card-media');
  if (card.querySelectorAll('a[href]').length === 1) {
    card.classList.add('columns-profile-card-linked');
    linkWholeCard(card);
  }
  return card;
}

/* Legacy teaser (no-intro grid): date above the title, Read more laid over the image. */
function decorateTeaser(card) {
  const body = card.querySelector('.columns-profile-card-body');
  const heading = body?.querySelector('.columns-profile-card-title');
  const date = [...(body?.querySelectorAll('.columns-profile-card-desc') || [])]
    .find((p) => /^\d{1,2}\s+\S+\s+\d{4}$/.test(p.textContent.trim()));
  if (date && heading) {
    date.classList.replace('columns-profile-card-desc', 'columns-profile-card-dateline');
    heading.before(date);
  }
  const image = card.querySelector('.columns-profile-card-image');
  const cta = body?.querySelector('.columns-profile-card-cta');
  if (image && cta) {
    const footer = cta.closest('.columns-profile-card-footer');
    image.append(cta);
    if (footer && !footer.children.length) footer.remove();
  }
}

/* One card per click; like the source slider (slick, infinite) it wraps around at either end. */
function scrollTrack(track, dir) {
  const card = track.querySelector('.columns-profile-card');
  if (!card) return;
  const max = track.scrollWidth - track.clientWidth;
  const pos = track.scrollLeft;
  if (dir > 0 && pos >= max - 1) {
    track.scrollTo({ left: 0, behavior: 'smooth' });
    return;
  }
  if (dir < 0 && pos <= 1) {
    track.scrollTo({ left: max, behavior: 'smooth' });
    return;
  }
  const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
  track.scrollBy({ left: dir * (card.offsetWidth + gap), behavior: 'smooth' });
}

/* Progress line (.m-slider__progress): fills from the left as the slider advances, empty at
   the first slide, full at the last. */
function updateState(block, track, progress) {
  const max = track.scrollWidth - track.clientWidth;
  const ratio = max > 0 ? Math.min(Math.max(track.scrollLeft / max, 0), 1) : 0;
  progress.style.setProperty('--columns-profile-progress-size', `${ratio * 100}%`);
  block.classList.toggle('columns-profile-scrollable', max > 1);
}

export default function decorate(block) {
  const allRows = [...block.children];
  // an empty first row means no intro: every further row is a teaser card (legacy teaser grid)
  const noIntro = allRows.length > 1 && isEmpty(allRows[0]);
  const rows = allRows.filter((row) => !isEmpty(row));
  if (!rows.length) return;

  const [firstRow, ...restRows] = noIntro ? [null, ...rows] : rows;
  const firstCells = firstRow ? [...firstRow.children] : [];
  const introCell = firstCells.shift();

  const intro = document.createElement('div');
  intro.className = 'columns-profile-intro';
  if (introCell) {
    while (introCell.firstChild) intro.append(introCell.firstChild);
  }
  intro.querySelectorAll('p').forEach((p) => {
    const list = p.closest('ul, ol');
    if (list && intro.contains(list)) return;
    if (isLinkOnly(p)) p.classList.add('columns-profile-cta');
    else if (p.textContent.trim()) p.classList.add('columns-profile-desc');
  });

  const track = document.createElement('ul');
  track.className = 'columns-profile-cards';
  // Extra cells in the first row are one card each.
  firstCells.forEach((cell) => {
    if (!isEmpty(cell)) track.append(buildCard([cell]));
  });
  // Every further row is one card (image cell + body cell, in any order).
  restRows.forEach((row) => {
    const card = buildCard([...row.children]);
    if (card.children.length) track.append(card);
  });

  const cardsCol = document.createElement('div');
  cardsCol.className = 'columns-profile-cards-col';
  cardsCol.append(track);

  // services: cards stack in a column beside the intro; no-intro teasers wrap in a grid.
  // Neither gets slider controls.
  if (noIntro) {
    block.classList.add('columns-profile-no-intro');
    track.querySelectorAll('.columns-profile-card').forEach(decorateTeaser);
  }
  const stacked = noIntro || block.classList.contains('services');
  if (track.children.length > 1 && !stacked) {
    block.classList.add('columns-profile-carousel');
    block.setAttribute('role', 'region');
    block.setAttribute('aria-roledescription', 'Carousel');
    const controls = document.createElement('div');
    controls.className = 'columns-profile-controls';
    const progress = document.createElement('div');
    progress.className = 'columns-profile-progress';
    progress.setAttribute('aria-hidden', 'true');
    const nav = document.createElement('div');
    nav.className = 'columns-profile-nav';
    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'columns-profile-prev';
    prev.setAttribute('aria-label', 'Previous');
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'columns-profile-next';
    next.setAttribute('aria-label', 'Next');
    prev.addEventListener('click', () => scrollTrack(track, -1));
    next.addEventListener('click', () => scrollTrack(track, 1));
    nav.append(prev, next);
    controls.append(progress, nav);
    cardsCol.append(controls);

    const refresh = () => updateState(block, track, progress);
    track.addEventListener('scroll', refresh, { passive: true });
    // re-measure whenever the track gets laid out or resized (body may be hidden at decorate time)
    new ResizeObserver(refresh).observe(track);
  }

  const children = [];
  if (!isEmpty(intro)) children.push(intro);
  if (track.children.length) children.push(cardsCol);
  block.replaceChildren(...children);
  if (!track.children.length) block.classList.add('columns-profile-intro-only');
  if (track.children.length === 1) block.classList.add('columns-profile-single');

  // section spacing of the source components: insights slider (.o-insights-carousel) and
  // services (.o-services) sections pad 100px on desktop; an intro-only block sharing its
  // section with job cards is the careers head (.o-careers: big sans title, 120px padding)
  const section = block.closest('.section');
  if (section && !noIntro && (track.children.length > 1)) {
    section.classList.add('columns-profile-section');
  }
  if (section && !track.children.length && section.querySelector('.cards-job, .fragment')) {
    block.classList.add('columns-profile-careers');
    section.classList.add('columns-profile-careers-section');
  }

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
}
