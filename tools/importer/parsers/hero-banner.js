/* eslint-disable */
/* global WebImporter */

/**
 * Parser: hero-banner  (options: video, boxed-title)
 * Sources (page-templates.json instances[]):
 *   - `#main > .o-small-banner` / `body > .o-small-banner`  mobile + desktop <img> (or <video>),
 *     `.o-small-banner__title` h1, optional `.o-small-banner__desc`, optional button links
 *   - `body > .c-hero-slider-container`  legacy slider (first slide image, h1, `.text-cta`)
 *   - builder.io alumni hero (first `.builder-column` section): CSS background image + texts
 *   - `body > .o-banner` (no video)  `:scope > img` background, `.o-banner__left` h1, text,
 *     category intro, `.o-banner__flex` category tags (a list; linked tags keep their link) and
 *     `.o-banner__right` stat cards (`.m-icon-card--banner`). A `.o-banner__campaign` slider of
 *     featured `.m-card`s becomes a `carousel-cards` block right after the hero.
 *   - `div.slider-item`  legacy Vue slider slide (served either as raw <ee-placeholder><slider>
 *     markup or Vue-rendered divs depending on the client; the custom <slider>,
 *     <ee-*> and <bg-image> wrappers do not survive the importer's DOM copy, so the slide div is
 *     the target): `bg-image[desktop-src]`, else the Vue-rendered <img>/background, and `.title`
 *   - `body > .c-highlight-hero`  legacy event highlight hero: lazy <img> (data-src) + `__title` h1
 *   - `.image-with-cta` (option `image-cta`)  legacy closing CTA banner: `.image-with-cta-inner`
 *     background photo (light overlay), `.section-header .title` + `.big-title`, `a.btn-big` button
 *   - `.parallax-image` (option `quote`)  legacy parallax photo with a `blockquote` (quote + author span)
 *   - pageInstances that select `#main` or `#main > div`: the banner inside is used, never `#main`
 * Block shape (blocks/hero-banner/README.md):
 *   row 1 = background picture, or poster + link to .mp4/.webm video
 *   row 2 (optional) = heading + intro text (+ CTA links)
 * Variant: `video` when the banner plays a video; `boxed-title` for `.hero-slider` banners;
 *   `image-cta` for `.image-with-cta`; `quote` for `.parallax-image`.
 */

const BLOCK = 'hero-banner';
const ROOTS = '.o-small-banner, .c-hero-slider-container, .hero-slider, .o-banner, div.slider-item, .c-highlight-hero, .image-with-cta, .parallax-image';
const ORIGIN = 'https://www.capco.com';
const BUILDER_ORIGIN = 'https://alumni.capco.com';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/[\s ﻿]+/g, ' ').trim();

function absolute(url, builder) {
  if (!url) return '';
  if (url.startsWith('//')) return `https:${url}`;
  if (url.startsWith('/')) return `${builder && !url.startsWith('/-/media') ? BUILDER_ORIGIN : ORIGIN}${url}`;
  return url;
}

function findContainers(element) {
  const up = element.closest(ROOTS);
  if (up) return [up.closest('.c-hero-slider-container') || up];
  const down = [...element.querySelectorAll(ROOTS)].filter((d) => !d.parentElement.closest(ROOTS));
  if (down.length) return [down[0]];
  return [element];
}

function makeImg(document, src, alt) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt || '';
  return img;
}

function bgUrl(el) {
  const style = (el && el.getAttribute('style')) || '';
  const m = style.match(/background-image\s*:\s*url\(\s*(?:&quot;|["'])?([^"')]*?)(?:&quot;|["'])?\s*\)/i);
  const u = m ? m[1].replace(/&quot;/g, '').trim() : '';
  return u && !u.startsWith('data:') ? u : '';
}

