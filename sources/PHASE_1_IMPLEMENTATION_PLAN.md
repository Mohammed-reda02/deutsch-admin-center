# Phase 1 — Central Admin Implementation Plan

**Status:** Proposal only — awaiting Owner review and explicit approval  
**Date:** 2026-12-17  
**Repository:** `Mohammed-reda02/deutsch-admin-center`  
**Planning branch:** `planning`  
**Related baseline:** Phase 0 plan, audit findings, and final review  
**Student-app baseline branches:** `pre-admin-center-backup-2026-12-17` in A1, A2, and B1

---

## 1. Purpose and non-negotiable constraints

Build one private central dashboard for managing learning content in A1, A2, and B1, without forcing the three student apps into one design or changing their working behavior prematurely.

The Owner confirmed that the platform is a free personal/educational aid for classmates, with no paid subscriptions or content sales. Therefore:

- The implementation target is **zero additional spending**.
- Use only currently available free tiers: Vercel Hobby and Firebase Spark, if the actual account plans and quotas permit the required workload.
- Do not enable billing, paid add-ons, paid APIs, paid databases, or plan upgrades.
- Do not enter payment details or accept a paid trial for this project.
- If a proposed feature cannot be delivered within free-tier limits, stop and present a no-cost alternative. If none is safe, defer the feature rather than create a bill.
- Free-tier use is subject to provider terms, quotas, and possible service limits. This plan cannot guarantee uninterrupted service or zero cost if an account owner independently enables billing or adds paid services. Keep billing disabled and review usage.
- The dashboard must remain optional. The existing student apps must continue to work if the central dashboard is unavailable or the idea is cancelled.

The backup branches created on 2026-12-17 are recovery checkpoints, not a replacement for normal Git history. Do not delete or overwrite them.

## 2. Decisions already confirmed

1. One central administration repository: `Mohammed-reda02/deutsch-admin-center`.
2. Three managed projects: A1, A2, and B1.
3. One Owner account controlled by the repository owner.
4. Assistants may prepare content drafts and submit them for review.
5. Assistants cannot publish, archive, restore, permanently delete, manage users, or change system settings.
6. Every Assistant change requires explicit Owner approval before it reaches a student-facing branch.
7. Keep project content, schemas, UI, themes, and special behavior independent.
8. Keep student progress, exam attempts, unfinished exams, and visitor/local progress separate from admin content.
9. Do not modify student apps, Firebase rules, production branches, Vercel settings, or deployments without separate explicit approval.
10. No paid service or billing without separate explicit approval; the current project goal is to avoid payment entirely.

## 3. Proposed architecture

### 3.1 Central web application

- A private dashboard hosted on Vercel Hobby, subject to current Hobby terms and quotas.
- A small server-side API implemented in the same repository and deployed with the dashboard.
- No separate paid backend, worker platform, hosted database, or third-party automation service.
- The UI may be static where possible; privileged operations must go through server-side endpoints.
- Student apps remain separate and do not import dashboard UI or dashboard runtime code.

### 3.2 Identity and role checks

Preferred initial option, subject to a verification gate:

- Use Firebase Authentication only if an existing no-cost provider configuration can be reused safely.
- Use server-side Firebase Admin verification for incoming identity tokens.
- Keep role and project scope in server-controlled records, not in browser state or user-editable profile fields.
- The server must look up the current role on every privileged request. Hiding a button is not authorization.
- The Owner account is explicitly allow-listed during initial setup. Assistant accounts are added by the Owner only.
- Disable an Assistant by changing the server-controlled user record; every subsequent request must be denied.
- If the existing Firebase project cannot support this safely within Spark, evaluate a no-cost alternative before proceeding. Do not enable billing.

**Open prerequisite:** Confirm the actual Firebase Auth providers, deployed rules, billing plan, and usage for each relevant Firebase project. Do not assume that repository files prove deployed configuration.

### 3.3 Server-side GitHub access

- The browser never receives a GitHub write token, GitHub App private key, or repository credential.
- Initial implementation may use a narrowly scoped fine-grained GitHub credential stored only in Vercel server-side environment variables, if its permissions can be limited to the three required repositories and required content operations.
- Prefer the minimum required repository permissions (read/write Contents; add any other permission only if a documented API operation requires it).
- Do not place credentials in client JavaScript, HTML, source maps, localStorage, sessionStorage, logs, audit records, or API responses.
- Set an expiration and document a safe rotation procedure. Never ask the Owner to paste a secret into a chat or commit it to Git.
- A GitHub App may be considered later only if it remains free and does not add unnecessary operational complexity.

### 3.4 Data storage

