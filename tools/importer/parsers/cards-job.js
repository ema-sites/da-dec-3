/* eslint-disable */
/* global WebImporter */

/**
 * Parser: cards-job
 * Sources (page-templates.json instances[]):
 *   - `#latestJobs .o-careers__grid`            job cards (`.m-job-card`); pageInstances pick single columns
 *   - `.m-quiz .m-feat-people`                  featured people (`.m-feat-people__person`)
 *   - `.o-insights .h-flex-grid`                insight listing (`.o-promo-banner__card` + `.m-article-card`)
 *   - `.o-promo-banner > .u-wrapper > .o-promo-banner__card`  single promo card
 *   - `.latest-careers__items`                  (light option) job list on legacy career pages
 *   - `.m-team .m-team__card-grid`              (team option) people cards: portrait, name, role,
 *                                               company, email; the heading/intro stay default content
 *   - `.esg-team-speakers .esg-team-speakers__card-grid`  (team option) legacy ESG/event speaker
 *                                               grids: `esg-team-speakers__*` BEM twin of `.m-team`
 *   - `.careers-search__jobs-list .careers-search__list`  (job-list option) legacy careers job search
 *                                               results (`.careers-search__list-item`: link-wrapped
 *                                               h3 title, "Location | Job ID n" line, "Apply now"
 *                                               button -> CTA link to the same job URL). The
 *                                               "n JOB(S) FOUND" heading stays default content;
 *                                               the LOAD MORE button (API paging) is dropped.
 * Block shape (blocks/cards-job/README.md): one row per card,
 *   cell 1 = title (linked heading), cell 2 = meta (image, tag/date, description, author, CTA, read time).
 * Every element inside a container that was already parsed is skipped (WeakSet per document).
 */

const BLOCK = 'cards-job';
const ROOTS = [
  '#latestJobs .o-careers__grid',
  '.o-careers__grid',
  '.o-insights .h-flex-grid',
  '.h-flex-grid',
  '.m-feat-people',
  '.latest-careers__items',
  '.o-promo-banner__card',
  '.m-team__card-grid',
  '.esg-team-speakers__card-grid',
  '.careers-search__list',
];
const ITEMS = '.m-job-card, .o-promo-banner__card, .m-article-card, .m-feat-people__person, .latest-careers__item, .m-team__card, .esg-team-speakers__card, .careers-search__list-item';
const DONE = new WeakMap();

function claimed(document) {
  if (!DONE.has(document)) DONE.set(document, new WeakSet());
  return DONE.get(document);
}

function safeClosest(el, sel) {
  try { return el.closest(sel); } catch (e) { return null; }
}

function findContainers(element) {
  for (const sel of ROOTS) {
    const up = safeClosest(element, sel);
    if (up) return [up];
  }
  // element is an ancestor of the block(s)
  for (const sel of ROOTS) {
    let found = [];
    try { found = [...element.querySelectorAll(sel)]; } catch (e) { found = []; }
    found = found.filter((f) => !found.some((o) => o !== f && o.contains(f)));
    if (found.length) return found;
  }
  return [element];
}

const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();

function textOf(root, sel) {
  const el = root.querySelector(sel);
  return el ? clean(el.textContent) : '';
}

function para(document, text, tag = 'p') {
  const p = document.createElement(tag);
  p.textContent = text;
  return p;
}

function linkPara(document, href, text) {
  const p = document.createElement('p');
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  p.append(a);
  return p;
}

function imageOf(document, root) {
  const img = root.querySelector('img');
  if (!img) return null;
  const src = img.getAttribute('src') || img.getAttribute('data-src') || '';
  if (!src || src.startsWith('data:')) return null;
  const i = document.createElement('img');
  i.src = src;
  i.alt = img.getAttribute('alt') || '';
  return i;
}

function titleCell(document, text, href) {
  if (!text) return '';
  const h = document.createElement('h3');
  if (href) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    h.append(a);
  } else {
    h.textContent = text;
  }
  return h;
}

function parseJobCard(document, card) {
  const link = card.querySelector('a[href]');
  const title = textOf(card, '.m-job-card__title, h1, h2, h3, h4') || clean(link && link.textContent);
  const loc = textOf(card, '.m-job-card__location');
  return [titleCell(document, title, link && link.getAttribute('href')), loc ? [para(document, loc)] : ''];
}

function parseLatestCareer(document, item) {
  const link = item.querySelector('a[href]');
  const title = textOf(item, 'h1, h2, h3, h4');
  const metaEl = item.querySelector('.latest-careers__content p, p');
  const meta = metaEl ? clean(metaEl.textContent) : '';
  return [titleCell(document, title, link && link.getAttribute('href')), meta ? [para(document, meta)] : ''];
}

function parseSearchResult(document, item) {
  const link = item.querySelector('a[href]');
  const href = link && link.getAttribute('href');
  const title = textOf(item, 'h1, h2, h3, h4');
  const meta = [];
  const metaText = textOf(item, '.left-content p, p');
  if (metaText) meta.push(para(document, metaText));
  const cta = textOf(item, '.right-content button, .right-content .btn-black, button');
  if (href && cta) meta.push(linkPara(document, href, cta));
  return [titleCell(document, title, href), meta.length ? meta : ''];
}