function mediaRow(document, container, builder) {
  const out = [];
  if (container.matches('.o-banner')) {
    const img = container.querySelector(':scope > img, :scope > picture img');
    if (img && img.getAttribute('src')) out.push(makeImg(document, absolute(img.getAttribute('src')), img.getAttribute('alt')));
    return { cell: out, video: false };
  }
  if (container.matches('div.slider-item')) {
    const bg = container.querySelector('bg-image[desktop-src], bg-image[tablet-src], bg-image[mobile-src]');
    let src = bg && (bg.getAttribute('desktop-src') || bg.getAttribute('tablet-src') || bg.getAttribute('mobile-src'));
    if (!src) {
      const img = [...container.querySelectorAll('img[src]')].find((i) => !/^data:|^$/.test(i.getAttribute('src')) && !i.closest('.container'));
      src = img ? img.getAttribute('src') : '';
    }
    if (!src) {
      const bgEl = [container, ...container.querySelectorAll('[style*="background-image"]')].find((e) => bgUrl(e));
      src = bgEl ? bgUrl(bgEl) : '';
    }
    if (src) out.push(makeImg(document, absolute(src), ''));
    return { cell: out, video: false };
  }
  if (container.matches('.image-with-cta, .parallax-image')) {
    // Vue <bg-image desktop-src> (raw markup) or the rendered inline background / <img src>
    const bg = container.querySelector('bg-image[desktop-src], bg-image[tablet-src], bg-image[mobile-src]');
    const src = bg && (bg.getAttribute('desktop-src') || bg.getAttribute('tablet-src') || bg.getAttribute('mobile-src'));
    if (src) {
      out.push(makeImg(document, absolute(src), ''));
      return { cell: out, video: false };
    }
  }
  const video = container.querySelector('video');
  if (video) {
    const source = video.querySelector('source[src]');
    const src = (source && source.getAttribute('src')) || video.getAttribute('src') || '';
    const poster = video.getAttribute('poster');
    if (poster) out.push(makeImg(document, absolute(poster), ''));
    if (src) {
      const p = document.createElement('p');
      const a = document.createElement('a');
      a.href = absolute(src);
      a.textContent = absolute(src);
      p.append(a);
      out.push(p);
    }
    return { cell: out, video: !!src };
  }
  const imgs = [...container.querySelectorAll('img')].filter((i) => {
    const s = i.getAttribute('src') || i.getAttribute('data-src') || '';
    return s && !s.startsWith('data:') && !i.closest('.o-small-banner__content, .c-hero-slider__content, .c-highlight-hero__content, [data-testid="builder-component-text"]');
  });
  const img = imgs.find((i) => i.classList.contains('is-desktop')) || imgs[imgs.length - 1];
  if (img) {
    out.push(makeImg(document, absolute(img.getAttribute('src') || img.getAttribute('data-src'), builder), img.getAttribute('alt')));
    return { cell: out, video: false };
  }
  const bgEl = [container, ...container.querySelectorAll('[style*="background-image"]')].find((e) => bgUrl(e));
  if (bgEl) out.push(makeImg(document, absolute(bgUrl(bgEl), builder), ''));
  return { cell: out, video: false };
}

