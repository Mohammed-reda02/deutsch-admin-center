# MVP Execution Plan — Deutsch Admin Center

**Status:** Planning update only — implementation has not started  
**Date:** 2026-12-17  
**Repository:** `Mohammed-reda02/deutsch-admin-center`  
**Planning branch:** `planning`  
**Purpose:** Reduce the first release to the smallest useful, safe, free-tier implementation that gets the admin website and its backend running.

> This MVP plan supersedes the broader proposed implementation sequence in the earlier Phase 1B design wherever the two conflict. The detailed lifecycle and advanced architecture documents remain reference material for optional future features; they are not a checklist that must be completed before the first release.

---

## 1. The first-release goal

Deliver one working central admin website where the Owner can:

1. Sign in securely with the already-enabled Google Sign-In / Firebase Authentication.
2. Open the A1, A2, or B1 project from one dashboard.
3. Read the existing content from the approved content files.
4. Add, edit, and remove supported content through the admin interface.
5. Preview the proposed result before applying it.
6. Save/publish an approved change through the server-side backend, with a clear success/failure result.
7. See a basic record of changes made through the admin website.

The website and backend must work for the Owner alone. There is no dependency on an Assistant or a second user.

## 2. Initial-release scope

### Included

- **Owner-only access:** one explicitly bootstrapped Owner account. No public admin registration and no automatic promotion of the first person who signs in.
- **Frontend:** a straightforward dashboard, project selector, content list, editor, preview, and clear operation feedback.
- **Backend:** server-side API routes in the same Vercel project. The browser must not perform privileged GitHub or Firestore writes directly.
- **Authentication:** Firebase Google Sign-In; the server verifies the Firebase ID token on every protected API request.
- **Authorization:** server verifies the current Owner record and denies missing, disabled, malformed, or unauthorized identities.
- **Project adapters:** fixed server-side allowlist for A1, A2, and B1. Keep each project's schema and differences intact.
- **Content source:** initially inspect and support the existing lesson, quiz, and shortcut JSON files:
  - `data/book/Kapitel.json`
  - `data/quiz/Fragen.json`
  - `data/shortcuts/shortcuts.json`
- **Content operations:** Owner-only add, edit, and remove, with validation and a preview before publishing.
- **Safe publishing:** backend-only GitHub access; verify the target branch/version before writing; record the resulting commit and outcome. Do not silently report success if GitHub rejects or partially applies an operation.
- **Basic change history:** enough information to identify the Owner action, project, affected file/content, timestamp, reason/note if supplied, and result.
- **Basic dashboard:** project cards and useful content/operation status only. No analytics project is required to make the content-management workflow work.
- **Responsive layout:** usable on desktop and mobile.
- **Testing:** authentication, authorization, content validation, read/write failures, and a full Owner add/edit/remove flow against a safe test branch before any production use.

### Deferred — not required to launch the first working version

- Assistant accounts, invitations, project scopes, shared queues, and assistant request workflows.
- Separate approval/rejection lifecycle for Assistant proposals. Since the first release is Owner-only, the Owner edits and explicitly publishes their own changes.
- Advanced comments, comment edit history, and discussion threads.
- Advanced three-way stale-content reconciliation UI. Keep a basic pre-publish version check; if the source changed, stop and show an error rather than overwrite it.
- Full publish/retry/rollback timeline, automated multi-file recovery orchestration, and advanced recovery dashboard. Keep a recoverable Git history and a documented manual recovery path for the MVP.
- Advanced audit search, export, recycle bin, 30-day retention workflow, and storage-capacity alerts.
- Live rendering preview that exactly embeds each student website. Start with a reliable content preview/diff; defer a full in-app student-site renderer if it adds significant complexity.
- Dictionary migration or dictionary editing, including localStorage reconciliation.
- Visit analytics, registered/guest user analytics, print metrics, lesson-open metrics, exam metrics, historical charts, and Abacus integration.
- `protectedContent`, content locking, and the old login-required content-access design. These are optional legacy/future topics and must not block the MVP.
- Student progress, exam attempts, unfinished exams, student authentication changes, and student-app sync changes. They are outside this admin MVP.
- App Check / reCAPTCHA setup until the final approved Vercel domain and free-tier feasibility are known.
- Any paid service, paid add-on, billing activation, or trial.

Deferred features are not deleted from the project history. They can be reconsidered later when there is a real need.

## 3. Non-negotiable safety boundaries

- Do not edit student-app code, content, branches, Firebase rules, or production deployments as part of the admin website build.
- Do not delete or replace B1 or turn it into E2. The Owner will handle that content change separately later.
- Preserve the three existing backup branches: `pre-admin-center-backup-2026-12-17`.
- Keep the existing Firebase Spark plan and Vercel Hobby plan. No billing, upgrade, or paid trial.
- Keep Firebase client Security Rules deny-all. Server-side Admin SDK access, if used, must be guarded by explicit server-side authentication and authorization because Admin SDK bypasses Firestore Rules.
- Never put GitHub/Firebase privileged credentials in browser code, bundles, source maps, localStorage, sessionStorage, API responses, or logs.
- Do not ask the Owner to paste tokens, passwords, recovery codes, or private keys into chat.
- No deployment to production and no publishing to a student-facing branch without separate explicit approval.
- If a required feature cannot be delivered safely within the free plans, stop and present a free alternative or defer it.

