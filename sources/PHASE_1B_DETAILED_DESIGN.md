# Phase 1B — Detailed Architecture and Security Design

**Status:** Planning document only — no application code or service configuration changed  
**Date:** 2026-12-17  
**Repository:** `Mohammed-reda02/deutsch-admin-center`  
**Branch:** `planning`  
**Scope:** Design for the central admin application only; A1/A2/B1 remain unchanged  
**Approval boundary:** This document does not authorize Phase 1C implementation, Firebase changes, Vercel configuration, GitHub permission changes, deployment, or student-app changes.

---

## 1. Purpose

Define the smallest safe architecture for a central dashboard that manages A1, A2, and B1 learning content while preserving their differences and enforcing Owner/Assistant permissions on the server.

The approved activity at this step is design and planning only. No code, secrets, service settings, Firebase rules, branches, student content, or deployments are to be changed.

## 2. Confirmed constraints

- The platform is a free personal/educational aid; no paid subscriptions or content sales.
- Target only the currently available Vercel Hobby and Firebase Spark plans.
- No billing activation, plan upgrades, paid trials, paid add-ons, or payment details.
- If a required feature cannot safely fit within free limits, stop and propose a no-cost alternative or defer it.
- One Owner has full authority.
- Assistants can prepare and submit drafts, proposed edits, and proposed content removals, but cannot approve or publish them.
- Every Assistant operation requires an explanation/reason and explicit Owner approval before it reaches a student-facing branch or causes a deletion.
- A1, A2, and B1 remain separate projects with their own data, schemas, themes, and special behavior.
- Student progress, exam attempts, unfinished exams, and visitor/local progress are outside the admin content workflow.
- The central dashboard must remain optional; existing student apps must continue working if it is unavailable.
- Do not change `main`, student-app code, Firebase rules, Vercel settings, production branches, or production deployments without separate explicit approval.
- Existing backup branches `pre-admin-center-backup-2026-12-17` must be preserved.
- Owner-approved product decisions recorded in Section 15 clarify and supersede any earlier provisional permission wording in this document.

## 3. Recommended high-level architecture

### 3.1 One central application

Use `deutsch-admin-center` as the only admin application repository.

- Frontend: dashboard UI, project selector, editors, review queue, audit views.
- Backend: server-side API routes in the same Vercel project.
- Privileged actions must pass through the backend.
- The browser must never call GitHub write APIs directly.
- Do not add a separate paid backend, worker, database, or automation platform.

The central dashboard is not a fourth student app and must not require student apps to load its scripts or UI.

### 3.2 Authentication and authorization

Authentication proves who the user is; authorization determines what the user may do.

Recommended request sequence:

1. Browser signs in through an approved identity provider.
2. Browser sends a short-lived identity token to the central API.
3. API verifies the token signature, issuer, audience, expiry, and relevant claims using a supported server-side verification method.
4. API loads the current admin-user record from a server-controlled data source.
5. API checks active status, role, project scope, and requested action.
6. API performs only the authorized operation and records its outcome.

Rules:

- Never accept a role, UID, project permission, or approval decision as trusted merely because the browser sent it.
- Do not rely on hidden buttons, client-side route guards, or sessionStorage for security.
- Re-check the current role on every privileged API request.
- Disabled users must be rejected even if they still possess a valid identity token.
- Owner bootstrap must be explicit and protected; do not automatically make the first visitor an Owner.
- Assistant access must be granted only by the Owner.
- No public self-registration into the admin role.

### 3.3 Identity provider decision — approved direction, implementation checks remain open

The Owner approved Google Sign-In using Firebase Authentication, subject to all of the following:

- Remain on Firebase Spark; no billing activation, paid upgrade, or paid trial.
- Create a new, separate Firebase project for central admin identity and review records; do not reuse an A1/A2/B1 student-app Firebase project.
- Before creating or configuring it, verify that the required Authentication and Firestore design fits Firebase Spark, with billing remaining disabled.
- Keep central admin identity and records isolated from student progress and exam data.
- If the selected Firebase setup cannot support the design safely on Spark, stop and present a free alternative rather than enabling billing.

