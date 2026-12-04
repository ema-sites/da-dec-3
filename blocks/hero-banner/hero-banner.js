import { createOptimizedPicture } from '../../scripts/aem.js';

const VIDEO_RE = /\.(mp4|webm|ogg|mov|m3u8)(\?|#|$)/i;

function findVideoLink(block) {
  return [...block.querySelectorAll('a[href]')].find((a) => VIDEO_RE.test(a.href));
}

function buildVideo(src, poster) {
  const video = document.createElement('video');
  video.muted = true;
  video.loop = true;
  video.autoplay = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  video.playsInline = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  if (poster) video.poster = poster;
  const source = document.createElement('source');
  source.src = src;
  video.append(source);
  return video;
}

/** A stat card paragraph: `<p><strong>1,300+</strong> Data Specialists</p>`. */
function isStat(el) {
  if (el.tagName !== 'P') return false;
  const strong = el.firstElementChild;
  return !!strong && strong.tagName === 'STRONG'
    && el.textContent.trim().startsWith(strong.textContent.trim());
}

/**
 * Topic hero (source `.o-banner`): title, lead, category intro, category tags (list) and
 * trailing stat cards. Splits the content into a main column and a stats column.
 * @param {Element} block
 * @param {Element} content
 * @returns {boolean} whether the content had the topic shape
 */
function decorateTopic(block, content) {
  const nodes = [...content.children];
  const stats = [];
  while (nodes.length && isStat(nodes[nodes.length - 1])) stats.unshift(nodes.pop());
  const tags = nodes.find((n) => n.tagName === 'UL');
  const nextWrapper = block.parentElement && block.parentElement.nextElementSibling;
  const hasSlider = !!nextWrapper && nextWrapper.classList.contains('carousel-cards-wrapper');
  if (!stats.length && !tags && !hasSlider) return false;

  block.classList.add('topic');
  const main = document.createElement('div');
  main.className = 'hero-banner-main';
  main.append(...nodes);
  const paras = nodes.filter((n) => n.tagName === 'P' && !n.classList.contains('button-wrapper'));
  paras.forEach((p) => p.classList.add('hero-banner-lead'));
  if (tags) {
    tags.classList.add('hero-banner-tags');
    const intro = tags.previousElementSibling;
    if (paras.length > 1 && intro && paras.includes(intro)) {
      intro.classList.replace('hero-banner-lead', 'hero-banner-intro');
    }
  }
  content.replaceChildren(main);
  if (stats.length) {
    const list = document.createElement('div');
    list.className = 'hero-banner-stats';
    stats.forEach((p) => {
      const card = document.createElement('div');
      card.className = 'hero-banner-stat';
      card.append(p);
      list.append(card);
    });
    content.append(list);
  }
  return true;
}

/**
 * Hero banner: full-width background image (or video) with an optional heading/intro.
 * Row 1: background picture or video link. Row 2 (optional): heading + text.
 * Options: boxed-title (title in a box), video (background video from a link).
 * Topic shape (adds `topic`): category tags list, trailing stat-card paragraphs or a
 * carousel-cards block right after the hero.
 * @param {Element} block
 */
export default function decorate(block) {
  const media = document.createElement('div');
  media.className = 'hero-banner-media';
  const content = document.createElement('div');
  content.className = 'hero-banner-content';

  const picture = block.querySelector('picture');
  const videoLink = findVideoLink(block);
  const wantsVideo = block.classList.contains('video') || !!videoLink;

  if (wantsVideo && videoLink) {
    const posterImg = picture ? picture.querySelector('img') : null;
    media.append(buildVideo(videoLink.href, posterImg ? posterImg.src : ''));
    const parent = videoLink.parentElement;
    videoLink.remove();
    if (parent && parent.tagName === 'P' && !parent.textContent.trim() && !parent.children.length) {
      parent.remove();
    }
    if (picture) picture.remove();
  } else if (picture) {
    const pictureParent = picture.parentElement;
    media.append(picture);
    if (pictureParent && pictureParent.tagName === 'P' && !pictureParent.textContent.trim() && !pictureParent.children.length) {
      pictureParent.remove();
    }
  }

  // everything else becomes the content area
  [...block.children].forEach((row) => {
    [...row.children].forEach((cell) => {
      content.append(...cell.childNodes);
    });
  });
  [...content.querySelectorAll('p')].forEach((p) => {
    if (!p.textContent.trim() && !p.children.length) p.remove();
  });

  // the source renders a standalone banner link as an outline button
  content.querySelectorAll('p > a[href]:not(.button)').forEach((a) => {
    const p = a.parentElement;
    if (a.querySelector('img') || p.textContent.trim() !== a.textContent.trim()) return;
    p.className = 'button-wrapper';
    a.className = 'button';
  });

  // quote look: the trailing paragraph after the quote is the author line
  if (block.classList.contains('quote')) {
    const paras = [...content.querySelectorAll('p')];
    if (paras.length > 1) paras[paras.length - 1].classList.add('hero-banner-quote-author');
  }

  if (!media.children.length) block.classList.add('no-image');

  media.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, true, [{ media: '(min-width: 900px)', width: '2000' }, { width: '900' }]));
  });
  media.querySelectorAll('img').forEach((img) => {
    img.loading = 'eager';
  });

  const children = [];
  if (media.children.length) children.push(media);
  if (content.textContent.trim() || content.children.length) {
    const topic = !['boxed-title', 'video', 'quote', 'image-cta'].some((c) => block.classList.contains(c))
      && decorateTopic(block, content);
    if (!topic && block.classList.contains('boxed-title')) {
      const box = document.createElement('div');
      box.className = 'hero-banner-box';
      box.append(...content.childNodes);
      content.append(box);
    }
    children.push(content);
  }
  block.replaceChildren(...children);
}
