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
- Assistants can prepare and submit drafts, but cannot approve, publish, archive, restore, permanently delete, manage users, or change system settings.
- Every Assistant change requires explicit Owner approval before it reaches a student-facing branch.
- A1, A2, and B1 remain separate projects with their own data, schemas, themes, and special behavior.
- Student progress, exam attempts, unfinished exams, and visitor/local progress are outside the admin content workflow.
- The central dashboard must remain optional; existing student apps must continue working if it is unavailable.
- Do not change `main`, student-app code, Firebase rules, Vercel settings, production branches, or production deployments without separate explicit approval.
- Existing backup branches `pre-admin-center-backup-2026-12-17` must be preserved.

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

Authentication proves who the user is; authorization determines what that user may do.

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

### 3.3 Identity provider decision — still open

The existing student apps use Firebase Authentication, but the exact deployed provider configuration and account boundaries have not yet been verified.

Before implementation, choose one of these options after checking free-tier compatibility:

- Reuse a verified existing Firebase Authentication project, if it is appropriate for the central admin identity and can be secured without affecting student sign-in.
- Use a dedicated Firebase project on Spark for admin identity and review records, only if the Owner explicitly approves creating/configuring it and its free-tier behavior is confirmed.
- If neither is safe or feasible on Spark, stop and present a no-cost alternative. Do not enable billing.

Do not silently reuse student progress collections or change any student app authentication behavior.

## 4. Role and permission model

| Action | Owner | Assistant |
|---|---:|---:|
| Sign in / sign out | Yes | Yes |
| View permitted project content | Yes | Yes |
| Create a draft | Yes | Yes |
| Edit own or permitted draft | Yes | Yes |
| Submit a draft for review | Yes | Yes |
| View own submission status | Yes | Yes |
| Review all pending requests | Yes | No |
| Approve / reject a request | Yes | No |
| Publish to an approved student-content branch | Yes | No |
| Archive / restore content | Yes | No |
| Permanently delete content | Yes | No |
| Manage Assistant accounts and project scopes | Yes | No |
| Change repository mappings or system settings | Yes | No |
| View full audit history | Yes | No |
| Rotate or replace repository credentials | Yes | No |

Owner actions should still require explicit confirmation for destructive or publishing operations. Assistant restrictions must be enforced by backend authorization, not just the interface.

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
- Before/after references
- Base and resulting commit SHAs
- Outcome and timestamp
- Safe error category (never credentials or raw secrets)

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
2. Client submits a proposed change with project ID, target ID, and base version.
3. Server authenticates and authorizes the actor.
4. Server validates project mapping, schema, IDs, payload size, and allowed paths.
5. Server stores the immutable proposal as a pending review request. No student-facing branch is changed.
6. Owner reviews submitter, project, content type, timestamp, and a readable before/after diff.
7. Owner approves or rejects explicitly.
8. Before publishing, server re-reads the target branch and compares its current base commit/version with the request's base.
9. If stale, publication is blocked and the Owner must review/reconcile the conflict.
10. If current, server creates one atomic Git commit for the approved multi-file change, or uses a reviewed pull request if that proves safer.
11. Server records the resulting commit SHA and outcome.
12. Production deployment remains a separate explicit release decision.

A multi-file update must not be published as a sequence of independent Contents API writes, because that can leave a partially updated live branch.

### 7.3 Delete, archive, and restore

- Assistant cannot delete, archive, restore, or permanently delete.
- Assistant may submit a proposed removal for Owner review if the product later supports this explicitly.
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
| Assistant attempts archive/restore/permanent delete | Denied |
| Owner rejects request | No student-facing change |
| Owner approves a valid current request | One approved commit; audit event recorded |
| Request base commit is stale | Publish blocked; conflict review required |
| GitHub API fails midway | No partial multi-file publication |
| Invalid schema, duplicate ID, or disallowed path | Rejected before staging/publishing |
| API response or logs inspected for secrets | No credential leakage |
| Firebase quota or auth provider unavailable | Safe error; no bypass or unsafe fallback |
| Abacus unavailable | Central admin authentication remains unaffected |
| Student progress data present | No admin operation changes it |

## 12. Implementation sequence proposed for later approval

These are future work packages, not authorization to execute them.

- **1C — Identity and authorization foundation:** choose the approved identity project/provider, define server-side role lookup, secure Owner bootstrap, and implement deny-by-default API guards.
- **1D — Read-only project adapters:** fixed A1/A2/B1 mapping, content readers, schema inspection, and safe preview/diff.
- **1E — Draft and review workflow:** immutable review requests, Assistant submission, Owner approval/rejection, and audit records.
- **1F — Controlled publishing and recovery:** atomic commit or reviewed PR, conflict detection, archive/restore, rollback evidence, and operational tests.
- **Later separate release gate:** Preview validation, production branch selection, and deployment approval.

Each work package requires review of its exact files/services and explicit Owner approval before changes begin.

## 13. Open decisions before implementation

The following must be answered before 1C:
1. Which Firebase project, if any, will hold central admin identity and review records? Verify provider setup, Spark plan, quota, and isolation first.
2. Will the server use a restricted GitHub App installation or a server-side fine-grained PAT? Confirm least-privilege feasibility without exposing secrets.
3. Which people will be Assistants, and what project scopes should each receive? Do not add anyone until the Owner supplies and approves the list.
4. Should the first release support lessons, exams, and shortcuts only, with dictionary editing deferred until its local-data reconciliation is designed?
5. Which branch should receive approved content during the initial controlled test? Do not assume `main` or production.
6. Should Owner publication create an atomic commit directly on an approved working branch, or open a pull request for an additional review step?

No secrets are requested in this document. The Owner must not send tokens, passwords, recovery codes, or payment details in chat.

## 14. Approval checklist

- [ ] Owner approves the identity/storage option.
- [ ] Owner approves the GitHub credential model and least-privilege scope.
- [ ] Owner confirms Assistant accounts and project scopes.
- [ ] Owner approves initial supported content types and dictionary deferral/migration approach.
- [ ] Owner approves the target working branch and publishing model.
- [ ] Owner approves the exact 1C scope and files/services to be changed.
- [ ] Free-tier feasibility is rechecked with billing still disabled.

**Current status:** Phase 1B design document only. No application code, Firebase project/rules, Vercel project/settings, GitHub permissions/tokens, student content, student-app branch, or deployment has been changed.
