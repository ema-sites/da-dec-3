/* eslint-disable */
/* global WebImporter */

/**
 * capco.com default-content transformer (beforeTransform, before block discovery; it keeps every
 * section/block container in place and only rewrites content inside them).
 *
 *   1. Byline: `.m-date-author__list` (<ul> of author + date) becomes one paragraph
 *      "Author | Date", matching the source's inline "Capco | 06 October 2025" row.
 *   2. Rich text: inside `.m-rich-text`, runs of two or more <br> are paragraph breaks. Paragraphs
 *      and loose inline text are split there so the lead, sub-heads and body stay separate
 *      paragraphs instead of one <p> full of <br>s. The intro (`.m-rich-text__intro`, bold in the
 *      source CSS) is emitted as bold paragraphs.
 *   3. Button groups: `.u-inline` holding only `a.a-button` links (e.g. careers "View all …
 *      Openings") becomes one <p><strong><a></strong></p> per link, so decorateButtons turns each
 *      into its own primary (outlined) button.
 *   4. `.m-team__heading` is an <h1> in the source; it becomes an <h2> (the page h1 is the hero).
 *   5. A <br> that ends a bold/italic run (`<strong>Title<br></strong>Text`, also inside a nested
 *      <span>) is moved after the run: html2md drops a trailing <br> inside inline formatting, which
 *      glued the bold lead-in to the following text ("Scale SurgeExploding volumes…").
 *   6. Legacy article share bar `ul.insight-icons` (icon-only LinkedIn/Twitter/Facebook/mail share
 *      links, no text) is removed: it became a list of empty links.
 *   7. Legacy list dates the card parsers do not read are folded into text they do read:
 *      `.spot-layout .spot-date` becomes a last <p> of `.spot-description` (loose description text
 *      is wrapped in a <p> first), and `.article-teasers-refreshed h5.article-date` becomes a
 *      `p.article-text`.
 *   8. Legacy (old-design, no #main) pages:
 *      - byline `ul.insights-intro-date-lists` (author + "Published: …") becomes one paragraph
 *        "Author | Published: …", like (1);
 *      - legacy rich text (`.rich-text-component`) gets the (2) paragraph split at runs of 2+ <br>;
 *      - legacy buttons (`.button-center-align` / `.button-left-align` wrappers, `.intro-footer`,
 *        `.latest-careers__buttons`, links directly in `.banner-refreshed`) become one
 *        <p><strong><a></strong></p> per link (primary button); empty icon spans are dropped;
 *      - the `.latest-careers-dropdown` city filter (select + option list) is removed: it is a
 *        filter control, not content;
 *      - the invisible `position:absolute; opacity:0` text-measure copy of the `.banner-refreshed` /
 *        `.promo-overlay-title`
 *        title is removed (it duplicated the heading).
 *   9. Podcast "Also listen on" badges keep only the desktop image per link (the mobile copy
 *      duplicated every badge) and get the service name as alt text instead of "Img".
 *  10. Legacy content-sidebar pages (Sitecore ee-placeholder):
 *      - the AddToAny `section.share-component` ("Share this" + icon share links that AddToAny
 *        fills at runtime) is removed, like (6);
 *      - the thought-leadership search `form.search-form` (keyword input, topic select, submit;
 *        a server-side Sitecore search) becomes one button link to the site search page, so the
 *        input placeholder / first option / submit value no longer leak in as loose paragraphs;
 *      - `section.video-container` play-icon overlay (no text) is removed; the hidden
 *        `#infoPopup` ("Your download will start soon...") of gated download forms is removed.
 *  11. Legacy careers apply shell (`.c-back-to` javascript: Back link -> /careers/job-search;
 *      `#grnhse_app` Greenhouse iframe with an ephemeral token -> stable public board link).
 *  12. ACF gated-content button (`.m-gate-content-button a.a-button`, "Download the paper" under the
 *      article banner) -> one <p><strong><a></strong></p> primary button, like (8) legacy buttons.
 */

const INLINE = /^(A|ABBR|B|BR|CITE|CODE|EM|I|IMG|PICTURE|S|SMALL|SPAN|STRONG|SUB|SUP|U|MARK|TIME|FONT)$/;
const isBlank = (n) => n.nodeType === 3 && !n.textContent.replace(/[\s ]/g, '');
const isBr = (n) => n.nodeType === 1 && n.tagName === 'BR';

