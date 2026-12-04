# job-search

Custom **custom** block. Purpose: careers job search bar with keyword input and filter dropdowns.

## Authoring (Document Authoring)

Model: `standalone`

Single block table. Content: Key/value rows: Placeholder | Enter keyword or job ID (adds keyword input); <Filter name> | list of options, first is the "all" option (adds a dropdown, param = filter name); Button | Search ; Action | results URL (optional). Without Placeholder and Button only the dropdowns render and apply on change.

## Supported variations

| Variation | Option class |
| --- | --- |
| Sidebar | `sidebar` |

`sidebar`: filter column beside the job results (filter rows only, e.g. `Department | list`); the dropdowns apply on change.

## Universal Editor fields

N/A (Document Authoring project)