Do not silently reuse student progress collections or change any student app authentication behavior.

## 4. Role and permission model

| Action | Owner | Assistant |
|---|---:|---:|
| Sign in / sign out | Yes | Yes |
| View permitted project content | Yes | Yes |
| Create a proposed content addition | Yes | Yes |
| Submit an addition with mandatory reason | Yes | Yes |
| Propose an edit to existing content with mandatory reason | Yes | Yes |
| Submit a proposed content removal with mandatory reason | Yes | Yes |
| View own submission status | Yes | Yes |
| Review pending requests and before/after differences | Yes | No |
| Approve / reject a request | Yes | No |
| Publish an approved change | Yes | No |
| Execute an approved content removal | Yes | No |
| Archive / restore content | Yes | No |
| Permanently delete content | Yes | No |
| Manage Assistant accounts and project scopes | Yes | No |
| Change repository mappings or system settings | Yes | No |
| View full audit history | Yes | No |
| Rotate or replace repository credentials | Yes | No |

Every proposed addition, edit, or removal must include a non-empty explanation written by the submitter. The reason is shown to the Owner with the request and recorded in the audit history.

Assistant removal means a proposed removal request only. It must not delete or hide live student-facing content before Owner approval. Owner approval must be explicit, and destructive actions should show the exact affected content before confirmation.

Project scope is a separate restriction from role. An Assistant may be allowed to work on A1 only, A2 only, B1 only, or a defined combination. The API must verify both role and project scope.

## 5. Logical data model

This is a conceptual model, not an approved Firestore schema.

### Admin user
- Identity UID
- Display name
- Role: Owner or Assistant
- Active/disabled status
- Allowed project IDs
- Created/updated timestamps
- Actor who granted or changed access

### Review request
- Request ID
- Project ID: A1 / A2 / B1
- Content type and target content ID
- Operation: create / update / proposed removal
- Proposed payload or staged file set
- Mandatory reason for the change
- Base commit SHA and source version
- Submitter UID and timestamp
- Status: draft / pending / approved / rejected / published / failed / cancelled
- Owner decision, decision timestamp, and optional reason
- Resulting commit SHA when published

### Audit event
- Event ID
- Actor UID and role
- Project and action
- Request ID and affected paths
- Mandatory submitter reason where applicable
- Before/after references
- Base and resulting commit SHAs
- Outcome and timestamp
- Safe error category (never credentials or raw secrets)

Audit history is append-only from the application perspective. Assistants cannot edit or delete audit events. Only the Owner can view the full audit history.

### Archive/version reference
- Project, content type, and target ID
- Previous content/version reference
- Archive actor and timestamp
- Restore status/reference

### System configuration
- Fixed project IDs and approved repository/path mappings
- Approved branch names
- Feature flags and non-secret settings

Never store GitHub credentials in browser-readable documents or ordinary app data.

## 6. Project adapters and content boundaries

The backend must use a fixed server-side allow-list. It must not accept arbitrary repository names, branch names, or file paths from the browser.

Initial mapping to validate:

| Project | Repository | Existing primary content paths |
|---|---|---|
| A1 | `spektrum-deutsch-a1` | `data/book/Kapitel.json`, `data/quiz/Fragen.json`, `data/shortcuts/shortcuts.json` |
| A2 | `spektrum-deutsch-a2` | Same path families; validate its own schemas |
| B1 | `deutsch-spektrum-b1` | Same path families; validate its own schemas |

Each project adapter must define:
- Supported content types and exact file paths.
- Schema validation rules.
- IDs and uniqueness constraints.
- Project-specific fields and allowed operations.
- Serialization and safe diff behavior.
- Any project-specific exceptions.

Do not assume matching filenames mean identical schemas. Dictionary additions are a separate migration because existing additions are stored in device-local browser storage. No dictionary migration should occur until existing additions can be exported and reconciled safely.

## 7. GitHub access and publishing

### 7.1 Credential handling

