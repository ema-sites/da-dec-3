import { createOptimizedPicture } from '../../scripts/aem.js';

const VIDEO_RE = /\.(mp4|webm|ogg|mov|m3u8)(\?|#|$)/i;

function isEmptyParagraph(el) {
  return el && el.tagName === 'P' && !el.textContent.trim() && !el.children.length;
}

function isBackgroundRow(row) {
  if (row.querySelector('h1, h2, h3, h4, h5, h6')) return false;
  const text = row.textContent.trim();
  const videoLink = [...row.querySelectorAll('a[href]')].find((a) => VIDEO_RE.test(a.href));
  if (videoLink) return text === videoLink.textContent.trim();
  return !!row.querySelector('picture') && !text;
}

function buildBackground(row) {
  const media = document.createElement('div');
  media.className = 'hero-topic-background';
  const videoLink = [...row.querySelectorAll('a[href]')].find((a) => VIDEO_RE.test(a.href));
  const picture = row.querySelector('picture');
  if (videoLink) {
    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.autoplay = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('aria-hidden', 'true');
    const posterImg = picture ? picture.querySelector('img') : null;
    if (posterImg) video.poster = posterImg.src;
    const source = document.createElement('source');
    source.src = videoLink.href;
    video.append(source);
    media.append(video);
  } else if (picture) {
    media.append(picture);
  }
  return media;
}

function buildContent(row) {
  const content = document.createElement('div');
  content.className = 'hero-topic-content';
  [...row.children].forEach((cell) => content.append(...cell.childNodes));
  [...content.querySelectorAll('p')].forEach((p) => { if (isEmptyParagraph(p)) p.remove(); });
  // first text paragraph is the lead, the following ones the (desktop-only) intro
  [...content.querySelectorAll('p')]
    .filter((p) => !p.closest('li') && p.textContent.trim())
    .forEach((p, i) => p.classList.add(i ? 'hero-topic-intro' : 'hero-topic-lead'));
  // topic tag links: any list of links becomes a tag list
  content.querySelectorAll('ul, ol').forEach((list) => {
    const items = [...list.children];
    if (items.length && items.every((li) => li.querySelector('a'))) list.classList.add('hero-topic-tags');
  });
  return content;
}

function buildSlide(row, index) {
  const slide = document.createElement('li');
  slide.className = 'hero-topic-slide';
  slide.dataset.index = index;
  [...row.children].forEach((cell) => {
    if (!cell.textContent.trim() && !cell.querySelector('picture')) return;
    const onlyPicture = cell.querySelector('picture') && !cell.textContent.trim();
    cell.className = onlyPicture ? 'hero-topic-slide-image' : 'hero-topic-slide-body';
    slide.append(cell);
  });
  // a picture inside the body (single-cell author input) moves to its own image area
  const body = slide.querySelector('.hero-topic-slide-body');
  if (body && !slide.querySelector('.hero-topic-slide-image')) {
    const pic = body.querySelector('picture');
    if (pic) {
      const image = document.createElement('div');
      image.className = 'hero-topic-slide-image';
      const parent = pic.parentElement;
      image.append(pic);
      if (isEmptyParagraph(parent)) parent.remove();
      slide.prepend(image);
    }
  }
  return slide;
}

function showSlide(block, index) {
  const slides = block.querySelectorAll('.hero-topic-slide');
  if (!slides.length) return;
  const target = (index + slides.length) % slides.length;
  slides.forEach((slide, i) => {
    slide.setAttribute('aria-hidden', i === target ? 'false' : 'true');
    slide.classList.toggle('active', i === target);
    slide.querySelectorAll('a, button').forEach((el) => {
      if (i === target) el.removeAttribute('tabindex');
      else el.setAttribute('tabindex', '-1');
    });
  });
  block.querySelectorAll('.hero-topic-dots button').forEach((dot, i) => {
    dot.setAttribute('aria-current', i === target ? 'true' : 'false');
  });
  block.dataset.activeSlide = target;
}

/**
 * Hero topic: background media, topic intro (heading, text, tag links) and a
 * featured-content carousel.
 * Row 1 (optional): background video link or picture.
 * Next row: heading, intro text and a list of topic links.
 * Remaining rows: featured cards (image | title, text, link), shown as a carousel.
 * @param {Element} block
 */
export default function decorate(block) {
  const rows = [...block.children];
  let background;
  let content;
  const slides = [];

  rows.forEach((row) => {
    if (!background && !content && isBackgroundRow(row)) {
      background = buildBackground(row);
    } else if (!content) {
      content = buildContent(row);
    } else if (row.textContent.trim() || row.querySelector('picture')) {
      slides.push(buildSlide(row, slides.length));
    }
  });

  const inner = document.createElement('div');
  inner.className = 'hero-topic-inner';
  if (content) inner.append(content);

  if (slides.length) {
    const carousel = document.createElement('div');
    carousel.className = 'hero-topic-carousel';
    carousel.setAttribute('role', 'region');
    carousel.setAttribute('aria-roledescription', 'carousel');
    const list = document.createElement('ul');
    list.className = 'hero-topic-slides';
    list.append(...slides);
    carousel.append(list);
    if (slides.length > 1) {
      const dots = document.createElement('div');
      dots.className = 'hero-topic-dots';
      slides.forEach((_, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.setAttribute('aria-label', `Show slide ${i + 1} of ${slides.length}`);
        dot.addEventListener('click', () => showSlide(block, i));
        dots.append(dot);
      });
      carousel.append(dots);
    }
    inner.append(carousel);
    block.classList.add('has-carousel');
  }

  block.replaceChildren(...(background ? [background, inner] : [inner]));
  if (slides.length) showSlide(block, 0);

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    const isBackground = !!img.closest('.hero-topic-background');
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, isBackground, isBackground ? [{ media: '(min-width: 900px)', width: '2000' }, { width: '900' }] : [{ width: '750' }]));
  });
}