Use the smallest existing no-cost storage option that passes the security and quota checks. The preferred candidate is an existing Firebase Firestore project on Spark, but this is **not approved as final** until account-level verification.

Logical records:

- `adminUsers/{uid}`: role, active status, allowed project IDs, created/updated timestamps.
- `reviewRequests/{requestId}`: project ID, content type, target ID, operation, proposed payload or staged file set, base commit SHA, submitter UID, status, timestamps.
- `auditEvents/{eventId}`: actor UID, role, project, action, request ID, affected paths, base/result commit SHAs, outcome, timestamp.
- `contentArchives/{archiveId}` (or equivalent version references): archived item metadata and recoverable prior content where required.
- `systemConfig`: approved repository/branch/path mapping identifiers only. Never store secrets here.

This is a logical model, not a final Firestore schema. Collection layout and rules must be designed and tested before any live write.

Student progress collections must not be reused for these records.

## 4. Project mapping and content adapters

The server must use a fixed allow-list, not repository names or branches supplied freely by the browser.

| Project ID | Repository | Working source branch | Primary content paths |
|---|---|---|---|
| A1 | `Mohammed-reda02/spektrum-deutsch-a1` | `website-url` | `data/book/Kapitel.json`, `data/quiz/Fragen.json`, `data/shortcuts/shortcuts.json` |
| A2 | `Mohammed-reda02/spektrum-deutsch-a2` | `website-url` | `data/book/Kapitel.json`, `data/quiz/Fragen.json`, `data/shortcuts/shortcuts.json` |
| B1 | `Mohammed-reda02/deutsch-spektrum-b1` | `website-url` | `data/book/Kapitel.json`, `data/quiz/Fragen.json`, `data/shortcuts/shortcuts.json` |

Each project gets an explicit adapter for its own schemas and any project-specific behavior. Shared UI components may be reused only where they do not erase project differences.

The first supported content scope should be limited to the three confirmed GitHub-backed JSON files. Do not silently include every editor feature in the first release.

Separate later work items:

- Dictionary base data and device-local additions.
- Custom inline lesson HTML and its sanitization policy.
- Any other content or generated assets discovered during the final implementation inventory.

Dictionary additions currently live in device-local browser storage. Before centralizing them, design an export, review, deduplication, and reconciliation process. No existing local additions may be silently overwritten or discarded.

## 5. Permission model

| Action | Owner | Assistant |
|---|---:|---:|
| Sign in and view allowed project content | Yes | Yes |
| Create a draft | Yes | Yes |
| Edit own pending draft | Yes | Yes |
| Submit draft for review | Yes | Yes |
| View own requests and their status | Yes | Yes |
| View all requests | Yes | Only if explicitly allowed by policy |
| Approve/reject Assistant request | Yes | No |
| Publish approved change | Yes | No |
| Archive content | Yes | No |
| Restore archived content | Yes | No |
| Permanently delete content | Yes | No |
| Manage Assistant accounts and scopes | Yes | No |
| Change repository/system settings | Yes | No |
| View full audit log | Yes | No |

Server authorization must enforce this matrix for every endpoint. The server must not accept a role, repository, branch, or project scope as authoritative merely because the browser sent it.

Owner approval must be tied to the exact reviewed request version and proposed file set. Editing a request after approval invalidates that approval.

## 6. Main workflows

### 6.1 Assistant draft

1. Assistant signs in.
2. Server verifies identity, active status, role, and project scope.
3. Dashboard loads only the allowed project's content through read-only server operations.
4. Assistant creates or edits a draft.
5. Server validates the request and stores it as `pending`.
6. No student-facing Git branch is changed.
7. Assistant sees the request ID and pending status.

### 6.2 Owner review and approval

1. Owner opens the review queue.
2. The screen shows project, content type, affected IDs/paths, submitter, submission time, base commit, and a readable before/after diff.
3. Owner can reject with a reason or approve the exact version.
4. Before publishing, the server fetches the current branch head and verifies that the request's base commit is still current.
5. If the branch has moved, publishing stops. The request must be refreshed and reconciled; never overwrite newer work silently.
6. The server validates the complete file set again.
7. The server creates one Git tree and one commit containing the entire approved file set, then advances the intended branch using a non-force, expected-head update.
8. If the branch update fails or the expected head no longer matches, report failure and do not claim success.
9. Store the resulting commit SHA and final outcome in the audit trail.

A multi-file request must not be published as a sequence of independent Contents API file updates. The target is one atomic Git commit so students do not receive a half-updated group of files.

### 6.3 Production deployment

Content publication and application deployment are separate operations.

- Phase 1 must not automatically deploy the student apps to production.
- Use a preview or a non-production test path for validation where available within the free plan.
- Any merge to a production branch or production deployment requires separate Owner approval.
- Never trigger production deployment merely because an Assistant request was approved.