Preferred direction: a narrowly scoped GitHub App installation credential, if it can be configured without cost or unnecessary complexity. A server-held fine-grained PAT is a fallback only if its access can be restricted to the three required repositories and minimum permissions.

Required controls:
- Credential exists only in server-side secret storage / environment variables.
- No credential in HTML, browser JavaScript, source maps, localStorage, sessionStorage, logs, review records, or API responses.
- Never ask the Owner to paste a secret into ChatGPT or commit it to the repository.
- Use minimum repository access and minimum permissions needed for documented operations.
- Document expiry, rotation, and revocation.
- Do not broaden the current GitHub App's access or change installation permissions as part of this planning step.

The currently connected GitHub App appears to have broad repository access, including repositories beyond the three student projects. This is a least-privilege concern to address before live implementation; its permissions must not be changed without separate approval.

### 7.2 Draft and approval flow

1. Editor loads content through a read-only server endpoint.
2. Client submits a proposed change with project ID, target ID, mandatory reason, and base version.
3. Server authenticates and authorizes the actor.
4. Server validates project mapping, schema, IDs, payload size, and allowed paths.
5. Server stores the immutable proposal as a pending review request. No student-facing branch is changed.
6. Owner reviews submitter, project, content type, timestamp, reason, and a readable before/after diff.
7. Owner approves or rejects explicitly.
8. Before publishing, server re-reads the target branch and compares its current base commit/version with the request's base.
9. If stale, publication is blocked and the Owner must review/reconcile the conflict.
10. If current, server creates one atomic Git commit for the approved multi-file change, or uses a reviewed pull request if that proves safer.
11. Server records the resulting commit SHA and outcome.
12. Production deployment remains a separate explicit release decision.

A multi-file update must not be published as a sequence of independent Contents API writes, because that can leave a partially updated live branch.

### 7.3 Delete, archive, and restore

- Assistant may submit a proposed removal with a mandatory reason; this is a review request only and does not change live content.
- Only the Owner may approve and execute a content removal.
- Owner archive should preserve a recoverable version and audit event.
- Restore must identify the exact archived version to restore.
- Permanent deletion must require a separate confirmation that names the exact affected item(s).
- Bulk operations must show the full affected-item list before confirmation.
- Never silently convert a failed delete into a success response.

## 8. Abacus and existing student-app admin gate

The current Abacus integration has two distinct uses:
- Public visit counting on app load.
- Validation of a shared legacy admin key for old student-app admin actions.

The central admin must not use Abacus as its identity provider or Owner/Assistant authorization service.

Proposed separation:
- Keep visit counting independent from admin identity.
- Reuse the existing per-project Abacus visit counters for the dashboard only if their read/access method is verified and suitable; do not assume the public counter endpoint exposes reliable historical totals or time-series data.
- Do not send the legacy shared key from the central dashboard.
- Do not assume the Abacus service is a trusted role store.
- Preserve the current student-app behavior during the central dashboard's initial development.
- Any later removal/replacement of the old student-app admin gate requires a separate plan and explicit approval.
- Confirm whether the visit counter can remain as a public counter-only integration and whether its endpoint has acceptable availability/privacy characteristics before relying on it.

## 9. Student data isolation

The admin system must not read, rewrite, migrate, or delete:
- Student progress
- Exam attempts/results
- Unfinished exams
- Guest/local progress
- Student identity/profile data unrelated to admin authorization

The Firestore rules supplied by the Owner are understood to be the same across A1/A2/B1:
- `users/{uid}/data/{doc}`: authenticated user can read/write only their own UID path.
- `protectedContent/{type}/{items=**}`: authenticated read; writes denied.

These rules do not define Owner/Assistant roles. They must not be broadened to make admin data public or to grant client-side admin writes. Any new admin collections/rules require a separate reviewed security design and explicit approval before deployment.

## 10. Free-tier and operational guardrails

- Vercel target: existing Hobby plan.
- Firebase target: Spark only.
- No billing activation or plan upgrade.
- No paid database, queue, storage, logging, email, or identity add-on.
- Keep payload sizes and request frequency modest.
- Add basic rate limiting and abuse controls only if they can be implemented within the existing free setup.
- Provide clear errors when a provider quota or service limit blocks an operation.
- If free-tier limits make audit retention, backups, or required server operations unreliable, stop and present the limitation instead of enabling paid features.
- Keep the dashboard optional and preserve existing student app availability.

