/* eslint-disable */
/* global WebImporter */

/**
 * capco.com insights listing metadata (beforeTransform, on the source DOM before any rewrite).
 *
 * For article pages under /perspectives/capco-perspectives/ (not the listing page itself) this
 * stashes the page's listing data on payload.params.capcoMeta; the generated import script merges
 * it into the page Metadata block (next to Title / Description / Image), so the EDS query index
 * (migration-work/perspectives/query.yaml) can expose it to the insights-listing block.
 *
 * Source of truth: tools/importer/data/perspectives-listing.js, generated from a crawl of
 * https://www.capco.com/Perspectives/Capco-perspectives (every page, all 16 topic filters) by
 * migration-work/perspectives/crawl/build-data.cjs. Pages the listing does not show fall back to
 * the article's own byline (.m-date-author list on the new design, .insights-intro-date-lists on
 * legacy pages) for Author / dates, and get no Listing Order (the block hides them by default).
 *
 * Metadata rows (empty values are left out):
 *   Topics               topic labels, comma-separated (labels may contain commas: use Topic Values)
 *   Topic Values         topic filter values (the source `topic` URL parameter), comma-separated
 *   Tag                  the card's display tag (one; may be a label that is not a filter topic)
 *   Publication Date     YYYY-MM-DD, parsed from the shown date (the source time[datetime] is a placeholder)
 *   Display Date         the date as the listing shows it ("02 Dec 2026")
 *   Author               the card's author names
 *   Listing Title        the card title (differs from the page title on ~30% of pages)
 *   Listing Description  the card description
 *   Listing Image        the card image URL (absolute capco.com URL)
 *   Read Time            "10 minutes read"
 *   Listing Order        1-based position in the unfiltered listing (= the source sort order)
 */
import LISTING, { TOPICS } from '../data/perspectives-listing.js';

const SECTION = '/perspectives/capco-perspectives/';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const LABELS = Object.fromEntries(TOPICS.map(({ value, label }) => [value, label]));

const clean = (t) => (t || '').replace(/[\s ]+/g, ' ').trim();

/** Same as WebImporter.FileUtils.sanitizeFilename (helix-importer). */
function sanitizeFilename(name) {
  let decoded = name;
  try { decoded = decodeURIComponent(name); } catch (e) { /* keep raw */ }
  return decoded.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Document path of a source URL, as the import script derives it; capco.com's /en prefix is dropped. */
export function listingPath(url) {
  let pathname = '';
  try { pathname = new URL(url).pathname; } catch (e) { return ''; }
  const raw = pathname.replace(/\/+$/, '').replace(/\.html?$/i, '').replace(/^\/en(?=\/)/i, '');
  const extension = raw.split('.').pop();
  const base = extension !== raw ? raw.substring(0, raw.lastIndexOf('.')) : raw;
  let out = '';
  base.split('/').forEach((p) => { if (p !== '') out += `/${sanitizeFilename(p)}`; });
  if (extension !== raw) out += `.${extension}`;
  return out;
}

/** "02 December 2026" | "Published: 13 June 2024" | "02 Dec 2026" → { iso, display } */
export function parseDate(text) {
  const m = clean(text).replace(/^published:?\s*/i, '').match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?,?\s+(\d{4})$/i);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
  if (month < 0) return null;
  const day = m[1].padStart(2, '0');
  const mon = MONTHS[month];
  return {
    iso: `${m[3]}-${String(month + 1).padStart(2, '0')}-${day}`,
    display: `${day} ${mon[0].toUpperCase()}${mon.slice(1)} ${m[3]}`,
  };
}

function byline(document) {
  const text = (sel) => clean((document.querySelector(sel) || {}).textContent);
  const author = text('.m-date-author__list-item--author') || text('.insights-intro-date-lists-author');
  const date = parseDate(text('.m-date-author__list-item--date') || text('.insights-intro-date-lists-date'));
  if (author || date) return { author, date };
  // capco-content.js (an earlier transformer) turns the byline list into one paragraph,
  // "Author names | 02 December 2026", inside the same .m-date-author / .insights-intro-date box
  const split = (el) => clean(el.textContent).split(/\s+\|\s+/).map(clean).filter(Boolean);
  const candidates = [...document.querySelectorAll('.m-date-author .u-wrapper > p, .m-date-author > p, .insights-intro-date > p')]
    .filter((el) => clean(el.textContent))
    // in the legacy intro box only a "… | <date>" paragraph is the byline
    .filter((el) => el.closest('.m-date-author') || split(el).some((part) => parseDate(part)));
  if (!candidates.length) return { author: '', date: null };
  const parts = split(candidates[0]);
  const dateIndex = parts.findIndex((part) => parseDate(part));
  return {
    author: parts.filter((_, i) => i !== dateIndex).join(' | '),
    date: dateIndex >= 0 ? parseDate(parts[dateIndex]) : null,
  };
}

export function listingMeta(url, document) {
  const path = listingPath(url);
  if (!path.startsWith(SECTION) || path.length <= SECTION.length) return null;
  const entry = LISTING[path];
  const own = document && !entry ? byline(document) : { author: '', date: null };
  const meta = {};
  if (entry) {
    meta.Topics = (entry.topics || []).map((v) => LABELS[v] || v).join(', ');
    meta['Topic Values'] = (entry.topics || []).join(', ');
    meta.Tag = entry.tag || '';
    // listed pages: what the listing card shows (an empty author stays empty, as on the source)
    meta['Publication Date'] = entry.dateIso || '';
    meta['Display Date'] = entry.date || '';
    meta.Author = entry.authors || '';
    meta['Listing Title'] = entry.title || '';
    meta['Listing Description'] = entry.description || '';
    meta['Listing Image'] = entry.image || '';
    meta['Read Time'] = entry.readTime || '';
    meta['Listing Order'] = entry.order ? String(entry.order) : '';
  } else {
    meta['Publication Date'] = (own.date && own.date.iso) || '';
    meta['Display Date'] = (own.date && own.date.display) || '';
    meta.Author = own.author || '';
  }
  Object.keys(meta).forEach((k) => { if (!meta[k]) delete meta[k]; });
  return Object.keys(meta).length ? meta : null;
}

export default function transform(hookName, element, payload) {
  if (hookName !== 'beforeTransform') return;
  const params = payload && payload.params;
  // computed once, on the first (source DOM) call, so later rewrites cannot change it
  if (!params || params.capcoMeta !== undefined) return;
  const document = (payload && payload.document) || (element && element.ownerDocument);
  params.capcoMeta = listingMeta(params.originalURL || payload.url, document);
}