function oBannerContent(document, container) {
  const out = [];
  const left = container.querySelector('.o-banner__left') || container;
  const title = clean((left.querySelector('.o-banner__title, h1, h2') || {}).textContent);
  if (title) {
    const h = document.createElement('h1');
    h.textContent = title;
    out.push(h);
  }
  left.querySelectorAll('.o-banner__text, .o-banner__cat-intro').forEach((n) => {
    const ps = [...n.querySelectorAll('p')].map((p) => clean(p.textContent)).filter(Boolean);
    (n.tagName === 'P' || !ps.length ? [clean(n.textContent)] : ps).filter(Boolean).forEach((t) => {
      const p = document.createElement('p');
      p.textContent = t;
      out.push(p);
    });
  });
  const tags = [...left.querySelectorAll('.o-banner__flex a, .o-banner__flex .a-category')]
    .filter((a, i, all) => all.indexOf(a) === i && clean(a.textContent));
  if (tags.length) {
    const ul = document.createElement('ul');
    tags.forEach((a) => {
      const li = document.createElement('li');
      const href = a.getAttribute('href');
      if (href) {
        const link = document.createElement('a');
        link.href = absolute(href);
        link.textContent = clean(a.textContent);
        li.append(link);
      } else li.textContent = clean(a.textContent);
      ul.append(li);
    });
    out.push(ul);
  }
  container.querySelectorAll('.o-banner__right .m-icon-card').forEach((card) => {
    const name = clean((card.querySelector('.m-icon-card__name') || {}).textContent);
    const label = clean((card.querySelector('.m-icon-card__label') || {}).textContent);
    if (!name && !label) return;
    const p = document.createElement('p');
    if (name) {
      const strong = document.createElement('strong');
      strong.textContent = name;
      p.append(strong);
    }
    if (label) p.append(name ? ` ${label}` : label);
    out.push(p);
  });
  return out;
}

/** `.o-banner__campaign` featured cards -> carousel-cards block (slick clones and duplicates skipped). */
function campaignBlock(document, container) {
  const campaign = container.querySelector('.o-banner__campaign');
  if (!campaign) return null;
  const seen = new Set();
  const rows = [];
  [...campaign.querySelectorAll('.m-card')].filter((c) => !c.closest('.slick-cloned')).forEach((card) => {
    const link = card.querySelector('a[href]') || card.closest('a[href]');
    const href = link ? absolute(link.getAttribute('href')) : '';
    const title = clean((card.querySelector('.m-card__title, h2, h3') || {}).textContent);
    const key = `${href}|${title}`;
    if (seen.has(key)) return;
    seen.add(key);
    const img = card.querySelector('img');
    const imgCell = img && img.getAttribute('src') ? [makeImg(document, absolute(img.getAttribute('src')), img.getAttribute('alt'))] : '';
    const body = [];
    const eyebrow = [clean((card.querySelector('.m-card__tag') || {}).textContent), clean((card.querySelector('time, .m-card__date') || {}).textContent)].filter(Boolean).join(' | ');
    if (eyebrow) { const p = document.createElement('p'); p.textContent = eyebrow; body.push(p); }
    if (title) { const h = document.createElement('h3'); h.textContent = title; body.push(h); }
    const desc = card.querySelector('.m-card__desc');
    if (desc) {
      const ps = [...desc.querySelectorAll('p')].map((p) => clean(p.textContent)).filter(Boolean);
      (ps.length ? ps : [clean(desc.textContent)]).filter(Boolean).forEach((t) => { const p = document.createElement('p'); p.textContent = t; body.push(p); });
    }
    const time = clean((card.querySelector('.m-card__time') || {}).textContent);
    if (time) { const p = document.createElement('p'); p.textContent = time; body.push(p); }
    if (href) {
      const p = document.createElement('p');
      const a = document.createElement('a');
      a.href = href;
      a.textContent = clean((card.querySelector('.m-card__btn') || {}).textContent) || title || href;
      p.append(a);
      body.push(p);
    }
    if (!imgCell && !body.length) return;
    rows.push([imgCell, body.length ? body : '']);
  });
  if (!rows.length) return null;
  return WebImporter.Blocks.createBlock(document, { name: 'carousel-cards', cells: rows });
}