/** Split a list of inline nodes at runs of 2+ <br> (whitespace between them ignored). */
function segmentsOf(nodes) {
  const segments = [[]];
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (isBr(n)) {
      let j = i + 1;
      let brs = 1;
      while (j < nodes.length && (isBr(nodes[j]) || isBlank(nodes[j]))) {
        if (isBr(nodes[j])) brs += 1;
        j += 1;
      }
      if (brs >= 2) {
        segments.push([]);
        i = j - 1;
        continue;
      }
    }
    segments[segments.length - 1].push(n);
  }
  // trim leading/trailing <br> and blank text
  return segments
    .map((seg) => {
      let s = 0;
      let e = seg.length;
      while (s < e && (isBr(seg[s]) || isBlank(seg[s]))) s += 1;
      while (e > s && (isBr(seg[e - 1]) || isBlank(seg[e - 1]))) e -= 1;
      return seg.slice(s, e);
    })
    .filter((seg) => seg.some((n) => (n.textContent || '').replace(/[\s ]/g, '') || (n.nodeType === 1 && n.matches('img, picture') ) || (n.nodeType === 1 && n.querySelector && n.querySelector('img'))));
}

function hasDoubleBr(nodes) {
  return segmentsOf(nodes).length > 1;
}

function makeParagraphs(document, segments, wrapper) {
  return segments.map((seg) => {
    const p = document.createElement('p');
    if (wrapper) {
      const w = wrapper.cloneNode(false);
      w.append(...seg);
      p.append(w);
    } else p.append(...seg);
    return p;
  });
}

/** <p> with 2+ <br> runs (directly, or inside its single inline wrapper) -> several <p>. */
function splitParagraph(document, p) {
  const kids = [...p.childNodes];
  if (hasDoubleBr(kids)) {
    p.replaceWith(...makeParagraphs(document, segmentsOf(kids), null));
    return;
  }
  const real = kids.filter((n) => !isBlank(n));
  if (real.length === 1 && real[0].nodeType === 1 && INLINE.test(real[0].tagName) && real[0].tagName !== 'A') {
    const inner = [...real[0].childNodes];
    if (hasDoubleBr(inner)) p.replaceWith(...makeParagraphs(document, segmentsOf(inner), real[0]));
  }
}

/** Loose inline runs directly inside a rich-text wrapper -> paragraphs split at 2+ <br>. */
function wrapLooseRuns(document, root) {
  let run = [];
  const flush = () => {
    if (run.length && run.some((n) => !isBlank(n) && !isBr(n))) {
      const marker = document.createElement('span');
      run[0].before(marker);
      marker.replaceWith(...makeParagraphs(document, segmentsOf(run), null));
    }
    run.forEach((n) => n.isConnected && n.parentNode === root && n.remove());
    run = [];
  };
  [...root.childNodes].forEach((n) => {
    if (n.nodeType === 3 || (n.nodeType === 1 && INLINE.test(n.tagName))) run.push(n);
    else if (n.nodeType === 1) flush();
  });
  flush();
}

function boldParagraph(document, p) {
  const text = (p.textContent || '').replace(/\s+/g, ' ').trim();
  if (!text) return;
  const bold = [...p.querySelectorAll('strong, b')].map((s) => s.textContent).join('').replace(/\s+/g, ' ').trim();
  if (bold === text) return;
  const strong = document.createElement('strong');
  strong.append(...p.childNodes);
  p.append(strong);
}

function fixRichText(document) {
  document.querySelectorAll('.m-rich-text').forEach((rt) => {
    rt.querySelectorAll('.m-rich-text__intro').forEach((intro) => {
      wrapLooseRuns(document, intro);
      [...intro.querySelectorAll(':scope > p')].forEach((p) => splitParagraph(document, p));
      intro.querySelectorAll(':scope > p').forEach((p) => boldParagraph(document, p));
    });
    rt.querySelectorAll('.u-wrapper').forEach((wrapper) => {
      wrapLooseRuns(document, wrapper);
      [...wrapper.querySelectorAll(':scope > p')].forEach((p) => splitParagraph(document, p));
    });
  });
  // legacy rich text (old-design pages)
  document.querySelectorAll('.rich-text-component').forEach((rt) => {
    if (rt.closest('.m-rich-text')) return;
    wrapLooseRuns(document, rt);
    [...rt.querySelectorAll(':scope > p, :scope > div > p')].forEach((p) => splitParagraph(document, p));
  });
}

function buttonParagraph(document, a) {
  a.querySelectorAll('span.button-icon, span.button-arrow').forEach((sp) => sp.remove());
  a.textContent = a.textContent.replace(/\s+/g, ' ').trim();
  const p = document.createElement('p');
  const strong = document.createElement('strong');
  strong.append(a);
  p.append(strong);
  return p;
}

