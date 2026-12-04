/*
 * Embed Video block: YouTube / Vimeo / MP4 video with optional heading
 * and optional poster image (click-to-play).
 * Option `experience`: full-bleed interactive embed (Ceros / Framer).
 */
import { createOptimizedPicture, loadScript } from '../../scripts/aem.js';

const EXPERIENCE_MOBILE = window.matchMedia('(width < 600px)');
const CEROS_EVENT_PREFIX = 'ceros-embedded-viewport:';
const CEROS_SCROLL_PROXY = 'https://view.ceros.com/scroll-proxy.min.js';

const toRatio = (value) => {
  const ratio = parseFloat(value);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
};

// same padding format the Ceros scroll proxy writes, so both agree on the height
const toPadding = (ratio) => `${(100 / ratio).toFixed(2)}%`;

function readExperienceConfig(block) {
  const config = {};
  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (cells.length < 2) return;
    const key = cells[0].textContent.trim().toLowerCase().replace(/\s+/g, ' ');
    if (key) config[key] = cells[1].textContent.trim();
  });
  return config;
}

/*
 * Experience: row 1 = embed URL; optional rows "Aspect ratio" / "Mobile aspect ratio"
 * (width / height). With a ratio the frame height is width / ratio (mobile ratio
 * below 600px, or the variant reported by the Ceros player); without one it fills
 * the viewport below the header.
 */
function decorateExperience(block) {
  const link = block.querySelector('a[href]');
  const config = readExperienceConfig(block);
  block.textContent = '';
  if (!link) return;

  let url;
  try {
    url = new URL(link.href, window.location.href);
  } catch (e) {
    return;
  }

  const isCeros = /(^|\.)ceros\.com$/i.test(url.hostname);
  const ratio = toRatio(config['aspect ratio']);
  const mobileRatio = toRatio(config['mobile aspect ratio']) || ratio;

  const frame = document.createElement('div');
  frame.className = 'embed-video-experience';
  block.append(frame);

  const iframe = document.createElement('iframe');
  iframe.title = config.title || document.title || `Content from ${url.hostname}`;
  iframe.loading = 'lazy';
  iframe.allow = 'autoplay; fullscreen; clipboard-write; encrypted-media; picture-in-picture';
  if (isCeros) {
    iframe.className = 'ceros-experience';
    iframe.setAttribute('scrolling', 'no');
  }

  if (ratio) {
    frame.classList.add('embed-video-experience-ratio');
    frame.dataset.aspectratio = ratio;
    frame.dataset.mobileAspectratio = mobileRatio;
    let playerVariant = null;
    const applyRatio = () => {
      let current = EXPERIENCE_MOBILE.matches ? mobileRatio : ratio;
      if (playerVariant) current = playerVariant === 'mobile' ? mobileRatio : ratio;
      frame.style.paddingBottom = toPadding(current);
    };
    applyRatio();
    EXPERIENCE_MOBILE.addEventListener('change', applyRatio);
    if (isCeros) {
      // the Ceros player reports which layout variant it shows; follow it once known
      window.addEventListener('message', (event) => {
        if (event.source !== iframe.contentWindow || typeof event.data !== 'string') return;
        let data;
        try {
          data = JSON.parse(event.data);
        } catch (e) {
          return;
        }
        if (data && data.event === `${CEROS_EVENT_PREFIX}variant-detection` && data.variant) {
          playerVariant = data.variant;
          applyRatio();
        }
      });
    }
  }

  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer.disconnect();
    // scroll proxy relays page scroll / viewport to the Ceros player (scroll-triggered content)
    if (isCeros) loadScript(CEROS_SCROLL_PROXY).catch(() => {});
    iframe.src = url.href;
    frame.append(iframe);
  }, { rootMargin: '200px 0px' });
  observer.observe(frame);
}

