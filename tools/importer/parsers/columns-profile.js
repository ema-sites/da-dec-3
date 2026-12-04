/* eslint-disable */
/* global WebImporter */

/**
 * Parser: columns-profile
 * Sources (page-templates.json instances[]):
 *   - `#main > .o-insights-carousel`  intro (title, description, CTA) + slider of `.m-article-card`s
 *   - `#main > .m-sign-post`  image + rich text (heading, text, button). `--reverse` (text left,
 *     image right) is the default layout; plain sign-posts (image left) get the `image-left`
 *     option. A teal per-section button colour (inline <style> `.aNNN .a-button`) adds `cyan`.
 *   - `#main > .o-services`  intro (title, description) beside stacked `.m-icon-card` service
 *     cards (icon, name, list) -> `services` option. The card "Read more" is a link-less,
 *     mobile-only span on no-link cards and is dropped.
 *   - `#main > .m-profile-body`  quote + profile text (facts table, paragraphs, image)
 *   - `body > .article-teasers-refreshed`  legacy related-articles list (`li.article`: linked
 *     image + "Read more" button, `.article-title`, `.article-text` and any further `.article-content > p`
 *     text such as author lines) -> empty intro + one row per card
 *   - `#latestJobs .o-careers__content > div > div:has(> .o-careers__head)`  careers heading +
 *     location picker label (the <select> itself is interactive and is not authorable)
 * Block shape (blocks/columns-profile/README.md):
 *   row 1: cell 1 = intro (heading, text, CTA link); extra cells in row 1 are one card each;
 *   each further row = one card: image cell + body cell (category/date, title, author, link).
 * Slick clones are skipped and duplicate cards dropped. Nested source tables (profile facts)
 * become "Label: value" paragraphs so the block cell holds no nested table.
 */

const BLOCK = 'columns-profile';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

const clean = (t) => (t || '').replace(/[\s ]+/g, ' ').trim();

const TYPES = [
  { type: 'insights', sel: '.o-insights-carousel' },
  { type: 'signpost', sel: '.m-sign-post' },
  { type: 'services', sel: '.o-services' },
  { type: 'profile', sel: '.m-profile-body' },
  { type: 'teasers', sel: '.article-teasers-refreshed' },
];

function careersHeadContainer(el) {
  if (el.querySelector(':scope > .o-careers__head')) return el;
  const head = el.closest('.o-careers__head');
  if (head) return head.parentElement;
  return null;
}

function findContainers(element) {
  for (const { type, sel } of TYPES) {
    const up = element.closest(sel);
    if (up) return [{ type, el: up }];
  }
  const ch = careersHeadContainer(element);
  if (ch) return [{ type: 'careers', el: ch }];
  const found = [];
  TYPES.forEach(({ type, sel }) => {
    element.querySelectorAll(sel).forEach((el) => found.push({ type, el }));
  });
  element.querySelectorAll('.o-careers__head').forEach((h) => found.push({ type: 'careers', el: h.parentElement }));
  return found.filter((f) => !found.some((o) => o !== f && o.el.contains(f.el)));
}

function para(document, text) {
  const p = document.createElement('p');
  p.textContent = text;
  return p;
}

function linkP(document, href, text) {
  const p = document.createElement('p');
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text || href;
  p.append(a);
  return p;
}

function heading(document, text, level = 'h2') {
  const h = document.createElement(level);
  h.textContent = text;
  return h;
}

function imgFrom(document, img) {
  if (!img) return null;
  const src = img.getAttribute('src') || img.getAttribute('data-src') || '';
  if (!src || src.startsWith('data:')) return null;
  const i = document.createElement('img');
  i.src = src;
  i.alt = img.getAttribute('alt') || '';
  return i;
}

/** rich text children -> clean block nodes (tables flattened to paragraphs) */
function richNodes(document, root) {
  const out = [];
  if (!root) return out;
  [...root.childNodes].forEach((n) => {
    if (n.nodeType === 3) {
      if (clean(n.textContent)) out.push(para(document, clean(n.textContent)));
      return;
    }
    if (n.nodeType !== 1 || /^(BR|STYLE|SCRIPT|SVG)$/i.test(n.tagName)) return;
    if (n.tagName === 'TABLE') {
      n.querySelectorAll('tr').forEach((tr) => {
        const tds = [...tr.children].map((td) => clean(td.textContent)).filter(Boolean);
        if (!tds.length) return;
        const p = document.createElement('p');
        if (tds.length > 1) {
          const s = document.createElement('strong');
          s.textContent = tds[0];
          p.append(s, `: ${tds.slice(1).join(' ')}`);
        } else p.textContent = tds[0];
        out.push(p);
      });
      return;
    }
    if (n.tagName === 'A') {
      if (clean(n.textContent)) out.push(linkP(document, n.getAttribute('href'), clean(n.textContent)));
      return;
    }
    if (n.tagName === 'DIV') {
      out.push(...richNodes(document, n));
      return;
    }
    if (!clean(n.textContent) && !n.querySelector('img')) return;
    const imgs = n.querySelectorAll('img');
    if (imgs.length && !clean(n.textContent)) {
      imgs.forEach((img) => {
        const i = imgFrom(document, img);
        if (i) {
          const p = document.createElement('p');
          p.append(i);
          out.push(p);
        }
      });
      return;
    }
    out.push(n);
  });
  return out;
}

