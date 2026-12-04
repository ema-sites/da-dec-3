/*
 * Video Player block
 * Ambient (muted, looping, autoplaying) or click-to-play video from a link.
 * Authored rows (all optional except the video link):
 *   - a cell with a link to an .mp4 / YouTube / Vimeo URL -> the video
 *   - a cell with a picture -> poster (ambient) or click-to-play placeholder (with "controls")
 *   - any other text/heading cell -> overlay copy shown over the video
 * Options (from block classes; unknown tokens ignored):
 *   - ambient-boxed: ambient video constrained to a centered box
 *   - light: light colour scheme hook
 *   - controls: direct video files render a native player (poster + controls);
 *     YouTube/Vimeo show a placeholder + play button and play with controls on click
 * Without "controls", the video plays ambiently (muted, looped, no controls) when in view,
 * unless the user prefers reduced motion.
 */
import { createOptimizedPicture } from '../../scripts/aem.js';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function sourceType(href) {
  // direct video files (incl. Vimeo progressive_redirect .mp4 URLs) play in a <video>
  const { pathname } = new URL(href, window.location.href);
  if (/\.(mp4|webm|ogg)(\?|#|$)/i.test(pathname)) return 'video';
  if (/vimeo\.com/.test(href) && pathname.includes('/progressive_redirect/')) return 'video';
  if (/youtube\.com|youtu\.be/.test(href)) return 'youtube';
  if (/vimeo\.com/.test(href)) return 'vimeo';
  return 'video';
}

function iframeEmbed(url, type, ambient, autoplay) {
  let src;
  if (type === 'youtube') {
    const vid = url.hostname.includes('youtu.be')
      ? url.pathname.split('/')[1]
      : (url.searchParams.get('v') || url.pathname.split('/').pop());
    const params = new URLSearchParams({ rel: '0', playsinline: '1' });
    if (autoplay || ambient) params.set('autoplay', '1');
    if (ambient) {
      params.set('mute', '1');
      params.set('controls', '0');
      params.set('loop', '1');
      params.set('playlist', vid);
    }
    src = `https://www.youtube.com/embed/${encodeURIComponent(vid)}?${params}`;
  } else {
    const vid = url.pathname.split('/').filter(Boolean).pop();
    const params = new URLSearchParams();
    if (autoplay || ambient) params.set('autoplay', '1');
    if (ambient) {
      params.set('background', '1');
      params.set('muted', '1');
    }
    src = `https://player.vimeo.com/video/${encodeURIComponent(vid)}?${params}`;
  }
  const iframe = document.createElement('iframe');
  iframe.src = src;
  iframe.loading = 'lazy';
  iframe.title = type === 'youtube' ? 'Content from YouTube' : 'Content from Vimeo';
  iframe.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture; encrypted-media');
  iframe.setAttribute('allowfullscreen', '');
  return iframe;
}

function videoElement(href, ambient, autoplay, poster) {
  const video = document.createElement('video');
  video.setAttribute('playsinline', '');
  video.preload = 'metadata';
  if (poster) video.poster = poster;
  if (ambient) {
    video.muted = true;
    video.loop = true;
    video.setAttribute('muted', '');
    video.setAttribute('loop', '');
    video.setAttribute('aria-hidden', 'true');
  } else {
    video.controls = true;
  }
  if (autoplay || ambient) video.autoplay = true;
  const source = document.createElement('source');
  source.src = href;
  const ext = new URL(href, window.location.href).pathname.split('.').pop().toLowerCase();
  if (['mp4', 'webm', 'ogg'].includes(ext)) source.type = `video/${ext}`;
  video.append(source);
  return video;
}

function buildPlayer(href, ambient, autoplay, poster) {
  const type = sourceType(href);
  if (type === 'video') return videoElement(href, ambient, autoplay, poster);
  return iframeEmbed(new URL(href), type, ambient, autoplay);
}

export default function decorate(block) {
  const links = [...block.querySelectorAll('a[href]')];
  const videoPattern = /\.(mp4|webm|ogg|m3u8)(\?|$)|youtube\.com|youtu\.be|vimeo\.com/i;
  const link = links.find((a) => videoPattern.test(a.href)) || links[0];
  if (!link) return;
  const { href } = link;
  const withControls = block.classList.contains('controls');
  const ambient = !withControls && !prefersReducedMotion.matches;

  // option-less ambient video opening the page (source homepage .o-banner): full-bleed banner
  // that runs up under the header
  const section = block.closest('.section');
  const optionless = !['ambient-boxed', 'light', 'controls'].some((o) => block.classList.contains(o));
  if (optionless && section && !section.previousElementSibling) {
    block.classList.add('video-player-banner');
    section.classList.add('video-player-banner-section');
  }

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, true, [{ width: '2000' }]));
  });
  const poster = block.querySelector('picture');
  const posterImg = poster?.querySelector('img');
  const posterSrc = posterImg ? (posterImg.currentSrc || posterImg.src) : '';

  // remove the video link and poster from the authored content
  const linkParent = link.closest('p');
  link.remove();
  if (linkParent && !linkParent.textContent.trim() && !linkParent.querySelector('picture')) linkParent.remove();
  if (poster) {
    const posterParent = poster.closest('p');
    poster.remove();
    if (posterParent && !posterParent.textContent.trim()) posterParent.remove();
  }

  // whatever remains is overlay copy
  const overlay = document.createElement('div');
  overlay.className = 'video-player-overlay';
  block.querySelectorAll(':scope > div > div').forEach((cell) => {
    [...cell.childNodes].forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) return;
      overlay.append(node);
    });
  });

  const media = document.createElement('div');
  media.className = 'video-player-media';
  block.replaceChildren(media);
  if (overlay.textContent.trim()) block.append(overlay);
  block.dataset.embedLoaded = 'false';

  // click-to-play direct video files: native player with poster, as on the source teaser
  if (withControls && sourceType(href) === 'video') {
    const video = videoElement(href, false, false, posterSrc);
    video.muted = true;
    video.setAttribute('muted', '');
    media.append(video);
    block.dataset.embedLoaded = 'true';
    return;
  }

  if (poster && (withControls || !ambient)) {
    const placeholder = document.createElement('div');
    placeholder.className = 'video-player-placeholder';
    placeholder.append(poster);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'video-player-play';
    button.setAttribute('aria-label', 'Play video');
    placeholder.append(button);
    placeholder.addEventListener('click', () => {
      media.replaceChildren(buildPlayer(href, false, true, posterSrc));
      block.dataset.embedLoaded = 'true';
    }, { once: true });
    media.append(placeholder);
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer.disconnect();
    const player = buildPlayer(href, ambient, false, posterSrc);
    media.replaceChildren(player);
    if (player.tagName === 'VIDEO' && ambient) {
      player.addEventListener('canplay', () => {
        player.muted = true;
        player.play().catch(() => {});
      }, { once: true });
    }
    block.dataset.embedLoaded = 'true';
  });
  observer.observe(block);
}