Provider quotas and terms can change; re-check them immediately before implementation. This document does not guarantee unlimited usage or uninterrupted free service.

## 11. Security and failure test matrix

Before any production use, test at minimum:

| Scenario | Expected result |
|---|---|
| Unauthenticated API request | Denied |
| Assistant calls Owner-only endpoint directly | Denied server-side |
| Disabled Assistant uses an unexpired identity token | Denied |
| Assistant requests a project outside assigned scope | Denied |
| Assistant submits a valid edit | Pending request created; live branch unchanged |
| Assistant attempts direct publish | Denied; no GitHub write |
| Assistant attempts to execute removal/archive/restore/permanent delete | Denied |
| Owner rejects request | No student-facing change |
| Owner approves a valid current request | One approved commit; audit event recorded |
| Request base commit is stale | Publish blocked; conflict review required |
| GitHub API fails midway | No partial multi-file publication |
| Invalid schema, duplicate ID, or disallowed path | Rejected before staging/publishing |
| API response or logs inspected for secrets | No credential leakage |
| Firebase quota or auth provider unavailable | Safe error; no bypass or unsafe fallback |
| Abacus unavailable | Central admin authentication remains unaffected |
| Student progress data present | No admin operation changes it |

## 12. Simple dashboard requirements

The Owner requested a small operational dashboard, not a full analytics or business-intelligence system. It should cover A1, A2, and B1 together, with a simple project filter to view each project separately.

Initial counters:
- Visits, reusing the existing per-project Abacus visit counters if their read access and available data are verified.
- Registered users.
- Unregistered visitors/guests, counted approximately using a privacy-conscious anonymous device/browser identifier where feasible. This is not a count of verified unique people; clearing browser data or changing devices can cause recounting.
- Total estimated users, clearly labelled so registered accounts and anonymous visitor estimates are not mistaken for exact unique people.
- Print requests, with browser print and Save as PDF treated as one metric. Count the request/action, not proof that a physical page was printed.
- Lesson opens / most-opened lessons.
- Exams started, completed/submitted, and unfinished where existing app events/data can reliably distinguish them. Do not expose student grades or personal details in the dashboard.

Simple charts:
- Visits over time, only if the existing counter or a free-tier-safe event source provides historical data.
- Registered users versus anonymous visitors.
- Exams started versus completed.
- Print requests over time.

Controls:
- Project filter: all projects / A1 / A2 / B1.
- Time range: last 7 days / last 30 days / all available history, where the source supports it.
- Keep the UI simple: summary numbers and a few readable charts; no advanced segmentation or student-level analytics.

Extensibility:
- Design the dashboard so a future app feature can add a counter and, if useful, a chart without redesigning the whole page.
- Do not invent future metrics or add tracking for features that do not exist yet.

Free-tier and privacy rules:
- Reuse existing visit counting rather than creating a duplicate visit counter.
- Before relying on Abacus, verify whether it supports reading the required totals and historical breakdown; a write-only/increment endpoint is not enough for charts.
- Use existing student-app data only after verifying what is actually recorded and without changing student progress or exam records.
- For new event counters, choose the smallest free-tier-safe method and avoid a Firestore write for every incidental click if it would create unnecessary quota usage.
- No BigQuery, paid analytics, paid functions, billing activation, or plan upgrades.
- Recheck current provider quotas before implementation. If a metric or chart cannot be delivered reliably within free limits, omit or defer it rather than incur a charge.
- Dashboard data is operational aggregate information; do not display individual student identities, grades, or private progress.

## 13. Implementation sequence proposed for later approval

These are future work packages, not authorization to execute them.

