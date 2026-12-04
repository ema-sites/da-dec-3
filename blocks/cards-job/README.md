# cards-job

Custom **cards** block. Purpose: job posting cards showing title and location linking to the job detail.

## Authoring (Document Authoring)

Model: `collection`

Repeating rows — one row per item. Each item: One row per job. Cell 1: job title (heading or link). Cell 2 (optional): location / meta text. The first link makes the whole card clickable.

## Supported variations

| Variation | Option class |
| --- | --- |
| Light | `light` |
| Team | `team` |
| Job list | `job-list` |

`team`: people cards (e.g. "Our team"). Cell 1: name (heading). Cell 2: portrait image, role, optional company, email link. Cards are centred, up to four per row.

`job-list`: job search results (careers job search). Cell 1: linked job title (heading). Cell 2: "Location | Job ID n" line, then an optional link-only paragraph ("Apply now") rendered as the card's CTA button.

## Universal Editor fields

N/A (Document Authoring project)