### 6.4 Delete, archive, and restore

- Assistant deletion requests are represented as proposals only.
- Owner archive is the preferred reversible action.
- Archive records must preserve enough information to restore the item and identify its original location/version.
- Permanent deletion is a distinct Owner-only action with a clear target summary and a second confirmation.
- Record the actor, target, reason, previous version reference, and outcome.
- Do not implement bulk destructive actions in the first release.

### 6.5 Failure and recovery

- Every write endpoint returns an explicit success or failure result.
- A failed GitHub request must never be shown as a successful publication.
- If a Git commit is created but the branch ref update fails, retain the commit SHA in the error/audit record; the live branch remains unchanged.
- Keep the three dated backup branches intact.
- Rollback must be an Owner-approved new commit that restores a known prior version; do not force-push or rewrite branch history.
- If the central dashboard is unavailable, the existing learning sites remain available and their current student-facing content remains unchanged.

## 7. API boundary proposal

Names are illustrative and must be finalized during implementation review. Every endpoint requires server-side authentication and authorization.

| Endpoint purpose | Assistant | Owner |
|---|---:|---:|
| Read allowed project content | Yes | Yes |
| Create/update pending request | Yes | Yes |
| List own pending requests | Yes | Yes |
| List all requests | No by default | Yes |
| Approve/reject request | No | Yes |
| Publish approved request | No | Yes |
| Archive/restore | No | Yes |
| Permanently delete | No | Yes |
| Manage users/scopes | No | Yes |
| Read audit log | No | Yes |

The browser must not call GitHub write APIs directly. All repository writes go through the server after role, project, schema, and base-version checks.

## 8. Validation and security requirements

Before a request can be stored or published:

- Validate project ID against the fixed allow-list.
- Validate content type and destination path against the project's adapter.
- Validate JSON syntax, required fields, IDs, references, and schema constraints.
- Detect duplicate IDs and cross-project targets.
- Preserve ordering where ordering is meaningful.
- Treat custom HTML as untrusted input; do not publish it until a safe sanitization strategy is agreed and tested.
- Enforce request size limits to avoid accidental quota exhaustion.
- Rate-limit or otherwise bound repeated expensive operations within the available free-tier capabilities.
- Use CSRF protection where cookie-based sessions are used; validate origin and session state.
- Do not expose stack traces, tokens, service-account credentials, or internal configuration to the client.
- Keep logs useful but free of secrets and student personal data.
- Test that direct API calls by an Assistant cannot approve, publish, archive, restore, delete, or manage users.

## 9. Zero-cost operating guardrails

- Vercel Hobby only; no Pro upgrade.
- Firebase Spark only; no Blaze upgrade and no billing activation.
- No paid email, SMS, analytics, logging, AI, storage, or database provider.
- Avoid unnecessary scheduled functions, background jobs, and repeated polling.
- Prefer manual Owner review and on-demand reads/writes over always-running services.
- Set conservative request and payload limits.
- Monitor free-tier quotas and stop non-essential admin operations before a quota is exhausted.
- If a free quota is exceeded, allow the admin feature to pause safely; do not automatically upgrade or switch on billing.
- Do not promise that provider free tiers are unlimited. The app should fail safely and remain non-destructive when a quota or rate limit is reached.
- Before enabling any new provider feature, confirm that it is included in the free tier and does not require a paid plan or payment method.

## 10. Implementation sequence — proposed, not started

### Phase 1A — Pre-implementation verification
- Confirm deployed Firebase rules, Auth providers, plan, and usage.
- Confirm Vercel Hobby project limits and whether server functions/environment variables fit the proposed design.
- Confirm GitHub fine-grained credential scopes and expiry without exposing the secret.
- Confirm the Owner identity and initial Assistant policy.
- Complete the final per-project schema and CRUD mapping.
- Decide whether the first release covers lessons, exam questions, and shortcuts only.

**Gate:** No code until the Owner accepts the verification results and this plan.

### Phase 1B — Secure foundation in the central repository
- Create the central app shell and project allow-list.
- Implement sign-in verification and server-side role resolution.
- Add server-only GitHub read access.
- Add safe error handling and minimal audit events.
- Do not connect student-app write operations yet.

**Gate:** Security tests pass before enabling any write endpoint.

### Phase 1C — Read-only integration
- Read the three supported JSON files for each project.
- Display project-specific content without changing it.
- Test project mapping and ensure no cross-project reads.
- Validate that the student apps and production branches remain untouched.

**Gate:** Owner confirms read-only content matches the source repositories.