function parsePerson(document, person) {
  const name = textOf(person, '.m-feat-people__name, h1, h2, h3, h4');
  const meta = [];
  const img = imageOf(document, person);
  if (img) meta.push(img);
  const job = textOf(person, '.m-feat-people__job');
  if (job) meta.push(para(document, job));
  person.querySelectorAll('a[href]').forEach((a) => {
    const t = clean(a.textContent);
    if (t) meta.push(linkPara(document, a.getAttribute('href'), t));
  });
  return [titleCell(document, name), meta.length ? meta : ''];
}

function parseTeamCard(document, card, pfx = 'm-team') {
  const name = textOf(card, `.${pfx}__card-title, h1, h2, h3, h4`);
  const meta = [];
  const img = imageOf(document, card.querySelector(`.${pfx}__card-image`) || card);
  if (img) meta.push(img);
  [`.${pfx}__card-description`, `.${pfx}__card-company`].forEach((sel) => {
    const t = textOf(card, sel);
    if (t) meta.push(para(document, t));
  });
  card.querySelectorAll(`.${pfx}__card-content a[href]`).forEach((a) => {
    const t = clean(a.textContent);
    if (t) meta.push(linkPara(document, a.getAttribute('href'), t));
  });
  return [titleCell(document, name), meta.length ? meta : ''];
}

function parseArticleCard(document, card) {
  // promo cards carry an explicit CTA link; article cards are wrapped in one link
  const cta = card.querySelector('.o-promo-banner__btn a[href], .m-article-card__footer a[href]');
  const wrapLink = card.querySelector('a.m-article-card__link[href]') || (card.tagName === 'A' ? card : null);
  const href = (cta && cta.getAttribute('href')) || (wrapLink && wrapLink.getAttribute('href')) || '';
  const title = textOf(card, '.o-promo-banner__card-title, .m-article-card__title, h1, h2, h3, h4');

  const meta = [];
  const img = imageOf(document, card);
  if (img) meta.push(img);
  const tag = textOf(card, '.o-promo-banner__tag, .m-article-card__tag');
  const date = textOf(card, 'time');
  const tagLine = [tag, date].filter(Boolean).join(' | ');
  if (tagLine) meta.push(para(document, tagLine));
  const descEl = card.querySelector('.o-promo-banner__desc, .m-article-card__desc');
  if (descEl) {
    const ps = [...descEl.querySelectorAll('p')].map((p) => clean(p.textContent)).filter(Boolean);
    (ps.length ? ps : [clean(descEl.textContent)].filter(Boolean)).forEach((t) => meta.push(para(document, t)));
  }
  const authorLabel = textOf(card, '.a-author__label');
  const authorName = textOf(card, '.a-author__name');
  if (authorName) meta.push(para(document, [authorLabel, authorName].filter(Boolean).join(' ')));
  const ctaText = cta ? clean(cta.textContent) : textOf(card, '.m-article-card__footer .a-button');
  if (href && ctaText) meta.push(linkPara(document, href, ctaText));
  const time = textOf(card, '.o-promo-banner__time, .m-article-card__time');
  if (time) meta.push(para(document, time));

  return [titleCell(document, title, href), meta.length ? meta : ''];
}

function parseItem(document, item) {
  if (item.matches('.m-job-card')) return parseJobCard(document, item);
  if (item.matches('.latest-careers__item')) return parseLatestCareer(document, item);
  if (item.matches('.careers-search__list-item')) return parseSearchResult(document, item);
  if (item.matches('.m-feat-people__person')) return parsePerson(document, item);
  if (item.matches('.m-team__card')) return parseTeamCard(document, item);
  if (item.matches('.esg-team-speakers__card')) return parseTeamCard(document, item, 'esg-team-speakers');
  return parseArticleCard(document, item);
}

export default function parse(element, { document }) {
  const done = claimed(document);
  findContainers(element).forEach((container) => {
    if (done.has(container)) return;
    done.add(container);

    let items = container.matches(ITEMS) ? [container] : [...container.querySelectorAll(ITEMS)];
    items = items.filter((it) => !items.some((o) => o !== it && o.contains(it)));
    if (!items.length) return;

    const cells = [];
    items.forEach((item) => {
      const row = parseItem(document, item);
      if (!row[0] && !row[1]) return;
      cells.push(row);
    });
    if (!cells.length) return;

    const light = container.matches('.latest-careers__items') || !!safeClosest(container, '.latest-careers');
    const team = container.matches('.m-team__card-grid, .esg-team-speakers__card-grid');
    const jobList = container.matches('.careers-search__list');
    let name = BLOCK;
    if (jobList) name = `${BLOCK} (job-list)`;
    else if (light) name = `${BLOCK} (light)`;
    else if (team) name = `${BLOCK} (team)`;
    const block = WebImporter.Blocks.createBlock(document, {
      name,
      cells,
    });
    if (jobList) {
      const results = safeClosest(container, '.careers-search__jobs-list');
      if (results) results.querySelectorAll('.careers-search__load-more').forEach((b) => b.remove());
    }
    container.replaceWith(block);
  });
}