function fixLegacyButtons(document) {
  document.querySelectorAll('.button-center-align, .button-left-align, .intro-footer, .latest-careers__buttons, .details-page-article > .article-btn').forEach((group) => {
    const links = [...group.querySelectorAll('a[href]')].filter((a) => (a.textContent || '').trim());
    if (!links.length) return;
    group.replaceWith(...links.map((a) => buttonParagraph(document, a)));
  });
  document.querySelectorAll('.banner-refreshed > a[href]').forEach((a) => {
    if (!(a.textContent || '').trim()) return;
    const marker = document.createElement('span');
    a.before(marker);
    marker.replaceWith(buttonParagraph(document, a));
  });
  // gated-content "Download the paper" button under ACF article banners (scrolls to the form)
  document.querySelectorAll('.m-gate-content-button a.a-button[href]').forEach((a) => {
    if (!(a.textContent || '').trim()) return;
    const marker = document.createElement('span');
    a.before(marker);
    marker.replaceWith(buttonParagraph(document, a));
  });
  document.querySelectorAll('.latest-careers-dropdown').forEach((el) => el.remove());
  // the same measure copies are appended (once per resize) to the `.promo-overlay-title` heading
  document.querySelectorAll(':is(.banner-refreshed, .promo-overlay-title) > div:is([style*="opacity: 0"], [style*="opacity:0"])').forEach((el) => el.remove());
}