- **1C — Identity and authorization foundation:** configure the approved Google Sign-In/Firebase direction, choose the identity project after verification, define server-side role lookup, secure Owner bootstrap, and implement deny-by-default API guards.
- **1D — Read-only project adapters:** fixed A1/A2/B1 mapping, content readers, schema inspection, and safe preview/diff.
- **1E — Draft and review workflow:** immutable review requests, mandatory reasons, Assistant submission of additions/edits/removal proposals, Owner approval/rejection, and audit records.
- **1F — Controlled publishing and recovery:** atomic commit or reviewed PR, conflict detection, archive/restore, rollback evidence, and operational tests.
- **Later separate dashboard work package:** read existing counters/data, verify free-tier feasibility, then implement the simple metrics and charts without touching student progress or changing student-app behavior unless separately approved.
- **Later separate release gate:** Preview validation, production branch selection, and deployment approval.

Each work package requires review of its exact files/services and explicit Owner approval before changes begin.

## 14. Open decisions before implementation

The following must be answered before 1C:
1. The Owner selected a new, separate Firebase project for central admin identity and review records. The exact project creation/configuration and Spark/quota feasibility checks remain pending and require separate approval before any service changes.
2. The Owner selected a GitHub App as the intended server-side credential model, with access restricted to A1/A2/B1 and the preliminary permissions recorded in Section 16. Before implementation, verify whether the existing installation can be safely narrowed; do not change its current broad access without separate approval. A fine-grained PAT is not the chosen default.
3. **No Assistant is currently confirmed for the initial release.** The initial release must be Owner-only. Do not create an Assistant account, send an invitation, assign project scopes, or provision Shouky (or anyone else). Assistant support is an optional future capability and requires a separate explicit Owner decision after a real person is identified. All proposals remain pending Owner review; Shouky cannot approve, publish, or execute deletion.
4. Should the first release support lessons, exams, and shortcuts only, with dictionary editing deferred until its local-data reconciliation is designed?
5. Which branch should receive approved content during the initial controlled test? Do not assume `main` or production.
6. Should Owner publication create an atomic commit directly on an approved working branch, or open a pull request for an additional review step?

No secrets are requested in this document. The Owner must not send tokens, passwords, recovery codes, or payment details in chat.

## 15. Owner-confirmed decisions recorded during review

The following decisions were explicitly confirmed by the Owner during the Phase 1B review. They refine the proposed design above; they do not authorize implementation.

### Authentication
- Use Google Sign-In through Firebase Authentication.
- Remain on Firebase Spark with no billing activation, paid upgrade, or paid trial.
- Use a new, separate Firebase project dedicated to the central admin application; do not reuse the A1/A2/B1 student-app Firebase projects.
- Created Firebase display name: `Deutsch Center Admin`.
- Created Firebase project ID: `deutsch-center-admin`.
- Firebase project number: `1031901804704`.
- Firebase plan verified by Owner in Console: Spark / No-cost.
- Cloud Firestore created in Standard edition, `(default)` database, location `eur3` (Frankfurt), initially in Production mode with deny-all rules.
- Google Authentication provider is enabled; the Owner confirmed the same Google account will be used as the initial Owner identity. The account's UID must be securely established during implementation; no account role is inferred merely from successful sign-in.
- Registered Web App nickname: `Deutsch Center Admin Web`; App ID: `1:1031901804704:web:e73b03749eb8a4811ef1c5`.
- Authorized domains currently shown in Firebase: `localhost`, `deutsch-center-admin.firebaseapp.com`, and `deutsch-center-admin.web.app`. Add the final Vercel domain only after it exists and is approved.
- Firebase Hosting, Storage, Cloud Functions, and Analytics are not currently required by this design.
- Firebase project creation and the initial Web App/Auth/Firestore setup have been completed by the Owner. Future rule changes, service activation, billing changes, and code integration remain separate approval-gated actions.
- No student authentication behavior may be changed as a side effect.

### Assistant workflow and permissions
- Assistants can propose additions, edits, and content removals.
- Every addition, edit, and proposed removal must include a mandatory reason explaining why the change is being made.
- All Assistant proposals remain pending until the Owner explicitly approves or rejects them.
- Assistants cannot publish, approve their own requests, execute deletion, manage users, or change system settings.
- The Owner review screen should show the submitter, operation type, before/after content where applicable, mandatory reason, submission time, and approve/reject controls.
- Detect stale-base conflicts. Block publication and show the competing versions/differences for Owner resolution; never silently overwrite another change.