function youtubeSrc(url, autoplay) {
  let vid = url.searchParams.get('v');
  if (/youtu\.be$/i.test(url.hostname)) [, vid] = url.pathname.split('/');
  if (!vid && url.pathname.includes('/embed/')) [vid] = url.pathname.split('/embed/')[1].split('/');
  if (!vid && url.pathname.includes('/shorts/')) [vid] = url.pathname.split('/shorts/')[1].split('/');
  if (!vid) return null;
  const params = new URLSearchParams({ rel: '0' });
  if (autoplay) {
    params.set('autoplay', '1');
    params.set('mute', '1');
  }
  return `https://www.youtube.com/embed/${encodeURIComponent(vid)}?${params}`;
}

function vimeoSrc(url, autoplay) {
  const id = url.pathname.split('/').filter(Boolean).pop();
  if (!id) return null;
  return `https://player.vimeo.com/video/${encodeURIComponent(id)}${autoplay ? '?muted=1&autoplay=1' : ''}`;
}

function buildPlayer(link, autoplay) {
  let url;
  try {
    url = new URL(link, window.location.href);
  } catch (e) {
    return null;
  }
  const frame = document.createElement('div');
  frame.className = 'embed-video-frame';

  if (/\.(mp4|webm)$/i.test(url.pathname)) {
    const video = document.createElement('video');
    video.src = url.href;
    video.controls = true;
    video.playsInline = true;
    if (autoplay) {
      video.autoplay = true;
      video.muted = true;
    }
    frame.append(video);
    return frame;
  }

  let src = url.href;
  let title = `Content from ${url.hostname}`;
  if (/youtube\.com$|youtu\.be$|youtube-nocookie\.com$/i.test(url.hostname)) {
    src = youtubeSrc(url, autoplay) || src;
    title = 'Content from YouTube';
  } else if (/vimeo\.com$/i.test(url.hostname)) {
    src = vimeoSrc(url, autoplay) || src;
    title = 'Content from Vimeo';
  }
  const iframe = document.createElement('iframe');
  iframe.src = src;
  iframe.title = title;
  iframe.loading = 'lazy';
  iframe.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
  iframe.allowFullscreen = true;
  frame.append(iframe);
  return frame;
}

function lazyLoad(stage, link) {
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer.disconnect();
    const player = buildPlayer(link, false);
    if (player) stage.replaceChildren(player);
  });
  observer.observe(stage);
}

export default function decorate(block) {
  if (block.classList.contains('experience')) {
    decorateExperience(block);
    return;
  }

  const links = [...new Set([...block.querySelectorAll('a[href]')].map((a) => a.href))];
  const link = links[0];
  const heading = block.querySelector('h1, h2, h3, h4, h5, h6');
  const placeholder = block.querySelector('picture');

  block.textContent = '';
  if (heading) {
    heading.classList.add('embed-video-title');
    block.append(heading);
  }

  if (!link) {
    // No video URL authored: show the poster (if any) so the block isn't empty.
    if (placeholder) block.append(placeholder);
    return;
  }

  if (links.length > 1 && !placeholder) {
    // One cell per video: render every video in a responsive list (pairs from 900px).
    const list = document.createElement('div');
    list.className = 'embed-video-list';
    links.forEach((href) => {
      const item = document.createElement('div');
      item.className = 'embed-video-stage';
      list.append(item);
      lazyLoad(item, href);
    });
    block.append(list);
    return;
  }

  const stage = document.createElement('div');
  stage.className = 'embed-video-stage';
  block.append(stage);

  const load = (autoplay) => {
    if (block.classList.contains('embed-video-is-loaded')) return;
    const player = buildPlayer(link, autoplay);
    if (!player) return;
    stage.replaceChildren(player);
    block.classList.add('embed-video-is-loaded');
  };

  if (placeholder) {
    const poster = document.createElement('button');
    poster.type = 'button';
    poster.className = 'embed-video-placeholder';
    poster.setAttribute('aria-label', 'Play video');
    poster.append(placeholder);
    poster.querySelectorAll('picture > img').forEach((img) => {
      const url = new URL(img.src, window.location.href);
      if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
      img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '1200' }]));
    });
    const play = document.createElement('span');
    play.className = 'embed-video-play';
    poster.append(play);
    poster.addEventListener('click', () => load(true));
    stage.append(poster);
  } else {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect();
        load(false);
      }
    });
    observer.observe(block);
  }
}