### Phase 1D — Draft and review workflow
- Add request creation and pending status.
- Add project/content-scoped before/after diff.
- Add Owner approve/reject controls.
- Test that Assistant cannot bypass the review queue.

**Gate:** No repository publication until all authorization and review tests pass.

### Phase 1E — Owner-only atomic publishing
- Implement server-side validation and base-commit check.
- Implement single-commit multi-file publishing.
- Record resulting commit SHA and outcome.
- Test stale-base rejection, API failures, and branch-update failures.
- Publish only to the approved working branch after a separate explicit authorization for this stage.

**Gate:** Do not merge to `main` or deploy production.

### Phase 1F — Recovery and limited pilot
- Implement Owner-only archive/restore only after reversible behavior is tested.
- Keep permanent deletion disabled until its recovery and audit behavior is proven.
- Run a small pilot with test accounts and non-production test data.
- Document rollback and support procedures.

**Gate:** Owner reviews pilot results before any student-facing rollout.

## 11. Required test matrix

| Test | Expected result |
|---|---|
| Unauthenticated request to protected endpoint | Denied |
| Assistant requests Owner-only endpoint directly | Denied server-side |
| Assistant edits a draft | Pending request updated; live branch unchanged |
| Assistant tries to publish | Denied; no GitHub write |
| Assistant tries to change role/scope | Denied |
| Assistant targets an unassigned project | Denied |
| Browser submits an arbitrary repository or branch | Rejected; fixed mapping is used |
| Invalid JSON or invalid schema | Rejected before publication |
| Duplicate content ID | Rejected or explicitly reconciled |
| Owner rejects a request | No live content change; reason recorded |
| Owner approves an unchanged-base request | One atomic commit; resulting SHA recorded |
| Base branch changes after draft creation | Publish blocked pending reconciliation |
| One file in a multi-file request is invalid | Entire request rejected; no partial publication |
| GitHub API fails before ref update | No success message; error recorded |
| Branch ref expected-head check fails | Live branch unchanged; conflict reported |
| Firestore quota/rate limit is reached | Safe failure; no automatic paid upgrade |
| Central dashboard is unavailable | Student apps continue serving existing content |
| Rollback requested | New restoring commit; no force-push |
| A1/A2/B1 differences | Each project retains its own content and behavior |

## 12. Migration and compatibility rules

- Do not remove the current admin interface from any student app during the initial central-dashboard pilot.
- Do not change student app HTML, CSS, JavaScript, Firebase rules, or data files as part of the central app foundation.
- Do not migrate student progress, exam attempts, active exams, or guest/local progress.
- Do not centralize dictionary additions until local exports and reconciliation are designed and tested.
- Do not alter existing protected-content behavior until deployed usage and rules are verified.
- Keep a project-by-project migration checklist and compare each result with the dated backup branch.
- If the central dashboard is cancelled, leave the student apps on their existing branches and continue using the backup branches as recovery references.

## 13. Open prerequisites and risks

These remain unresolved and must not be represented as verified:

1. Actual deployed Firestore rules for A1, A2, and B1.
2. Actual Firebase Auth provider setup, billing plan, and current usage.
3. Whether protected content or other uninspected collections are used in deployed apps.
4. Exact GitHub token scopes, expiry, and safe rotation procedure.
5. Whether the Abacus admin-key endpoint is still required for visit-counter functionality.
6. Final schema differences for every editable content subtype.
7. Whether the proposed server-side workload fits the current Vercel Hobby limits at expected usage.

If any prerequisite requires a paid feature, stop and redesign or defer that part.

## 14. Approval checklist

The Owner should approve or request changes to each item before implementation:

- [ ] Zero-cost-only constraint and no billing activation.
- [ ] Vercel Hobby + Firebase Spark as the intended free-tier baseline, subject to verification.
- [ ] Firebase Authentication as the candidate identity provider, subject to verification.
- [ ] Server-side authorization and server-only GitHub credentials.
- [ ] Owner/Assistant permission matrix.
- [ ] First release scope: lessons, exam questions, and shortcuts only.
- [ ] Atomic Git commit publishing to the approved working branch.
- [ ] Preview/testing without production deployment.
- [ ] Dictionary migration deferred until export/reconciliation is ready.
- [ ] No student-app changes until a separately approved migration stage.
- [ ] Recovery branches retained and rollback performed by new commits, never force-push.

**Current status:** This is a proposal only. No application code, Firebase rules, Vercel settings, secrets, student-app files, production content, or deployments have been changed by creating this document.

**Next action after review:** The Owner may approve the plan, request edits, or cancel the central-dashboard idea. Approval of this document alone should not authorize paid services, production deployment, or changes to the student apps; those remain separate approval gates.