### Audit history
- Keep an audit history of who proposed, approved, rejected, published, or executed an operation, including the reason, affected content, and timestamps.
- The audit history is append-only from the application perspective.
- Full audit-history access is Owner-only; Assistants cannot edit or delete it.

### Initial release account model — Owner only
- **No Assistant has been confirmed.** The initial release will operate with the Owner account only.
- Do not create Assistant records, send invitations, grant project scopes, or provision Shouky or any other person.
- The Owner must be able to use the complete content-management and review workflow without an Assistant account.
- Assistant role support remains an optional future capability. If the Owner later identifies a real Assistant and explicitly requests access, the Owner may invite that person by Google account email; the person must sign in with that same Google account; the server must verify the identity match; and the Owner must explicitly activate the account before permissions are granted.
- Until then, no Assistant queue, invitations, or Assistant-only UI is required for the initial release.

### Simple dashboard and charts
- Add a simple Owner-facing dashboard for A1, A2, and B1, with combined totals and a per-project filter.
- Reuse the existing Abacus visit counter where technically possible; verify that it exposes readable totals and historical data before depending on it.
- Show registered users and anonymous/unregistered visitors separately, with clear caveats that anonymous counts are estimates rather than verified unique people.
- Count print and Save as PDF requests as one combined metric: **Print requests**.
- Show lesson opens / most-opened lessons.
- Show exams started, completed/submitted, and unfinished where the existing data can reliably support those distinctions.
- Include simple charts for available historical data, with 7-day, 30-day, and all-available-history views where supported.
- Keep the dashboard extensible so metrics/charts for future features can be added when those features are introduced.
- Keep the dashboard lightweight and free-tier-only. If a metric or chart requires paid services or exceeds safe free quotas, defer it or omit it; never enable billing.

## 16. Approval checklist

- [x] Owner created the separate Firebase project and completed initial Web App, Google Authentication, and Firestore setup on Spark; future security-rule changes and application integration remain pending.
- [x] Owner selected GitHub App as the intended credential model and approved the preliminary least-privilege design; actual installation narrowing and permission changes remain unapproved and pending.
- [x] Initial release set to Owner-only; no Assistant has been confirmed or provisioned. Assistant invitations and role management are deferred as optional future functionality.
- [ ] Owner approves initial supported content types and dictionary deferral/migration approach.
- [ ] Owner approves the target working branch and publishing model.
- [ ] Owner approves the exact 1C scope and files/services to be changed.
- [ ] Free-tier feasibility is rechecked with billing still disabled.

**Current status:** Phase 1B design document plus Owner-completed initial Firebase setup. No application code, Firestore rules, Vercel project/settings, GitHub permissions/tokens, student content, student-app branch, or deployment has been changed.

## 16. GitHub App permission design — preliminary decision

The Owner approved this permission set as the preliminary design only:

- Install the GitHub App on the three student repositories only: A1, A2, and B1.
- Contents: Read & Write.
- Metadata: Read-only.
- Pull requests: Read & Write only if the implementation uses a pull-request review workflow; otherwise omit this permission.
- No access to Administration, Actions, or Issues.
- Enforce a server-side repository allowlist and file/branch allowlist. Never expose GitHub credentials to browser code.
- This approval records a design decision only. It does not authorize changing the existing GitHub App installation, repository selection, permissions, credentials, or any repository content. Those actions require separate explicit approval after reviewing the actual configuration and least-privilege risks.


## 17. Additional Owner-confirmed decisions and Firebase setup status (2026-12-17)

### Shared Assistant request queue
- Shouky may view all Assistant-submitted requests across the projects to which he is assigned, rather than only requests he personally submitted.
- This is visibility into the shared pending-request queue only. It does not grant authority to approve/reject, publish, execute removals, manage users/settings, or view the full Owner-only audit history.
- Shouky's exact account identity is still unverified; do not provision access until the Owner supplies and confirms it.

