/* eslint-disable */
/* global WebImporter */

/**
 * capco.com page theme transformer (beforeTransform, on the source DOM before any rewrite).
 *
 * capco.com serves two designs:
 *   - new design: `<main id="main">`, body class body--light / body--dark (Gotham / Baskerville);
 *   - legacy design (Sitecore): no #main, body class body-bg-black | body-bg-light |
 *     body-bg-white | body-bg-article-white (UniversCond body, Tungsten uppercase headings).
 *
 * Rule: a page is legacy when the source has no #main AND its <body> has a `body-bg-*` class.
 * Theme values (comma-separated, written as the page Metadata "Theme" row by the generated import
 * script; EDS decorateTemplateAndTheme turns them into body classes):
 *   legacy                  every legacy page (fonts / headings)
 *   legacy, legacy-dark     + body-bg-black (black page, white / light-grey text)
 *   legacy, legacy-light    + body-bg-light (beige page, rgb(244 243 239))
 * body-bg-white / body-bg-article-white stay `legacy` (white page).
 *
 * The value is stashed on payload.params.capcoTheme (params is shared between preprocess and
 * transform); it is computed once, on the first call, so later DOM rewrites cannot change it.
 */

export function detectTheme(document) {
  const body = document && document.body;
  if (!body) return '';
  const cls = ` ${(body.getAttribute('class') || '').replace(/\s+/g, ' ')} `;
  if (document.querySelector('#main')) return '';
  if (!/ body-bg-[a-z-]+ /.test(cls)) return '';
  const themes = ['legacy'];
  if (/ body-bg-black /.test(cls)) themes.push('legacy-dark');
  else if (/ body-bg-light /.test(cls)) themes.push('legacy-light');
  return themes.join(', ');
}

export default function transform(hookName, element, payload) {
  if (hookName !== 'beforeTransform') return;
  const params = payload && payload.params;
  if (!params || params.capcoTheme !== undefined) return;
  const document = (payload && payload.document) || (element && element.ownerDocument);
  params.capcoTheme = detectTheme(document);
}