## 4. Proposed implementation sequence

Each stage is a small checkpoint. Inspect and report the exact files and changes before implementation; obtain the Owner's explicit approval for that stage before editing code or changing services.

### Stage A — Repository and runtime baseline

- Inspect the current `deutsch-admin-center` repository and its `planning` branch.
- Confirm framework, existing files, scripts, and current app state.
- Propose a dedicated implementation branch in the admin repository (suggested name: `mvp`); do not change `main`.
- Identify the smallest app structure that fits the existing repository. Do not add dependencies unless required.

**Exit condition:** a short baseline report and an approved implementation branch.

### Stage B — Admin website shell

- Build the responsive dashboard shell and project selector.
- Add clear loading, empty, and error states.
- Use mock/read-only data initially; do not write to student repositories yet.

**Exit condition:** the admin interface runs locally and the Owner approves its basic layout.

### Stage C — Owner authentication and server guard

- Integrate the existing Firebase Authentication Google provider.
- Verify ID tokens on the server.
- Implement an explicit one-time Owner bootstrap; never make the first signed-in user Owner automatically.
- Deny all protected API requests unless the server confirms the active Owner record.
- Keep Firestore rules unchanged; determine the minimal server-only credential/configuration path before connecting Firestore.

**Exit condition:** signed-out requests are denied; the intended Owner can sign in; no other identity gains admin access by default.

### Stage D — Read-only backend and project adapters

- Add server API endpoints to read the approved A1/A2/B1 content files.
- Keep repository, branch, and file paths in a server-side allowlist.
- Validate each project's own content schema; do not assume all three are identical.
- Do not accept arbitrary repository names, branch names, or paths from the browser.

**Exit condition:** the Owner can select each project and read its content through the backend, with no browser-side GitHub credential or privileged write.

### Stage E — Owner content editing

- Add the content editor for the supported MVP content types.
- Validate IDs, required fields, and project-specific structure.
- Show a preview/diff before saving.
- Add and edit first; test against a safe non-production branch.
- Add removal only with an explicit confirmation naming the exact affected content.
- Record each operation and its outcome.

**Exit condition:** add/edit/remove works correctly against a safe test branch and failures are visible and recoverable.

### Stage F — Free-tier deployment and end-to-end test

- Confirm the Vercel Hobby project setup and environment variables without exposing secrets.
- Add the final Vercel domain to Firebase authorized domains only after the domain is selected and approved.
- Deploy a Preview deployment first, not Production.
- Test sign-in, server authorization, content reads, content writes on the approved test branch, mobile layout, and error handling.
- Keep production deployment and student-facing publishing as separate approval gates.

**Exit condition:** the Owner can use the complete MVP in a Preview deployment without paid services or changes to student apps.

## 5. Decisions still needed before the relevant stage

These are intentionally limited to decisions that block implementation:

1. **Admin implementation branch:** suggested `mvp` in `deutsch-admin-center`; confirm before creating it.
2. **Student content write target:** choose a safe working branch for the initial test. Do not assume `main`, `website-url`, or a production branch.
3. **GitHub server credential:** inspect the currently connected GitHub App configuration and decide the least-privilege route. Do not change its installation or permissions without separate approval. Never put a token in chat.
4. **Owner bootstrap:** perform only through a reviewed one-time server-side process after the Owner identity is verified.
5. **Supported content schemas:** confirm the three JSON structures during Stage D before enabling writes. Dictionary remains deferred.

A decision is required only when its stage is reached; it must not become a reason to reopen unrelated future-feature discussions.

## 6. What is deliberately not being investigated now

To keep delivery focused, do not spend MVP time on:

- Whether the old `protectedContent` collection/rules may be useful later.
- Historical protected-content migrations or duplicate legacy storage.
- Student exam-attempt/unfinished-exam cloud sync.
- Old student-app admin gates or Abacus behavior, except where a verified dependency directly blocks the new admin MVP.
- Assistant invitation edge cases.
- Advanced analytics, audit retention, and storage monitoring.

If one of these is later shown to directly block an MVP operation, report only that specific blocker and its smallest safe resolution.

## 7. Current status

- Planning documents and earlier architecture decisions remain preserved on `planning`.
- The Owner has created the separate Firebase project `deutsch-center-admin` on Spark and enabled Google Authentication; Firestore currently has deny-all client rules.
- No admin application code has been changed.
- No Vercel project/settings or deployment has been changed for this repository.
- No GitHub App installation/permission change has been made.
- No A1/A2/B1 student code, content, branches, or Firebase rules have been changed.
- No production action has been performed.

**Next action after Owner approval:** begin Stage A only. Stage A is repository inspection and branch proposal; it does not authorize application-code edits, Firebase changes, Vercel configuration, GitHub permission changes, or deployment.
