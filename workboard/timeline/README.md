# ClientBoard Timeline integration

The timeline uses the user's supplied compiled ClientBoard component (Pz), not a newly styled substitute. Its original layout, grouping, note dialog, discussion panel, checklist editing, zoom, weekend shading, card filters, dragging and exports are preserved.

`clientboard-runtime.js` is derived from `WindowDrawer/clientboard/assets/index-Db-Rd_hg.js`: the final Microsoft startup bootstrap is removed and replaced by `adapter.inc.js`. The bundle's library notices and exports remain intact. `clientboard.css` is the matching supplied stylesheet; the JSZip dependency's runtime import points at the adapted bundle.

The iframe has no network API access (`connect-src 'none'` and a disabled fetch function). All business changes use an origin/source/nonce checked RPC bridge to the existing authenticated parent, then the owner-scoped Apps Script planner endpoint. Company cards are comparison data only. The inherited Microsoft login, SharePoint endpoints, mail and account discovery are never initialized. Calendar uses an explicit local .ics export; it does not send invitations. AI planning is absent in the original provided configuration (empty KR).

The parent remains responsible for authentication, stale revisions, canonical task values, private attachments, and safe errors. No private task contents are copied into shared Settings or the original ClientBoard service.