function fixByline(document) {
  document.querySelectorAll('ul.m-date-author__list, ul.insights-intro-date-lists').forEach((ul) => {
    const parts = [...ul.querySelectorAll(':scope > li')]
      .map((li) => (li.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    // legacy article date strips often ship empty author/date items: drop the empty list
    if (!parts.length) { ul.remove(); return; }
    const p = document.createElement('p');
    p.textContent = parts.join(' | ');
    ul.replaceWith(p);
  });
}

function fixButtonGroups(document) {
  document.querySelectorAll('.u-inline').forEach((group) => {
    const kids = [...group.childNodes].filter((n) => !isBlank(n));
    if (!kids.length || !kids.every((n) => n.nodeType === 1 && n.matches('a.a-button[href]'))) return;
    const paragraphs = kids.map((a) => {
      const p = document.createElement('p');
      const strong = document.createElement('strong');
      a.textContent = a.textContent.replace(/\s+/g, ' ').trim();
      strong.append(a);
      p.append(strong);
      return p;
    });
    group.replaceChildren(...paragraphs);
  });
}

function fixTeamHeading(document) {
  document.querySelectorAll('h1.m-team__heading').forEach((h1) => {
    const h2 = document.createElement('h2');
    [...h1.attributes].forEach((a) => h2.setAttribute(a.name, a.value));
    h2.append(...h1.childNodes);
    h1.replaceWith(h2);
  });
}

/**
 * Escapes stray '%' signs (not followed by two hex digits) in image/link URLs, e.g. Sitecore's
 * `?w=50%&hash=...`. The importer decodes these URLs and fails the whole page with "URI malformed".
 */
function fixMalformedPercent(root) {
  const fix = (v) => v.replace(/%(?![0-9A-Fa-f]{2})/g, '%25');
  root.querySelectorAll('img[src], source[srcset], img[srcset], a[href]').forEach((el) => {
    ['src', 'srcset', 'href'].forEach((attr) => {
      const v = el.getAttribute(attr);
      if (v && /%(?![0-9A-Fa-f]{2})/.test(v)) el.setAttribute(attr, fix(v));
    });
  });
}

function foldListDates(document) {
  document.querySelectorAll('.spot-layout .spot-date').forEach((dateEl) => {
    const text = (dateEl.textContent || '').replace(/\s+/g, ' ').trim();
    const spot = dateEl.closest('.spot-layout');
    if (!text || !spot) return;
    let desc = spot.querySelector('.spot-description');
    if (!desc) {
      desc = document.createElement('div');
      desc.className = 'spot-description';
      dateEl.before(desc);
    }
    const hasBlocks = [...desc.children].some((c) => /^(P|UL|OL|H[1-6]|TABLE|BLOCKQUOTE)$/.test(c.tagName));
    if (!hasBlocks && (desc.textContent || '').trim()) {
      const p = document.createElement('p');
      p.append(...desc.childNodes);
      desc.append(p);
    }
    const p = document.createElement('p');
    p.textContent = text;
    desc.append(p);
    dateEl.remove();
  });
  document.querySelectorAll('.article-teasers-refreshed h5.article-date').forEach((h5) => {
    const p = document.createElement('p');
    p.className = 'article-text';
    p.textContent = (h5.textContent || '').replace(/\s+/g, ' ').trim();
    if (p.textContent) h5.replaceWith(p);
  });
}

function hoistTrailingBreaks(document) {
  document.querySelectorAll('strong, b, em, i').forEach((run) => {
    if (!run.isConnected) return;
    let moved = false;
    for (;;) {
      // last non-blank node, descending through single inline wrappers (span)
      let host = run;
      let last = null;
      for (;;) {
        const kids = [...host.childNodes].filter((n) => !isBlank(n));
        last = kids[kids.length - 1] || null;
        if (last && last.nodeType === 1 && last.tagName === 'SPAN') { host = last; continue; }
        break;
      }
      if (!last || !isBr(last)) break;
      // drop whitespace after the <br> so it really is the last node
      last.remove();
      moved = true;
    }
    if (moved && run.nextSibling && !isBr(run.nextSibling)) run.after(document.createElement('br'));
  });
}

/** Podcast "Also listen on" badges: keep one (desktop) badge per link; alt names the service. */
function fixPodcastLinks(document) {
  document.querySelectorAll('.m-podcasts-links .m-podcasts-links__item').forEach((a) => {
    const imgs = [...a.querySelectorAll('img')];
    const keep = imgs.find((i) => i.classList.contains('m-podcasts-links__img--desktop')) || imgs[0];
    imgs.filter((i) => i !== keep).forEach((i) => i.remove());
    if (!keep) return;
    const m = (keep.getAttribute('src') || '').match(/\/([a-z]+)-podcasts/i);
    const names = { apple: 'Apple Podcasts', spotify: 'Spotify', google: 'Google Podcasts', amazon: 'Amazon Music' };
    if (m && (!keep.getAttribute('alt') || keep.getAttribute('alt') === 'Img')) keep.setAttribute('alt', names[m[1].toLowerCase()] || `${m[1]} podcasts`);
  });
}

function fixLegacySidebar(document) {
  // a left-hand sidebar (profile card: photo, name, position) reads before the main column
  document.querySelectorAll('section.content-sidebar-layout > aside.sidebar.left-side').forEach((aside) => {
    const content = aside.parentElement.querySelector(':scope > .content');
    if (content && (aside.textContent || '').trim()) content.before(aside);
  });
  document.querySelectorAll('section.share-component').forEach((el) => {
    // AddToAny fills the icon links at runtime ("LinkedIn" -> /#linkedin): still a share widget
    const hasText = [...el.querySelectorAll('a')].some((a) => (a.textContent || '').trim());
    if (!hasText || el.querySelector('.a2a_kit, [class*="a2a_button"]')) el.remove();
  });
  // legacy video container: the YouTube play-icon overlay is chrome (the iframe becomes embed-video)
  document.querySelectorAll('section.video-container:has(iframe) .play, section.video-container:has(iframe) .overlay-video').forEach((el) => {
    if (!(el.textContent || '').trim()) el.remove();
  });
  // hidden "Your download will start soon..." popup next to gated download forms
  document.querySelectorAll('#infoPopup[style*="display:none"], #infoPopup[style*="display: none"]').forEach((el) => el.remove());
  document.querySelectorAll('section.article-search form.search-form').forEach((form) => {
    const submit = form.querySelector('input[type="submit"], button[type="submit"], button');
    const label = ((submit && (submit.value || submit.textContent)) || 'Search').trim() || 'Search';
    const a = document.createElement('a');
    a.href = 'https://www.capco.com/scapco-search';
    a.textContent = label;
    form.replaceWith(buttonParagraph(document, a));
  });
}

/**
 * Legacy careers "Apply now" shell (careers/job-search/office-detail): a `javascript:` history-back
 * link and an empty `#grnhse_app` that the Greenhouse script fills with a job-board iframe
 * (ephemeral validityToken URL) client-side. Back -> the job search page; the embed -> one stable
 * link to the public Greenhouse board named by the iframe's `for=` param.
 */
function fixCareersApplyShell(document) {
  document.querySelectorAll('.c-back-to a[href^="javascript:"]').forEach((a) => {
    a.setAttribute('href', 'https://www.capco.com/careers/job-search');
  });
  document.querySelectorAll('#grnhse_app').forEach((app) => {
    const frame = app.querySelector('iframe');
    if (!frame) return;
    let board = 'capco';
    try { board = new URL(frame.getAttribute('src'), 'https://job-boards.greenhouse.io').searchParams.get('for') || board; } catch (e) { /* keep default */ }
    const a = document.createElement('a');
    a.href = `https://job-boards.greenhouse.io/${board}`;
    a.textContent = (frame.getAttribute('title') || '').trim() || 'Greenhouse Job Board';
    const p = document.createElement('p');
    p.append(a);
    app.replaceChildren(p);
  });
}

export default function transform(hookName, element, payload) {
  const document = (payload && payload.document) || element.ownerDocument;
  fixMalformedPercent(element || document);
  if (hookName !== 'beforeTransform') return;
  fixByline(document);
  fixRichText(document);
  fixButtonGroups(document);
  fixLegacyButtons(document);
  fixTeamHeading(document);
  hoistTrailingBreaks(document);
  foldListDates(document);
  document.querySelectorAll('ul.insight-icons').forEach((ul) => {
    if (!(ul.textContent || '').replace(/\s+/g, '')) ul.remove();
  });
  fixPodcastLinks(document);
  fixLegacySidebar(document);
  fixCareersApplyShell(document);
}
