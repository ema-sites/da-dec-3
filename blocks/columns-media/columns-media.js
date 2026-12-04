import { createOptimizedPicture } from '../../scripts/aem.js';

const VIDEO_RE = /youtube\.com|youtu\.be|vimeo\.com|\.mp4(\?|$)/i;

function getVideoSrc(href) {
  let url;
  try {
    url = new URL(href, window.location.href);
  } catch (e) {
    return null;
  }
  if (/youtu\.be$/i.test(url.hostname)) {
    const id = url.pathname.split('/').filter(Boolean)[0];
    return id ? { type: 'iframe', src: `https://www.youtube.com/embed/${encodeURIComponent(id)}?rel=0` } : null;
  }
  if (/youtube\.com$/i.test(url.hostname)) {
    const id = url.searchParams.get('v') || url.pathname.split('/embed/')[1]?.split('/')[0];
    return id ? { type: 'iframe', src: `https://www.youtube.com/embed/${encodeURIComponent(id)}?rel=0` } : null;
  }
  if (/vimeo\.com$/i.test(url.hostname)) {
    const id = url.pathname.split('/').filter(Boolean).pop();
    return id ? { type: 'iframe', src: `https://player.vimeo.com/video/${encodeURIComponent(id)}` } : null;
  }
  if (/\.mp4$/i.test(url.pathname)) return { type: 'video', src: url.href };
  return null;
}

function buildPlayer(video, autoplay) {
  const frame = document.createElement('div');
  frame.className = 'columns-media-video-frame';
  if (video.type === 'video') {
    const el = document.createElement('video');
    el.src = video.src;
    el.controls = true;
    el.playsInline = true;
    if (autoplay) el.autoplay = true;
    frame.append(el);
  } else {
    const iframe = document.createElement('iframe');
    const sep = video.src.includes('?') ? '&' : '?';
    iframe.src = autoplay ? `${video.src}${sep}autoplay=1` : video.src;
    iframe.title = 'Video';
    iframe.loading = 'lazy';
    iframe.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
    iframe.allowFullscreen = true;
    frame.append(iframe);
  }
  return frame;
}

function buildPlayIcon() {
  const NS = 'http://www.w3.org/2000/svg';
  const wrap = document.createElement('span');
  wrap.className = 'columns-media-video-play';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 448 512');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', 'M91.2 36.9c-12.4-6.8-27.4-6.5-39.6 .7S32 57.9 32 72l0 368c0 14.1 7.5 27.2 19.6 34.4s27.2 7.5 39.6 .7l336-184c12.8-7 20.8-20.5 20.8-35.1s-8-28.1-20.8-35.1l-336-184z');
  svg.append(path);
  wrap.append(svg);
  return wrap;
}

function decorateVideoCell(cell) {
  const link = [...cell.querySelectorAll('a[href]')].find((a) => VIDEO_RE.test(a.href));
  if (!link) return false;
  // Only treat the cell as media when the link is the cell's only meaningful text.
  const otherText = cell.textContent.replace(link.textContent, '').trim();
  if (otherText) return false;
  const video = getVideoSrc(link.href);
  if (!video) return false;

  const poster = cell.querySelector('picture');
  cell.textContent = '';
  cell.classList.add('columns-media-video-col');
  if (poster) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'columns-media-video-poster';
    button.setAttribute('aria-label', 'Play video');
    button.append(poster, buildPlayIcon());
    button.addEventListener('click', () => {
      button.replaceWith(buildPlayer(video, true));
    });
    cell.append(button);
  } else {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect();
        cell.append(buildPlayer(video, false));
      }
    });
    observer.observe(cell);
  }
  return true;
}

export default function decorate(block) {
  const firstRow = block.firstElementChild;
  const cols = firstRow ? [...firstRow.children] : [];
  block.classList.add(`columns-media-${cols.length}-cols`);

  [...block.children].forEach((row) => {
    [...row.children].forEach((col) => {
      if (decorateVideoCell(col)) return;
      const pic = col.querySelector('picture');
      if (pic && !col.textContent.trim()) {
        col.classList.add('columns-media-img-col');
      } else if (col.textContent.trim()) {
        col.classList.add('columns-media-text-col');
      }
    });
  });

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '900' }]));
  });
}