function cardRow(document, card) {
  const link = card.querySelector('a[href]');
  const href = link ? link.getAttribute('href') : '';
  const image = imgFrom(document, card.querySelector('img'));
  const body = [];
  const tag = clean((card.querySelector('.m-article-card__tag') || {}).textContent);
  const date = clean((card.querySelector('time, .m-article-card__date') || {}).textContent);
  const eyebrow = [tag, date].filter(Boolean).join(' | ');
  if (eyebrow) body.push(para(document, eyebrow));
  const title = clean((card.querySelector('.m-article-card__title, h1, h2, h3, h4') || {}).textContent);
  if (title) body.push(heading(document, title, 'h3'));
  const desc = card.querySelector('.m-article-card__desc');
  if (desc) {
    const ps = [...desc.querySelectorAll('p')].map((p) => clean(p.textContent)).filter(Boolean);
    (ps.length ? ps : [clean(desc.textContent)].filter(Boolean)).forEach((t) => body.push(para(document, t)));
  }
  const author = clean((card.querySelector('.a-author__name') || {}).textContent);
  if (author) {
    const label = clean((card.querySelector('.a-author__label') || {}).textContent);
    body.push(para(document, [label, author].filter(Boolean).join(' ')));
  }
  if (href) {
    const btn = card.querySelector('.m-article-card__footer .a-button, .a-button');
    body.push(linkP(document, href, (btn && clean(btn.textContent)) || title));
  }
  const time = clean((card.querySelector('.m-article-card__time') || {}).textContent);
  if (time) body.push(para(document, time));
  return { key: `${href}|${title}`, row: [image ? [image] : '', body.length ? body : ''], empty: !image && !body.length };
}

function parseInsights(document, el) {
  const intro = [];
  const left = el.querySelector('.o-insights-carousel__left') || el;
  const title = clean((left.querySelector('.o-insights-carousel__title, h1, h2, h3') || {}).textContent);
  if (title) intro.push(heading(document, title));
  const desc = left.querySelector('.o-insights-carousel__desc');
  if (desc) intro.push(...richNodes(document, desc));
  left.querySelectorAll(':scope > a[href], .o-insights-carousel__btn a[href]').forEach((a) => {
    if (clean(a.textContent)) intro.push(linkP(document, a.getAttribute('href'), clean(a.textContent)));
  });

  const rows = [[intro.length ? intro : '']];
  const seen = new Set();
  [...el.querySelectorAll('.m-article-card')]
    .filter((c) => !c.closest('.slick-cloned'))
    .forEach((card) => {
      const { key, row, empty } = cardRow(document, card);
      if (empty || seen.has(key)) return;
      seen.add(key);
      rows.push(row);
    });
  return rows;
}

function hexToRgb(v) {
  if (!v) return null;
  const s = v.trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3})$/);
  if (m) return m[1].split('').map((c) => parseInt(c + c, 16));
  m = s.match(/^#([0-9a-f]{6})/);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  return m ? [m[1], m[2], m[3]].map(Number) : null;
}

/** Per-section `.aNNN .a-button { background }` colour from the page's inline <style>s. */
function buttonColor(document, section) {
  const key = (String(section.className).match(/\ba\d+\b/) || [])[0];
  if (!key) return null;
  let color = null;
  document.querySelectorAll('style').forEach((st) => {
    if (color) return;
    const t = st.textContent || '';
    const i = t.search(new RegExp(`\\.${key}\\s+\\.a-button\\s*\\{`));
    if (i < 0) return;
    const m = t.slice(i, i + 300).match(/background(?:-color)?\s*:\s*([^;}]*)[;}]/);
    if (m && m[1].trim()) color = m[1].trim();
  });
  return color;
}

function signpostOptions(document, el) {
  const options = [];
  if (!el.classList.contains('m-sign-post--reverse')) options.push('image-left');
  const rgb = hexToRgb(buttonColor(document, el));
  if (rgb) {
    const [r, g, b] = rgb;
    if (r < 40 && g > 70 && b > 70 && Math.abs(g - b) < 40) options.push('cyan');
  }
  return options;
}

