# Plan: Arrival ID badge + secure document review

No changes have been made. Every database, storage and access-rule step below waits for your explicit approval.

## What exists today (checked)
- Accounts: sign-in, role choice (employer or locum), and a protected roles table with a secure `has_role` check. An `account_status` field exists (active or suspended). There is no approval state.
- Locum details: PSI and GPhC numbers are stored, and admins plus employers the locum applied to can read them. The locum profile page is still a placeholder.
- Photos and files: no profile photo field and no file storage exist yet.
- Admin page: placeholder only. No account is an admin yet; you would need to give one email the admin role yourself.
- Reusable pieces: form fields, the empty, loading and error states, page headers, the report and moderation pattern, notifications (written by the database), and the protected-page wrapper.

## Feature 1: Arrival ID badge
- A "My arrival badge" card on the locum dashboard, made for phones. It shows:
  - profile photo
  - first name and surname
  - PSI number
  - two separate labels: "Identity and documents reviewed by Locum4U" (once an admin approves) and "PSI registration: self-declared, not independently checked"
  - a QR code
- The PSI number is never shown as verified. A "PSI verified" state is added only if you later name a real check, such as an admin looking it up on the public PSI register and recording the date and who checked.
- The QR code opens a public page at `/verify/<random token>`. It shows only the photo, name, PSI number, review status, review date, and the date the badge expires. It never shows documents, addresses, email or phone. Tokens are random, can be cancelled, and the locum can create a new one. The page is not indexed by search engines.
- The QR image is made in the browser by a free open-source library, so no paid service is needed.

## Feature 2: Document upload and admin review
- Categories: proof of address, photo ID, CV, Garda vetting, PSI certificate.
- Admins choose which categories are required for each account type.
- Each document can be Missing, Pending, Approved, Rejected (with a reason), or Expired. A document is Expired when its expiry or review date has passed.
- People can upload a replacement. The older file is kept until an admin decides, then deleted after a set number of days.
- Locums and employers each get a "Documents" page with a checklist. Admins get a review queue: open the file through a short-lived private link, approve, reject with a reason, or set an expiry date.
- An account counts as "approved" when all its required documents are approved and an admin has approved the account.

## Approval is required (confirmed)
- A locum cannot apply for a shift until their account is approved. An employer cannot publish a shift until their account is approved.
- The database enforces this, so it holds even if someone bypasses the app. The existing application check and shift-publishing check each get one extra rule, and every other rule stays as it is.
- Employers can still save drafts while waiting for approval. Applications and shifts that already exist are not changed.
- The app also explains why the Apply or Publish button is unavailable and links to the Documents page. This is just a helpful message; the database is what actually enforces the rule.
- Tests prove that an unapproved locum's application is refused, an unapproved employer's publish is refused, and both succeed once the account is approved.
- Every upload, view, approval, rejection and deletion is written to an audit log that can only be added to, never edited.

## Access rules (enforced by the database, not just hidden in the app)
- Private storage only. Each file sits in a folder named after its owner. Only the owner and admins can open it, and admins only through links that expire after about 60 seconds.
- Employers and pharmacies can never open locum documents, even after an application. They only see the badge-level status.
- Only admins can change a document's status, through secure database functions that check the admin role and write the audit entry. Owners can upload and replace their own files, but cannot mark them approved.
- Files must be PDF, JPG or PNG, up to 10 MB each.
- The public badge page reads through a single narrow database function that returns only the minimum fields for a valid, active token.

## Decisions needed from you
1. Confirmed: approval is required before applying or publishing.
2. Who gets the admin role? Please give the email address.
3. Retention: how long to keep rejected or replaced files, and documents of closed accounts? I suggest 30 days and 12 months.
4. Should the badge use the profile photo or the approved photo ID image? I recommend a separate profile photo that admins approve, so ID documents never appear publicly.
5. Is a Garda vetting date needed for all locums, or only some?

## Risks
- Showing the PSI number on a public page discloses it. It is already on the public PSI register, but I can hide it until the pharmacy scans the code if you prefer.
- An old screenshot of a badge could be reused. Badges expire and the scan page shows the live status, which limits this.
- Garda vetting documents and ID copies are sensitive personal data. They should be kept for as short a time as possible, and the privacy page needs updating.
- Some core screens are still unfinished (locum profile, admin page). This work would build parts of them.

## Technical details (for approval)
- New tables, each with access grants and access rules:
  - `document_types` (category, account role, required flag, needs-expiry flag; admin-managed)
  - `user_documents` (owner, type, file path, status, rejection reason, expiry and review dates, reviewer)
  - `document_audit` (add-only)
  - `badge_tokens` (owner, token, active flag, expiry)
- New fields on `profiles`: `avatar_path`, `avatar_status`, `approval_status`, `approved_at`.
- Two private storage buckets, `documents` and `avatars`. File access rules check that the folder name matches the signed-in user's ID, with an admin exception.
- New secure database functions: `admin_review_document`, `public_badge(token)` (the one function the public badge page may call), and `is_account_approved`. `validate_application` (on insert) and `validate_shift` (when the status becomes open) gain one `is_account_approved` check each. The rest of their logic stays the same.
- Signed file links are created on the server after confirming the admin role.
- Tests:
  - database scripts proving owner, admin, employer, other-user and signed-out access (employer is denied documents; signed-out sees only badge fields)
  - unit tests for status and expiry rules
  - a browser walkthrough: upload, admin approve or reject, badge scan

## Steps once approved
1. Apply the database and storage changes, including the approval rule (only after your explicit OK).
2. Documents page and admin review queue.
3. Profile photo and the badge card.
4. Public verification page and QR code.
5. Tests, then a check on phone and desktop.
