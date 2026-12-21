# Customer document number registry

## Behavior

- Opening an ordinary customer-document preview reads the registry only. It never increments CustDocCounter or writes CustDocNo_<QuoteID>. Unconfirmed previews display a draft watermark and no invoice number.
- The preview print button opens a confirmation dialog showing document type, quote/customer, document date and proposed number. A checkbox confirms review. Confirmation commits the number, even if the user subsequently cancels the browser print dialog.
- Full document numbers and document dates are stored in CustomerDocuments, not recomputed from the current year or Company settings. Reprints load the same number/date. Each document type must be confirmed. The first confirmation fixes the family's numbering month, sequence and format across IV/RV/TAX variants. A later receipt retains that family month in its number while storing its own actual document date. Historical full numbers remain unchanged.
- A script lock covers fresh reads, duplicate/stale checks and one registry-row write. New numbers use IV{BB}-{MM}-{NNN}, such as IV69-12-001 then IV70-01-001. Each YYYY-MM bucket starts at 001. The next sequence is the maximum of monthly registry history (including void numbers) and matching historic monthly document numbers, plus one. Legacy global counters/reservations do not carry forward into new monthly buckets. Failed writes do not separately advance a counter. Request IDs support idempotent recovery after an uncertain response.
- A print request is recorded before opening the final print document. This proves the request to print, not successful physical printing.
- Only the sale who currently owns the quote or Admin may confirm/print. Issuance requires a ready quote and an existing customer PO or approved PO waiver. Admin alone may void a number family, with a reason and current revision. Voided numbers remain visible and are never reused.
- Cancellation here affects the document-number registry only. It does not reverse payments, VAT records, stock or the customer's PO. Any business/accounting reversal follows its existing workflow.
- Billing notes and abbreviated receipts retain their existing issue/approval workflows. This feature covers ordinary delivery/invoice, tax invoice, receipt and temporary delivery documents in the PO document editor.

## Dedicated management page

Open **จัดการหมายเลข Invoice** in the SalePro sidebar. The full page supports month, document type, status and text search, audit history, Admin voiding with a reason, and links to review legacy records. It does not provide raw counter edits or number reuse. The preview editor can also open a compact registry dialog.

## Legacy numbers

- Existing CustDocCounter and CustDocNo_<QuoteID> entries remain unchanged. Unreviewed legacy reservations appear in the registry without writing or renumbering them.
- For an existing printed document, Admin confirms the exact old full number and date with a reason/evidence. The system cannot infer the historical year from the old sequence alone. If an existing SalesTaxInvoices entry exists, its tax-invoice number/date must match.
- If an invoice exists without a legacy sequence mapping, Admin supplies the verified historic sequence explicitly.
- If a legacy slot was only previewed, Admin may mark that reservation void with a reason. It stays in history; the sequence is not reused. A slot associated with an existing tax invoice must be adopted before it can be voided.
- Orphan reservations whose original quote was deleted are shown to Admin and may be explained/voided without deleting legacy rows.

## Deployment

1. Update the verified SalePro backend project, not the unrelated Dongroups website form backend. The previously recorded SalePro editor is https://script.google.com/u/1/home/projects/1dOb6bsigdtQp7X0xfVM8ivZqgCrb7mHEPJtUc2LtFJmgNkNVAqjze6Fh/edit . Verify its spreadsheet ID and current source before changing it.
2. Code.gs and SalePro-AppsScript-FULL.gs contain identical complete backend code. CustomerDocuments.gs is included in those bundles; do not add another duplicate definition alongside a full bundle.
3. Deploy a new version of the existing backend with its URL, execute-as account and access settings unchanged. No public endpoint or broader permissions are required. The existing authenticated gateway forwards the new action without modification.
4. Publish the frontend and reload every open SalePro tab. The new UI fails closed if the backend does not recognize customerDocuments. Older cached clients still contain the old print implementation and must be refreshed.
5. CustomerDocuments is created using the existing sheet helper on first access. No historic invoice is automatically issued, adopted, cancelled or renumbered during deployment.

Current implementation status: code and isolated tests are ready. The recorded SalePro editor requires Google to reverify admin@dongroups.com; no backend change or live customer-number allocation has been made in this task. Frontend/backend source is prepared for publication; deploying the live Apps Script backend remains required.

## Verification

`node --test tests/customer-documents.test.cjs tests/customer-documents-browser.test.cjs`

The server tests use an in-memory sheet/lock harness. The browser test runs against that harness over localhost, with printing intercepted. It checks unconfirmed preview/cancel, blocked popups, double clicks, actual confirmation, reprints, lost-response recovery, Admin voiding and audit history. A renderer test checks actual customer-document HTML retains its frozen identity despite format/hardware/year changes. No production database records, customer numbers or emails are created by these tests.

The focused regression suite passed 68 tests, including the browser confirmation flow, document rendering, legacy numbering, stock protection, ordinary tax-inclusive documents, quotation/contract numbering and abbreviated-receipt layouts. A broader run exposed 19 pre-existing failures in calendar-tracker-source, mail-flow, manual-draft-save and tech-document-preview tests; the same 19 failures were reproduced on isolated HEAD code. These unrelated implementations were not changed.
