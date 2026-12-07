# Migration TODOs — capco.com → AEM Edge Delivery Services

Differences between the migrated site (https://main--da-dec-3--ema-sites.aem.page/) and the
original (https://www.capco.com/) noted during the migration, grouped by area. Each item lists
where it shows up and, where known, what it would take to close.

Status at the time of writing: 31/31 templates, 1,220/1,220 pages imported (0 failures), uploaded
to Document Authoring and previewed (nothing published live). Site-mode visual critique on 31
sampled pages (one per template): average similarity 54.7% → 63.9%.

---

## 1. Functionality not migrated (needs a decision or new work)

- [ ] **Forms don't submit.** HubSpot forms (contact, subscribe, download, RSVP) are rebuilt as
  the `form` block, but it has no submit endpoint, so a submission only shows the thank-you
  message. Needs a real endpoint (HubSpot Forms API or another service).
  Also: multi-select checkbox groups become one checkbox per row; HubSpot's "Clearout.io" email
  check badge, hidden fields and the ~250-option country list are not reproduced.
- [ ] **Site search (`/scapco-search`).** The site query index (`/query-index.json`) is now
  configured, but it only contains **published** pages (so far only the insights pages, nav,
  footer and form fragments are live) — publish the rest of the site for search to cover it. The source's category tabs
  (All, Insights/News/Events, Capabilities, Careers, People, Other) and grouped result counts are
  not reproduced (single results list). Result cards show image/title/description only (no date,
  author, read time).
- [ ] **Job search (`/careers/job-search`).** Live search, filtering, the job count, LOAD MORE and
  "Clear all" don't work; the page holds a static snapshot of the first 10 jobs. Job links still
  point to capco.com's Greenhouse detail pages. `/careers/job-search/office-detail` is an empty
  shell (Greenhouse content loads client-side).
- [x] **Insights listing (`/perspectives/capco-perspectives`)** — done: `insights-listing` block
  reads the `insights` query index (`/perspectives/capco-perspectives/query-index.json`, 584 rows)
  with keyword + topic filter and source-style pagination (`?currentpage=&topic=&q=`); matches the
  original's layout at 1920/1440/390/375. Remaining:
  - [ ] 65 articles the original lists are missing from ours (513 vs 578): 32 listed articles in
    the section weren't migrated (19 broken on the source, 13 not in the sitemap), 33 live outside
    `/perspectives/capco-perspectives` (regulatory-horizon, podcasts, ESG, archive).
  - [ ] 71 migrated pages the original doesn't list (incl. test pages) are hidden (no Listing Order).
  - [ ] Keyword search matches title/description/tags/topics/author; the original searches article
    body text, so result sets differ (e.g. "blockchain": 36 vs 15).
  - [ ] Insights pages, nav, footer and form fragments are published live; the rest of the site is
    preview only.
- [ ] **Other listing strips:** the insights filter on other pages, and API-built "related insights"
  / "More use cases" strips (e.g. on `/perspectives/esg`), imported as plain content or empty.
- [ ] **Careers city / location filter dropdowns** (e.g. `/careers`, `/careers/india`, latest-jobs
  heading "I'm looking for a career in") were dropped — form controls can't be authored.
- [ ] **Third-party embeds:**
  - Ceros / Framer microsites (22 of 25 `campaign-microsite` pages) are embedded as iframes; their
    content stays inside the embed. `ceros-test` is blank on the source too.
  - Google Maps embeds on the ~35 office location pages (`/contact/locations/*`) were dropped.
  - Spotify players on the 5 podcast pages were dropped (the Spotify link remains in the badges).
- [ ] **In-page anchor nav** (`.m-page-nav`, 7 article pages): links to `#…` anchors don't scroll,
  because EDS sections have no matching ids.
- [ ] **"Download" buttons that jump to `#form-section`** (article banners, ~24 pages): the target
  anchor doesn't exist on EDS.
- [ ] **Header search keyword suggestions** (source uses its own search API) are not reproduced;
  the search bar submits to `/scapco-search?q=…`.

## 2. Fonts and global look

- [ ] **Licensed fonts replaced by open substitutes:** Gotham → Montserrat, New Baskerville ITC →
  Baskervville, Tungsten → Oswald, UniversCond / Helvetica Neue LT Cn → Roboto Condensed (Google
  Fonts). Text runs wider/heavier in places (headlines wrap to an extra line, buttons wider, e.g.
  campaign headlines, "FILTER JOB RESULTS", legacy hero CTAs, cards-label-tile labels). Licensing the
  real fonts for web would close most of these.
- [ ] **Breakpoints differ from the source:** the project uses 600/900/1200px; the source switches
  at e.g. 736, 768, 980, 992, 1025, 1100, 1300px. Between those widths layouts can differ (e.g.
  footer columns 900–991px, hero heights 1200–1365px, teaser grids 1100–1200px).
- [ ] **Legacy page backgrounds:** older-design pages now get page themes (`legacy-dark` black,
  `legacy-light` beige). Pages whose source body is `body-bg-white` / `body-bg-article-white`, and
  beige areas outside sections (e.g. careers/india page background `#f4f3ef` around the hero video),
  may still differ slightly.
- [ ] **Inline source colours are dropped** (e.g. red date line on legacy event pages, per-component
  button colours set by generated `aNNN` classes). Teal "Read more" buttons (careers/india teasers,
  `/capco-institute` journal cards) render in the default red/white.
- [ ] **Licensed condensed fonts on legacy forms/tables** (UniversCond) fall back to Roboto
  Condensed — e.g. agenda tables, download panels.

## 3. Block styling gaps (from the visual critique)

- [ ] **hero-banner**
  - Legacy hero type is chosen by page theme: 3 `legacy-dark` pages with a 600px source hero (e.g.
    "benchmarking-llm…") get the full-screen look; ~70 plain-legacy pages whose source hero doesn't
    render get the 600px look.
  - Teal title underline on "teal"-themed source pages renders white (theme not recorded).
  - New-design small banner: button sits ~20px lower than source (`p.button-wrapper` top margin).
  - `headerless-split-cta-rows` (`/solutions/capco-digital/switzerland`): heading sizes look swapped
    vs source (h3 80px vs 48px, p 80px vs 18px); 15 source sections collapsed into 4.
  - The `.o-banner` hero on some homepage-template pages could be `hero-topic` instead (catalog
    chose `hero-banner`).
  - Topic hero (`/industries/*`, `/ai`): 78px vs 90px title class on some pages not distinguishable;
    featured slider renders under the hero (hero-banner topic) instead of in its right column.
  - No slider transition (heroes are single-slide).
- [ ] **hero-topic** (`/ai`): carousel shows the carousel-cards progress bar + arrows instead of the
  source's 8px dots; first card link text is the full title (source shows an arrow); "5 minutes"
  shows as a description line.
- [ ] **form:** links on source are `#ff9800` 12px (Clearout badge); new-design form section padding
  80px vs source 30px (section style); on legacy white pages the consent text is kept dark grey
  rather than the source's hard-to-read light grey.
- [ ] **columns-profile:** catch-all block (290 pages, see §5). Mobile intro paragraph kept visible
  (source hides it); no "peeking" cards on mobile; whole-card link vs source wrapping link; legacy
  teaser 2-up vs 3-up between 1100–1200px; offering-page date cards section padding 80 vs 100px.
- [ ] **cards-job:** journal / promo "Read more" teal vs white not distinguishable; people cards and
  `/perspectives/capco-perspectives` article cards use the promo layout without a source capture;
  `job-list` card fonts rely on the job-search block to load Oswald.
- [ ] **carousel-cards:** progress bar shows a filled indicator (source: plain grey line); "previous"
  arrow dims at the start (source loops); cyan and purple looks have no rules of their own (captures
  looked like the default); `logo` look "Read more" is black on black like the source (invisible).
- [ ] **cards-teaser:** default arrow drawn in CSS rather than an SVG; `promo` title 38px vs 48px at
  ≥1200px (font width); mobile promo uses a crop of the desktop image (source has a separate mobile
  image).
- [ ] **columns-media:** app-store badges share one width; video poster uses `object-fit: cover`;
  case-study headline wraps to 7 lines vs 6; stacked case-study cards spaced by section padding.
- [ ] **video-player:** "DELIVERING FROM STRATEGY TO EXECUTION" style titles that the source writes
  over hero videos with JS are only present where the import captured them; teaser block height
  follows the taller text column.
- [ ] **table-agenda:** stacks on mobile (source keeps a table); header row hidden visually on mobile.
- [ ] **accordion-panel:** source empty `<p>&nbsp;</p>` spacing not reproduced; grey link colour from
  an inner span.
- [ ] **cards-label-tile / cards-tile / pagination / insights-filter / embed-video:** minor offsets
  from fonts and source captures; disabled pagination arrow opacity estimated; embed-video pairs are
  550×309 vs source fixed 560×315.
- [ ] **job-search:** source pulls the search bar 252px up over the hero (not reproduced); filter
  heading wraps to two lines (font width); page background beige vs white around sections.
- [ ] **Header:** mobile breakpoint 1200px; geometry checks were run at 4000px width because of the
  source's injected measurement div (1440 verified manually).
- [ ] **Footer:** breakpoints 900px vs source 992/736px; mobile band 5px taller (font wrap);
  "Accessibility Statement" link stays absolute (page not migrated).

## 4. Content and import differences

- [ ] **137 `article-contact-form` pages were "cut wrong" at scoping** (whole page body captured as
  one block). The import still finds their real blocks via the template's selectors, but the catalog
  is inaccurate for them — consider re-analysing those pages (list in
  `migration-work/scope-input/cut-wrong-pages.json`, local only).
- [ ] **363 page blocks were skipped by the catalog rollup** (empty layout key): mostly the author /
  date row (184 pages), expert team grids (24), teaser grids (13).
- [ ] **Paragraph splitting:** rich text with `<br><br>` is split into separate paragraphs, and bold
  lead-ins become their own paragraph; text is all present but structure differs from the source.
- [ ] **Heading levels changed in places:** team-grid `<h1>` → `<h2>`; some card/carousel titles
  h2 → h3 (offering-page, solution-suite).
- [ ] **Legacy team / speaker grids** on the six `legacy-event-*` templates are composite images or
  photo+bio runs in rich text, so they import as default content (not a cards block).
- [ ] **Headerless pages:** the beige `aside.sidebar` column (rgb(242,242,237)) is dropped — content
  and profile panel are stacked instead of side by side (headerless-utility-page,
  headerless-event-with-sidebar, headerless-people-profile).
- [ ] **Infographics and colour-coded grids** on `headerless-solution-page` are images → default
  content.
- [ ] **Empty source components** imported as nothing: `#four-column-teaser` (4 instances),
  `/perspectives/article-test` related-insights list, `/careers/job-search/office-detail`.
- [ ] **One carousel slide link missing** on `/careers/india/dedrive` (third slide → meet-our-people/
  kashmira) in the live import.
- [ ] **RSS page** (`/rss-feeds/intelligence-rss`): the "Forgot password? Contact your relationship
  manager…" help line on the password form is not imported.
- [ ] **Path change:** `/perspectives/events/esg-defining-the-future-of-sustainable-finance-11_21` is
  saved as `…-11-21` (underscores become hyphens in EDS paths); internal links are rewritten to match.
- [ ] **Links to pages not migrated stay absolute to capco.com** (770 links), e.g. `/about-us-old/*`,
  `/careers-archived`, `/genai`, `/en/services/legacy-modernization-toolkit`,
  `/capco-institute/journal-62`, `/Accessibility-Statement`, Greenhouse job pages. Relative
  `/-/media/…` file links point to capco.com (470 file links) — move files to DA/EDS if capco.com
  media should not be used.
- [ ] **Images are hotlinked** from capco.com Sitecore media (`/-/media/*.ashx`); consider moving
  them into DA so the site doesn't depend on the old origin.
- [ ] **Page metadata:** the boilerplate nav's `Robots: noindex, nofollow` metadata was not carried
  over to the new footer fragment.

## 5. Catalog review items ("worth a look")

- [ ] `columns-profile` (290 pages) is a catch-all: ~150 intro + card carousels, 68 image + text rows,
  54 teaser grids, ~50 CTA/webinar bands, 20 profile quote + facts, 19 job-list headers, 6 team
  grids — consider splitting into dedicated blocks.
- [ ] `cards-job` (27 pages) mixes featured article cards and speaker grids; `cards-job (.light)` mixes
  social-icon rows; `accordion-panel (.dark)` holds 3 speaker grids; `cards-teaser
  (.text-over-image)` holds a promo banner and a flash-card tile.
- [ ] `video-player (.ambient-boxed)` could be a hero with a background video; `hero-topic` and the
  homepage video hero could share one hero variant; `pagination` could be built into the listing.
- [ ] Template mixes: `homepage` (41) holds the root plus meet-our-people profiles and industry/AI
  pages; meet-our-people profiles (~67) are spread over 4 templates; `landing-page` (175) mixes
  events and office locations; `article-contact-form` contains listing hubs; the six
  `legacy-event-*` templates could be one template.

## 6. Source pages left out (broken or out of scope on capco.com)

- [ ] 55 pages redirect to capco.com's error page (`maintenance-page` template), 3 pages are empty
  (`empty-hero-page`), 1 redirects to a microsite (`/careers/meet-our-people/chris-probert`).
- [ ] `/innovation` and `/innovation/labs` return 404.
- [ ] Excluded by scope decision: about-us-old, careers-archived, archive, rfps-archived, golfball,
  create, login, perspectives/ratio-test, perspectives/covid-19-test, industries/archive,
  perspectives/capco-podcasts-test, perspectives/component-overview, careers/slovakia-old,
  innovation/knowable_hidden.

## 7. Before go-live

- [ ] Publish to live once reviewed (only preview has been done).
- [ ] Set up the query index (for site search) and sitemap.
- [ ] Decide on form submission, job search and insights listing implementations (§1).
- [ ] Add accessibility / performance / Lighthouse checks.
- [ ] Optional: set up the DA Library panel for authors (block library add-on).