function contentRow(document, container, builder) {
  const out = [];
  if (container.matches('.o-banner')) return oBannerContent(document, container);
  if (container.matches('div.slider-item')) {
    container.querySelectorAll('.container .title, .container h1, .container h2').forEach((n) => {
      const t = clean(n.textContent);
      if (!t || out.length) return;
      const h = document.createElement('h1');
      h.textContent = t;
      out.push(h);
    });
    return out;
  }
  if (container.matches('.parallax-image')) {
    // blockquote: quote <p>(s) + author (a <span> in the source; the import DOM can hold it as bare text)
    container.querySelectorAll('blockquote').forEach((bq) => {
      [...bq.childNodes].forEach((n) => {
        const t = clean(n.textContent);
        if (!t || (n.nodeType !== 1 && n.nodeType !== 3)) return;
        const p = document.createElement('p');
        p.textContent = t;
        out.push(p);
      });
    });
    if (out.length) return out;
  }
  const content = container.querySelector('.o-small-banner__wrap, .o-small-banner__content, .c-hero-slider__content, .hero-slider__content, .c-highlight-hero__content, .image-with-cta .container, .parallax-image-text');
  if (content) {
    content.querySelectorAll('h1, h2, h3, .o-small-banner__desc, p, a[href], blockquote > span').forEach((n) => {
      if (n.parentElement.closest('p, h1, h2, h3, .o-small-banner__desc')) return;
      const t = clean(n.textContent);
      if (!t) return;
      // a banner description with several paragraphs (date/authors line + intro) keeps them apart
      const descParas = n.classList && n.classList.contains('o-small-banner__desc')
        ? [...n.querySelectorAll(':scope > p')].map((x) => clean(x.textContent)).filter(Boolean) : [];
      if (descParas.length > 1) {
        descParas.forEach((dt) => { const p = document.createElement('p'); p.textContent = dt; out.push(p); });
        return;
      }
      if (/^H[1-3]$/.test(n.tagName)) {
        const h = document.createElement(out.some((o) => o.tagName === 'H1') ? 'h2' : 'h1');
        h.textContent = t;
        out.push(h);
      } else if (n.tagName === 'A') {
        const p = document.createElement('p');
        const a = document.createElement('a');
        a.href = absolute(n.getAttribute('href'), builder);
        a.textContent = t;
        p.append(a);
        out.push(p);
      } else if (n.tagName === 'P' && n.querySelector('a')) {
        out.push(n);
      } else {
        const p = document.createElement('p');
        p.textContent = t;
        out.push(p);
      }
    });
    return out;
  }
  // builder.io hero: text components, the one with role=heading becomes the h1
  container.querySelectorAll('[data-testid="builder-component-text"]').forEach((comp) => {
    const isHeading = !!comp.querySelector('[role="heading"]');
    const paras = [...comp.querySelectorAll('p, h1, h2, h3')].map((p) => clean(p.textContent)).filter(Boolean);
    paras.forEach((t, i) => {
      const el = document.createElement(isHeading && i === 0 && !out.some((o) => o.tagName === 'H1') ? 'h1' : 'p');
      el.textContent = t;
      out.push(el);
    });
  });
  return out;
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    // never replace the whole page wrapper
    if (container.matches('main, #main, body')) return;
    done.add(container);

    // an o-banner that plays a video is the video-player block's
    if (container.matches('.o-banner') && container.querySelector(':scope > video')) return;
    const builder = !!container.querySelector('.builder-column, [data-testid^="builder-component"]');
    const { cell: media, video } = mediaRow(document, container, builder);
    const text = contentRow(document, container, builder);
    if (!media.length && !text.length) return;

    const cells = [[media.length ? media : '']];
    if (text.length) cells.push([text]);

    let variant = null;
    if (video) variant = 'video';
    else if (container.matches('.hero-slider') || container.querySelector('.hero-slider')) variant = 'boxed-title';
    else if (container.matches('.image-with-cta')) variant = 'image-cta';
    else if (container.matches('.parallax-image')) variant = 'quote';

    const block = WebImporter.Blocks.createBlock(document, {
      name: variant ? `${BLOCK} (${variant})` : BLOCK,
      cells,
    });
    const campaign = container.matches('.o-banner') ? campaignBlock(document, container) : null;
    if (campaign) container.replaceWith(block, campaign);
    else container.replaceWith(block);
  });
}
