# Workboard

Read-only cross-program work view, one card per quotation. Available from the root Portal at `workboard/`. Uses the existing Google identity session and authenticated Gateway. No new database tables, Apps Script deployment, or writes are introduced.

Loads Quotations, Settings, Procurement, Payments, QuoteItems, FinanceTx, FinanceReq, and SalesTaxInvoices. Refresh is an atomic snapshot: if any source fails or relevant JSON is invalid, the last successful snapshot remains with a warning. Business data is kept in memory only.

Purchase records join through stable quote IDs or an explicit sales-purpose reference. Settings is authoritative for DealStatus; Procurement overrides legacy purchase settings. Cancelled/rejected work is excluded by default and has its own archive lane. Lane order prioritizes active technician work, procurement, scheduled technicians, then customer settlement. It does not change original workflow statuses. Purchase receiving is considered ready at stage 8 or explicit purchase closure; stage 7 may still be awaiting receipt. Sales with no assigned technician remain in scheduling after customer confirmation.

Gross customer settlement is distinct from cash received after withholding. Actual expenses include recorded sales/technician costs, vendor payments, manual Finance expenses, and paid Finance requests linked by QuoteID. Estimated quote costs are excluded. Manual Finance income does not settle the sales invoice; customer settlement remains sourced from Payments (or legacy PaidAmount when no payment rows exist). Unconfirmed proposals are excluded from the outstanding summary; confirmation is evidenced by a customer PO, payments, assigned technicians, or a confirmed/closed sales status. Cash figures are not accounting profit.

Drawer tabs show overview, items/Serials, job photos with Serial groups, document links/report metadata, cash entries, and SalePro Timeline. Source program links open each program's entry page; users can copy the quotation number for lookup. Photos/documents keep their existing access permissions. Only HTTPS links are rendered. The board does not publish reports, expose passwords, or modify Warranty lookup.

Validation: `node --test tests/workboard.test.cjs tests/sale-payment-core.test.cjs` plus isolated browser fixtures; no live business mutations.