### Firebase project created and initial setup completed by Owner
- Display name: `Deutsch Center Admin`.
- Project ID: `deutsch-center-admin`.
- Project number: `1031901804704`.
- Billing plan shown by Owner: `Spark` / `No-cost`.
- Web app nickname: `Deutsch Center Admin Web`.
- Web App ID: `1:1031901804704:web:e73b03749eb8a4811ef1c5`.
- Google Authentication is enabled; the Owner confirmed the same Google account is intended to be the initial Owner account.
- Firestore: Standard edition, default database, `eur3` (Frankfurt), Production mode.
- Current Firestore rules are deny-all:
  `allow read, write: if false;`
  Keep them unchanged until a separate security-rules review and explicit approval.
- Authorized domains shown: `localhost`, `deutsch-center-admin.firebaseapp.com`, `deutsch-center-admin.web.app`. The final Vercel domain is not yet known and must be added only after deployment URL selection.
- Firebase App Check has not been registered or enforced. reCAPTCHA Enterprise key creation is deferred until the final Vercel domain is known and the free-tier / no-billing conditions are rechecked. Do not enable billing or enforcement.
- No Firebase application code has been added to the repository and no Firebase rules have been changed.


## 18. Owner-confirmed Firestore access pattern (2026-12-17)

- The Owner approved a server-API-only access pattern for all central admin Firestore data.
- The browser must not read from or write to Firestore directly. It communicates with the central application's server API.
- Every privileged API request must verify the Firebase Authentication ID token server-side, then load the current admin-user record from a server-controlled source and check active status, role, project scope, and action.
- The server uses a server-side Firebase Admin SDK / equivalent privileged server credential. Any credential must remain exclusively in server-side secret storage and must never enter browser bundles, source maps, client storage, API responses, or logs.
- Important: Firebase Admin SDK access bypasses Firestore Security Rules. Therefore the API authorization checks are mandatory, and deny-all client rules remain in place as defense in depth; they do not protect against a compromised or incorrectly authorized server.
- No direct client Firestore SDK access is to be added for admin collections.
- The current Firestore deny-all rules remain unchanged. This is an architecture decision only; it does not authorize code changes, credential creation, rule deployment, or Firebase configuration changes.


## 19. Owner-approved admin-user record design (2026-12-17)

- Store central admin-user records in the separate admin Firestore database.
- Each record is keyed by the Firebase Authentication UID; never use a browser-supplied role or UID as authorization proof.
- Record fields: UID, display name, role (Owner or Assistant), active/disabled status, allowed project IDs (A1/A2/B1), created timestamp, updated timestamp, and the actor/timestamp for access grants or changes.
- Only the Owner may create, disable, re-enable, or change Assistant roles and project scopes through authorized server API endpoints.
- The server must load the current record on every privileged request and deny access if the record is missing, disabled, malformed, or outside the requested project scope.
- The initial Owner record must be bootstrapped through an explicit, one-time, server-controlled process after securely identifying the Owner's Firebase UID. Never promote the first account to Owner automatically.
- Assistants cannot write or modify admin-user records, role fields, project scopes, or account status.
- This is a schema/authorization design decision only. No Firestore documents, rules, application code, credentials, or service configuration have been changed.


## 20. Initial release clarification — Owner-only (2026-12-17)

- The Owner clarified that no Assistant is currently confirmed and does not want the project plan to assume that an Assistant exists.
- The initial release is Owner-only. The Owner must be able to perform all initial admin tasks without inviting or provisioning another person.
- Do not create Assistant accounts, send invitations, assign Assistant project scopes, or provision Shouky or anyone else in the initial release.
- Assistant roles, shared queues, and Google-account invitations remain optional future functionality. If later needed, the Owner will identify the person and explicitly request access. The future invitation flow uses the same Google account email, server-side identity matching, and explicit Owner activation before permissions are granted.
- This clarification supersedes the earlier provisional designation of Shouky as the intended initial Assistant. No application code, Firebase data/rules, Vercel configuration, or student applications have been changed.
