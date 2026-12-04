# insights-listing

Custom block. Purpose: the capco.com insights listing (`/perspectives/capco-perspectives`): keyword + topic filter bar, a promo-card grid (13 cards on page 1 with the first one featured full width, 12 on later pages), numbered pagination and a "Showing N out of M" line. Everything is rendered client-side from an EDS query index.

## Authoring (Document Authoring)

Model: `standalone`

One block table, key/value rows (all optional):

| Row | Value | Default |
| --- | --- | --- |
| Index | link to the query index JSON | `/perspectives/capco-perspectives/query-index.json` |
| Label | filter bar label | `Filter insights:` |
| Placeholder | keyword input placeholder | `Enter keyword or topic` |
| Topics | list; first item is the "all topics" option, then one item per topic label | the 16 capco.com topics |
| Button | filter button label | `Filter` |
| No Results | message when nothing matches | `No posts available.` |
| Unlisted | `show` to include index rows without a Listing Order | hidden |

A bare link in a single-cell row is also read as the index URL. Topic values (the `topic` URL parameter) are the capco.com ones for the 16 known labels; other labels are lowercased with `&` and `/` turned into "and" ("Wealth & asset management" → `wealth and asset management`).

## Data (query index)

Rows come from the index (`{ total, offset, limit, data }`, fetched with `?offset=&limit=` until `total`). Properties read, from the article pages' Metadata (see `migration-work/perspectives/query.yaml`):

`path`, `title`, `description`, `image`, `topics`, `topicValues` (comma-separated filter values), `tag`, `date` (Publication Date, `YYYY-MM-DD`), `displayDate`, `author`, `listingTitle`, `listingDescription`, `listingImage`, `readTime`, `listingOrder`.

- Card title / description / image: `listingTitle` / `listingDescription` / `listingImage`, falling back to `title` / `description` / `image` (the description only when the row has no `listingTitle`: a listed card with no description shows none, as on the source). Images from another origin (capco.com) render as plain lazy `<img>`; same-origin images use `createOptimizedPicture`.
- Date: `displayDate`, else `date` formatted as `02 Dec 2026`.
- Sort: `listingOrder` ascending, then `date` newest first, then title.
- Rows without a `listingOrder` are hidden (pages the source listing does not show) unless `Unlisted | show`. A new article needs a Listing Order: `0` puts it before every migrated article (several `0`s sort by Publication Date).

## Behaviour

- URL parameters as on capco.com: `?currentpage=N&topic=<topic value>&q=<keyword>`; source-style URLs work, every filter submit / page change is a `history.pushState`, back/forward re-render (popstate).
- Topic: matches any of the row's `topicValues`. Keyword: case-insensitive, every word must occur in the title, description, tag, topics or author.
- Pagination: first page, current ± 2, last page, `...` for gaps, prev/next arrows (disabled at the ends); hidden when there is one page.
- No match: "No posts available." only (no grid, pagination or totals), as on the source.
- Local testing only (`localhost` / `127.0.0.1`): `?index=<url>` overrides the index, e.g. `?index=/migration-work/perspectives/query-index.json`.

## Supported variations

No variations.

## Universal Editor fields

N/A (Document Authoring project)