function parseServices(document, el) {
  const intro = [];
  const left = el.querySelector('.o-services__left') || el;
  const title = clean((left.querySelector('.o-services__title, h1, h2, h3') || {}).textContent);
  if (title) intro.push(heading(document, title));
  const desc = left.querySelector('.o-services__desc');
  if (desc) intro.push(...richNodes(document, desc));
  left.querySelectorAll('a[href]').forEach((a) => {
    if (clean(a.textContent)) intro.push(linkP(document, a.getAttribute('href'), clean(a.textContent)));
  });

  const rows = [[intro.length ? intro : '']];
  const right = el.querySelector('.o-services__right') || el;
  right.querySelectorAll('.m-icon-card').forEach((card) => {
    const icon = imgFrom(document, card.querySelector('img'));
    const body = [];
    const name = clean((card.querySelector('.m-icon-card__name, h2, h3, h4') || {}).textContent);
    if (name) body.push(heading(document, name, 'h3'));
    const label = card.querySelector('.m-icon-card__label');
    if (label) body.push(...richNodes(document, label));
    // linked cards: the whole card (or its button) is the link
    const link = card.closest('a[href]') || card.querySelector('a[href]');
    if (link) {
      const btn = card.querySelector('.a-button');
      body.push(linkP(document, link.getAttribute('href'), clean(btn && btn.textContent) || name));
    }
    if (!icon && !body.length) return;
    rows.push([icon ? [icon] : '', body.length ? body : '']);
  });
  return rows;
}

function parseSignpost(document, el) {
  const rte = el.querySelector('.m-sign-post__rte') || el;
  const intro = [];
  [...rte.children].forEach((c) => {
    if (/^H[1-6]$/.test(c.tagName)) {
      if (clean(c.textContent)) intro.push(heading(document, clean(c.textContent)));
    } else if (c.tagName === 'A') {
      if (clean(c.textContent)) intro.push(linkP(document, c.getAttribute('href'), clean(c.textContent)));
    } else intro.push(...richNodes(document, (() => { const d = document.createElement('div'); d.append(c.cloneNode(true)); return d; })()));
  });
  const img = imgFrom(document, el.querySelector('.m-sign-post__image, img'));
  const row = [intro.length ? intro : ''];
  if (img) row.push([img]);
  return [row];
}

function parseProfile(document, el) {
  const intro = [];
  const quote = el.querySelector('blockquote, .m-profile-body__quote');
  if (quote) {
    const content = quote.querySelector('.m-profile-body__quote-content') || quote;
    const bq = document.createElement('blockquote');
    richNodes(document, content).forEach((n) => bq.append(n));
    if (clean(bq.textContent)) intro.push(bq);
  }
  const text = el.querySelector('.m-profile-body__text');
  const body = richNodes(document, text);
  const row = [intro.length ? intro : ''];
  if (body.length) row.push(body);
  return [row];
}

function parseTeasers(document, el) {
  const intro = [];
  const head = el.querySelector('.article-teasers-heading');
  const title = head && [...head.children].find((c) => /^H[1-6]$/.test(c.tagName));
  if (title && clean(title.textContent)) intro.push(heading(document, clean(title.textContent)));
  const rows = [[intro.length ? intro : '']];
  const seen = new Set();
  el.querySelectorAll('li.article, .article').forEach((card) => {
    if (card.parentElement.closest('.article')) return;
    const link = card.querySelector('a[href]');
    const href = link ? link.getAttribute('href') : '';
    const image = imgFrom(document, card.querySelector('img'));
    const body = [];
    const t = clean((card.querySelector('.article-title, h2, h3, h4') || {}).textContent);
    if (t) body.push(heading(document, t, 'h3'));
    // `.article-text` plus any further text paragraphs of the card (e.g. legacy journal author lines)
    card.querySelectorAll('.article-text, .article-content > p').forEach((p) => {
      const txt = clean(p.textContent);
      if (txt) body.push(para(document, txt));
    });
    if (href) {
      const btn = card.querySelector('button, .a-button');
      body.push(linkP(document, href, clean(btn && btn.textContent) || t || href));
    }
    const key = `${href}|${t}`;
    if ((!image && !body.length) || seen.has(key)) return;
    seen.add(key);
    rows.push([image ? [image] : '', body.length ? body : '']);
  });
  return rows;
}

function parseCareers(document, el) {
  const head = el.querySelector('.o-careers__head') || el;
  const intro = [];
  const title = clean((head.querySelector('.o-careers__title, h1, h2, h3') || {}).textContent);
  if (title) intro.push(heading(document, title));
  const label = clean((head.querySelector('label, .a-select__label') || {}).textContent);
  if (label) intro.push(para(document, label));
  return [[intro.length ? intro : '']];
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach(({ type, el }) => {
    if (!el || done.has(el)) return;
    done.add(el);

    let cells = [];
    let options = [];
    if (type === 'insights') cells = parseInsights(document, el);
    else if (type === 'signpost') {
      cells = parseSignpost(document, el);
      options = signpostOptions(document, el);
    } else if (type === 'services') {
      cells = parseServices(document, el);
      options = ['services'];
    }
    else if (type === 'profile') cells = parseProfile(document, el);
    else if (type === 'teasers') cells = parseTeasers(document, el);
    else cells = parseCareers(document, el);

    if (!cells.length || cells.every((r) => r.every((c) => c === ''))) return;
    const name = options.length ? `${BLOCK} (${options.join(', ')})` : BLOCK;
    const block = WebImporter.Blocks.createBlock(document, { name, cells });
    el.replaceWith(block);
  });
}
