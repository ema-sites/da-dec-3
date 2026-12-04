# One-shot migration prompt (proposal)

A revised version of the prompt used to migrate capco.com, rewritten so the run needs no input
after the first message. Each addition addresses something that needed a question, or was caught
late, in the first run (see the notes at the end).

Replace the values in `<angle brackets>`. Send the **upload/preview** step as a separate short
message once the migration finishes (see note 4).

---

## Prompt

Migrate the full site at https://www.capco.com/ to AEM Edge Delivery Services end-to-end.

### Decisions already made (do not ask about these)

- **Authorization:** I'm authorized to crawl and migrate this site. Ignore robots.txt.
- **Scope:** all pages in the sitemap, excluding:
  - path segments ending in `-old` or `-archived`, any `/archive/` path, and any path containing `test`;
  - these sections: `about-us-old`, `careers-archived`, `archive`, `rfps-archived`, `golfball`, `create`, `login`;
  - pages that return 404, redirect to an error page (e.g. `error.html`), redirect off-site, or render no main content. List them in the summary instead.
  Translated pages (e.g. `/data-privacy-notice/french`) are in scope at their current paths.
- **Existing workspace and DA assets:** the nav, footer and index page currently in the workspace and in DA are boilerplate placeholders. Back them up under `migration-work/site-asset-backups/` and replace them; record them as this site's assets.
- **Fonts:** the site's fonts (Gotham, New Baskerville, Tungsten, UniversCond) are licensed and must not be copied. Use the closest Google Fonts (Montserrat, Baskervville, Oswald, Roboto Condensed) and tune size/letter-spacing so line breaks match the original at every validated viewport.
- **Not migratable — keep as known gaps, don't block on them:** HubSpot form submission (keep the form block; list the missing endpoint), live job search (static snapshot), Ceros/Framer microsites (iframe embed), Google Maps and Spotify embeds. Site search and listings must be built on the EDS query index (see step 3).
- **Git:** commit as `<name> <email>`. Push the code to `main` before any preview step.
- **Optional plugins:** don't offer them during the run; list relevant ones in the final summary.

If anything else genuinely needs clarification, ask all questions once, up front. After that, execute every phase below strictly unattended to completion — no pauses, chips or further questions. Post milestone updates and any truly blocking question to Slack: https://adobe.enterprise.slack.com/archives/C0C7L8PR00H

### 1. Site scope
Run a full site scope on the URL with the scope rules above. If a `catalog/` folder exists (including an Auto/Stardust catalog), replace it without asking (`--replace-auto-catalog` if needed). Don't stop at the review chip.

### 2. Catalog review (autopilot)
Run "Review scoping results" in autopilot mode. Apply all automatic fixes **and the template splits/merges and block splits the review recommends** (in particular: give the homepage `/` its own template, and split mixed templates such as people profiles, events and office locations). Note the remaining "Worth a look", "Cut wrong" and "No blocks found" items for the summary. Re-analyze pages reported as cut wrong before migrating. Don't stop at the migration chip.

### 3. Catalog migration (all templates, unattended)
Migrate all pages and all templates using the catalog migration workflow in its standard plan order (`--replace` any unfinished plan). Build all missing blocks and block variants.

- **Internal links:** a shared `afterTransform` transformer registered in every template's import script rewrites same-origin page links to site-relative EDS paths that match the imported paths (strip origin, `.html`/`.htm` and trailing `/`; root → `/`; sanitize segments exactly like the importer; keep `#hash` and non-tracking query params; drop `utm_*`, `gclid`, `fbclid` and similar). Leave external domains, `mailto:`/`tel:`/`#`-only links, file downloads, out-of-scope paths and Dynamic Media/Scene7 links untouched; make relative file/media links absolute to the source so they don't 404. Keep nav and footer links site-relative too.
- **Page metadata:** write Title, Description, Image, publication date, author(s), topic/category tags and read time into each page's Metadata block where the source has them, so the query index can list them.
- **Query index and listings:** configure the site's EDS query index (title, description, image, date, author, tags, template, lastModified) and build listing pages (e.g. the insights listing, site search) as blocks that read the index client-side, with the source's filters and pagination.
- **Content checks:** for every imported page, compare headings and hero text against the **live** source page (not only the catalog snapshot, which already has cleanup applied); fix parsers/transformers when text is missing and re-import.
- **Visual review:** in the `review` step, always include `/` and every top-level hub page (`/perspectives`, `/perspectives/capco-perspectives`, `/careers`, `/services`, `/industries`, `/about-us`, `/contact`) in addition to `--size 1` sampled pages per template and any joined-block pages. Content/parser fixes, re-imports and design fixes are all allowed. Go straight from detection to cascading fixes (global → sections → content/parsers → design expert) and iterate up to 3 times.

### 4. Push code
Commit and push the code (blocks, styles, scripts, importer; not generated bundles) to `main`.

### 5. Pixel-parity validation on aem.page
After the code push, validate the review pages **on the published preview** (`https://main--<site>--<org>.aem.page/...`), not only on the local preview (the local preview renders without a doctype and hides some spacing differences). At 1920, 1440, 390 and 375 px:
- page height and every section heading's y position must be within 2px of the original;
- check backgrounds, colours, typography, hover states, carousels/sliders, video, sticky header and scroll animations section by section;
- fix in CSS/JS (or content/parsers), push, and re-validate until within tolerance or 3 rounds, then list what's left.

### 6. Summary
Provide a consolidated summary: scoping/review highlights, templates and pages imported, link-rewriting coverage, visual review before/after scores and aem.page parity results per viewport, known gaps, and skipped or failed items. Write every remaining difference from the original into `MIGRATION_TODOS.md` and push it.

---

## Separate follow-up message (send after the migration finishes)

> Upload all migrated pages, fragments, nav, footer and images to Document Authoring and preview them on EDS. Keep the local `.plain.html` files in sync with what is uploaded. Do not publish anything to live.

---

## Notes: why each addition is there

1. **Review sample included key pages** — in the first run the homepage template's random sample was a near-empty page, so the real homepage was never compared until asked.
2. **Validation on aem.page at several viewports** — a 90% similarity score was too loose, and two gaps (6px per card, a 160px blank band) only showed in standards mode on aem.page.
3. **Pre-made decisions** — boilerplate nav/footer ownership, robots.txt, scope rules and fonts each became a question in the first run.
4. **Separate upload message** — the DA/preview guard requires the upload request in the *current* message; a service restart made the original request stale, so it had to be re-confirmed.
5. **Code push** — EDS preview renders with the code on GitHub; the first prompt didn't say to push, so it had to be asked.
6. **Content checks against the live page** — a catalog cleanup rule deleted hero titles on several pages, and checks against the catalog snapshot couldn't see it.
7. **Content fixes allowed during review** — some visual gaps (e.g. a button variant) needed a re-import, which the first run's design-only fix pass couldn't do.
8. **Template splits applied** — on autopilot they were only recorded as "worth a look", which left mixed templates (and the homepage sampling problem).
9. **Metadata + query index up front** — listings, filters and site search depend on it.
