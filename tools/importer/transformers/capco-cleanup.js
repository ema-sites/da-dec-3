/* eslint-disable */
/* global WebImporter */

/**
 * capco.com cleanup transformer.
 *
 * beforeTransform (catalog removals only; the catalog page.html still holds header/footer):
 *   1. Replay payload.template.pageCleanup for this page (matched by pageKey, like pageInstances):
 *      each selector in order, removing its element; a selector matching none or several elements
 *      is skipped.
 *   2. Apply the catalog cleanup.rules[] (data/catalog-cleanup.js, generated from
 *      migration-work/catalog-template.json) that were NOT already handled on this page, removing
 *      their matches outside `main`.
 *
 * afterTransform (site chrome): header, footer, credits bar, skip link, font-measurement div,
 * cookie/consent banners, stray body > span/br, scripts/styles/noscript/link, tracking iframes,
 * tracking attributes. HTML comments are never removed (XWalk field hints).
 */
import CATALOG_CLEANUP from '../data/catalog-cleanup.js';

// catalog/.pages/_global/header.json and footer.json
const HEADER_SELECTOR = 'header.o-header-v2';
const FOOTER_SELECTOR = 'footer.o-footer';

const TRACKING_IFRAME = /googletagmanager|google-analytics|doubleclick|facebook\.com\/tr|hubspot|hs-analytics|hsforms\.net\/.*(track|analytics)|linkedin\.com\/(px|insight)|bat\.bing|demdex|omtrdc|adsrvr|cookielaw|onetrust|hotjar|clarity\.ms/i;
const TRACKING_ATTRS = ['data-gtm', 'data-gtm-event', 'data-ga', 'data-analytics', 'data-track', 'data-tracking', 'data-component', 'onclick', 'onload'];

function pageKey(u) {
  try {
    const { origin, pathname } = new URL(u);
    return `${origin}${pathname.replace(/\/$/, '')}`;
  } catch (e) {
    return u;
  }
}

function pageUrlOf(payload, document) {
  const fromPayload = payload && ((payload.params && payload.params.originalURL) || payload.url);
  if (fromPayload) return fromPayload;
  const href = document && document.location && document.location.href;
  return href && /^https?:/.test(href) ? href : '';
}

function selectAll(root, selector) {
  try { return [...root.querySelectorAll(selector)]; } catch (e) { return []; }
}

function findMain(document) {
  return document.querySelector('main, #main, [role="main"]');
}

/** Removal guard for rule matches when the page has no <main>: keep anything that looks like content. */
function looksLikeContent(el) {
  if (el.matches && el.matches('[id*="onetrust"], [class*="onetrust"], [class*="optanon"]')) return false;
  if (el.querySelector('h1, h2, h3, h4, h5, h6, img, picture, video, table, form')) return true;
  return (el.textContent || '').replace(/\s+/g, ' ').trim().length > 200;
}

/**
 * The catalog's popup heuristic `body [class*="overlay"]` also hits capco CONTENT whose class merely
 * contains "overlay": the legacy video hero title (`.hero-background-video > .text-overlay` h1), the
 * `.promo-overlay` intro-with-image banner and the `.spot-with-text.overlay` spot cards. Keep such an
 * element when it carries authored content: a non-empty heading, a text link, or real copy. Hover
 * decorations (`span.spot-image-overlay` "Read more"), empty `.text-overlay` shells and the
 * `.overlay-video` poster layer have none and are still removed. Real popups (onetrust, header
 * search overlay) are matched by id/class first and never kept.
 */
function isOverlayContent(el) {
  if (!el.matches || !el.matches('[class*="overlay"]')) return false;
  if (el.matches('[id*="onetrust"], [class*="onetrust"], [class*="optanon"], .o-header-v2__overlay, [role="dialog"], [aria-modal="true"], dialog')) return false;
  const text = (n) => (n.textContent || '').replace(/[\s ]+/g, ' ').trim();
  if ([...el.querySelectorAll('h1, h2, h3, h4, h5, h6')].some((h) => text(h))) return true;
  if ([...el.querySelectorAll('a[href]')].some((a) => text(a).length > 12)) return true;
  return text(el).length > 80;
}

function replayPageCleanup(document, template, key) {
  const pageCleanup = (template && template.pageCleanup) || {};
  const entry = Object.entries(pageCleanup).find(([u]) => pageKey(u) === key);
  if (!entry) return;
  entry[1].forEach((selector) => {
    const found = selectAll(document, selector);
    if (found.length === 1 && !isOverlayContent(found[0])) found[0].remove();
  });
}

function applyCatalogRules(document, template, key) {
  const data = template && CATALOG_CLEANUP[template.name];
  if (!data) return;
  const main = findMain(document);
  data.rules.forEach(({ rule, handledOn }) => {
    if ((handledOn || []).includes(key)) return;
    selectAll(document, rule).forEach((el) => {
      if (!el.isConnected || isOverlayContent(el)) return;
      if (main) {
        if (main === el || main.contains(el) || el.contains(main)) return;
      } else if (el === document.body || el === document.documentElement || looksLikeContent(el)) {
        return;
      }
      el.remove();
    });
  });
}

function isFontMeasurementDiv(el) {
  if (el.tagName !== 'DIV' || el.getAttribute('class')) return false;
  const text = el.textContent || '';
  return /mmMwWLlil0fi/.test(text) || /(word\s+){3,}/i.test(text);
}

function removeChrome(document, root) {
  const body = document.body || root;
  const remove = (selector, scope = root) => selectAll(scope, selector).forEach((el) => el.remove());

  remove(HEADER_SELECTOR);
  remove(FOOTER_SELECTOR);
  remove('body > header, body > footer', document);
  remove('body > div.o-credits', document);
  remove('a.skip-link, a.sr-only-focusable[href^="#"]');
  remove('[id*="onetrust"], .optanon-alert-box-wrapper, #CybotCookiebotDialog, .cookie-banner, .cookie-consent, [class*="cookie-notice"]');
  remove('.o-header-v2__overlay, .js-v2-search-panel');
  [...body.children].forEach((el) => {
    if (isFontMeasurementDiv(el)) el.remove();
  });
  remove('body > span, body > br', document);
  remove('script, style, noscript, link, template');
  selectAll(root, 'iframe').forEach((el) => {
    const src = el.getAttribute('src') || '';
    const hidden = /display:\s*none|visibility:\s*hidden/i.test(el.getAttribute('style') || '')
      || el.getAttribute('width') === '0' || el.getAttribute('height') === '0';
    if (!src || hidden || TRACKING_IFRAME.test(src)) el.remove();
  });
  selectAll(root, '*').forEach((el) => {
    TRACKING_ATTRS.forEach((attr) => el.removeAttribute(attr));
  });
}

export default function transform(hookName, element, payload) {
  const document = (payload && payload.document) || element.ownerDocument;
  const template = payload && payload.template;

  if (hookName === 'beforeTransform') {
    const key = pageKey(pageUrlOf(payload, document));
    replayPageCleanup(document, template, key);
    applyCatalogRules(document, template, key);
  }

  if (hookName === 'afterTransform') {
    removeChrome(document, element);
  }
}
