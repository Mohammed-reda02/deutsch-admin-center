# Content Request Lifecycle & Permissions

> Project: `deutsch-admin-center`  
> Status: Planning / design reference — **not an implementation specification until each proposed rule is approved**.  
> Branch: `planning`  
> Last updated: 2026-12-17

This document is the durable, detailed reference for content-request permissions, review workflow, lifecycle states, conflict handling, and the decisions made during planning. Update this file as new decisions are approved. Keep approved decisions separate from proposals that still need the Owner's confirmation.

## 1. Purpose and core principle

The Admin Center will let authorized assistants propose content changes for the A1, A2, and B1 student projects. Assistants prepare requests; the Owner retains final control.

**No assistant proposal changes student-facing content by itself.** A proposal must pass Owner review and the publishing process before it becomes live.

This is a planning document only. Its existence does not authorize implementation, deployment, Firebase rule changes, or changes to the student applications.

## 2. Roles and permissions

### 2.1 Owner

The Owner is the sole authority for final administrative decisions. The Owner may:

- Review content requests.
- Approve or reject requests.
- Publish approved changes.
- Execute a deletion after approval, through the controlled workflow.
- View the full audit history.
- Create, disable, reactivate, and update assistant accounts, roles, and project scopes.
- Manage administrative settings.

The Owner account must be explicitly bootstrapped through a one-time, server-controlled process. The first person to sign in must **not** automatically become Owner.

### 2.2 Assistant

An active assistant may, within their assigned project scope:

- Propose adding content.
- Propose editing existing content.
- Request deletion of existing content.
- Submit requests for Owner review.
- View the shared Pending Review queue for projects within their allowed scope, including requests submitted by other assistants.
- View all statuses and history for requests they personally created (My Requests), including Owner feedback.
- View the creator identity and submission date for items in the shared Pending Review queue.
- Open shared pending requests to inspect the proposal and reason, without changing or deciding them.

Every add, edit, or deletion request must include a reason. The reason is mandatory.

An assistant may **not**:

- Approve or reject requests.
- Publish content.
- Execute a deletion.
- Manage users, roles, permissions, project scopes, or administrative settings.
- Modify an already-submitted request.
- Delete or rewrite the historical record of a request.
- View the full audit history reserved for the Owner.

### 2.3 Assistant availability for the initial release

**Current decision (2026-12-17): no Assistant has been confirmed for the initial release.** The Admin Center should therefore start in an Owner-only mode. Do not create an Assistant account, send an invitation, assign project scopes, or assume that Shouky (or anyone else) will use the system.

The Assistant role and its permission model may remain documented as an optional future capability. They stay inactive until the Owner identifies an actual person and explicitly decides to add that person. If an Assistant is added later, the Owner will register the person's Google account email; the person must sign in with that same Google account; the server must verify the identity match; and the Owner must activate the account before any Assistant permissions take effect.

Until that separate decision is made, all administrative actions are performed by the Owner. The absence of Assistants must not block or complicate the Owner's content-management workflow.

## 3. Supported request types

A content request may represent one of these operations:

| Operation | Meaning | Required information |
|---|---|---|
| Add | Propose new content | Project, content category, proposed content, mandatory reason |
| Edit | Propose changes to existing content | Project, content category, current/original content reference or snapshot, proposed content, mandatory reason |
| Delete | Request removal of existing content | Project, content category, target content reference or snapshot, mandatory reason |

Project scope is one of A1, A2, or B1, subject to the requester's assigned permissions.

Content categories discussed for the Admin Center include:

- Lessons
- Dictionary
- Exams / exam questions
- Shortcuts

The exact supported content categories and their data schemas must be verified against the current repositories before implementation.

## 4. Request information and history

The proposed request record should preserve enough information for the Owner to understand exactly what was requested and what version it was based on.

Expected information includes:

- Unique request ID.
- Project: A1, A2, or B1.
- Content category.
- Operation: Add, Edit, or Delete.
- Request creator identity.
- Mandatory reason.
- Creation and submission timestamps.
- Original content reference and/or immutable snapshot, when applicable.
- Proposed content, for Add and Edit.
- Current lifecycle status.
- Owner decision, feedback, actor, and timestamp.
- Publishing result and timestamp, if applicable.
- Link to a prior request when the request is a revision of an earlier request.

The final schema remains subject to implementation planning and repository inspection.

## 5. Proposed lifecycle states

The following state model has been proposed for review:

| State | Meaning |
|---|---|
| Draft | The assistant is preparing the request; it has not been submitted |
| Pending Review | The request has been submitted and awaits the Owner |
| Approved | The Owner approved the proposal; publishing has not necessarily succeeded |
| Rejected | The Owner rejected the proposal |
| Published | The approved change was successfully applied to the student-facing content |
| Failed | A publishing/application attempt failed and needs investigation or retry |
| Rolled Back | A previously Published change was later reversed through an Owner-initiated rollback |

Important distinction: **Approved is not the same as Published.** Approval records the Owner's decision. Published should only be recorded after the system verifies that the content change was successfully applied.

**Agreed planning decision (2026-12-17):** the allowed lifecycle transitions are:

- Draft → Pending Review (assistant submits the request).
- Pending Review → Approved or Rejected (Owner decision).
- Approved → Published (a publish attempt succeeds and the change is verified).
- Approved → Failed (a publish attempt fails or cannot be verified).
- Failed → retry publishing on the same request; each retry is a separate operation attempt and does not create a new request ID.
- Failed → Published only after a later retry successfully applies and verifies the complete change.
- Published → Rolled Back only after an Owner-initiated rollback successfully restores the pre-publish content.

No other direct status transitions are allowed. A rejected request is not reopened; the assistant creates a new revision with a new request ID. Approval does not itself publish content.

**Rollback failure rule (agreed 2026-12-17):** if an Owner-initiated rollback of a previously successful publish fails or is incomplete, keep the request's current status as **Published**. Record the failed/incomplete rollback as a separate operation outcome, clearly alert the Owner, and require Owner intervention. Do not mark the request Rolled Back or imply that the content was restored.

If automatic rollback after a partial multi-file publish fails or is incomplete, keep the request **Failed**, record the incomplete recovery and per-file outcomes, clearly alert the Owner, and require intervention. Do not claim that the request was successfully published or that the original state was fully restored.

These rules define the planned status transitions; detailed recovery and intervention UI remain subject to safe technical design and repository/API capability checks.

## 6. Proposed submission and review flow

Example: an assistant wants to edit a B1 lesson.

1. The assistant selects the B1 project and the relevant content item.
2. The assistant chooses Edit.
3. The system presents the current content as the starting point.
4. The assistant prepares the proposed version.
5. The assistant enters a reason. The reason is required.
6. The assistant submits the request for review.
7. The request becomes Pending Review.
8. The request appears in the shared pending queue for authorized reviewers/assistants within their allowed project scope; the Owner can review it.
9. The Owner compares the current version with the proposal and its reason.
10. The Owner approves or rejects the request.
11. If approved, publishing is a separate controlled step.
12. The request becomes Published only after successful application; a failed application must not be shown as successfully published.

**Agreed planning decision (2026-12-17): Owner approval and publishing are separate actions.** The Owner first approves or rejects the request. Approval changes the request to Approved but does not change student-facing content. The Owner then explicitly starts the separate Publish action. The request becomes Published only after the server verifies that the change was successfully applied. If publishing fails, the system records and displays the failure accurately; it must not report Published.


### 6.1 Owner preview before approval and publishing

**Agreed planning decision (2026-12-17):** the Owner must be able to preview a proposed change as it would appear in the relevant student application (A1, A2, or B1) before making the approval decision and again before publishing when needed. The preview should use the target project's actual presentation rules and relevant content context, so the Owner can assess both the content and its student-facing appearance. Preview is read-only and isolated: opening or refreshing it must not modify live student content, submit a request, approve it, or publish it. Clearly identify the project and content item being previewed, and distinguish the proposed version from the currently published version. If a faithful preview cannot be produced because required assets, data, or rendering behavior are unavailable, show that limitation clearly rather than presenting an inaccurate preview as exact. The implementation approach must be validated against the A1/A2/B1 repositories before coding.


### 6.2 Side-by-side comparison of current and proposed content

**Agreed planning decision (2026-12-17):** in addition to the student-app preview, the Owner can compare the currently published version and the proposed version side by side before approval and publishing. The comparison must make additions, edits, and removals easy to identify, while preserving enough surrounding context to understand the change. For content that does not yet exist (Add), the current side should clearly indicate that no published version exists; for Delete, the proposed side should clearly indicate the requested removal. This comparison is read-only and does not change request status or live student content. Exact visual treatment and diff behavior will be determined after inspecting the A1/A2/B1 content structures; do not assume all content types can use one identical diff renderer.

## 7. Submitted-request immutability

Proposed protection:

After a request has been submitted (Pending Review), its submitted content and reason should be immutable.

The submitting assistant must not be able to:

- Edit the submitted proposal or its reason.
- Delete the request.
- Change its status.
- Approve or reject it.
- Publish it or apply it directly.

If a correction is needed, create a separate request. Preserve the original request and its history so the review trail remains trustworthy.

This prevents a request from silently changing after the Owner has begun reviewing it.

## 8. Revisions after rejection

**Agreed planning decision (2026-12-17):** an assistant may create a new request based on a rejected request.

Proposed behavior:

1. The assistant opens the rejected request.
2. The assistant chooses “Create New Revision” (label is provisional).
3. The system copies the relevant project, content category, operation, reason, and proposal into a new Draft.
4. The assistant may edit the new Draft and provide an updated mandatory reason.
5. The assistant submits the new request.
6. The new request receives its own ID and lifecycle; it does not overwrite the rejected request.
7. The new request records a reference to the rejected request it came from.
8. The original rejected request remains preserved in history.

The old request stays Rejected. Creating a revision does not reopen it or change its decision.

## 9. Concurrent edits and stale-content conflicts

### Example

- Assistant A submits an edit based on version 1 of a lesson.
- Assistant B also submits an edit based on version 1.
- The Owner approves and publishes Assistant A's request, producing version 2.
- Assistant B's proposal is now based on stale content.

**Agreed planning decision (2026-12-17): Stale Content Protection is required.**

- Each Edit/Delete request records the source version or a reliable snapshot/fingerprint of the content it was based on.
- Before applying an approved change, the server compares the request's base version with the current content version.
- If the content has changed since the request was created, publishing is blocked; the system must not apply the stale proposal automatically.
- The Owner is clearly notified that the request is stale and can compare the original base version, the latest published content, and the proposed version, including the differences between them.
- Publishing must remain blocked until the Owner has reviewed the conflict and explicitly decided how to proceed with a reconciled proposal. The system must never silently overwrite newer content.

The exact UI and technical method for producing and recording the reconciled proposal remain to be designed and verified against the repositories.

**Agreed planning decision (2026-12-17): Owner-controlled conflict resolution.** When a stale-content conflict is detected, the system must present the conflicting versions and their differences to the Owner. The Owner—not an automatic merge algorithm—chooses the final result. For each conflicting portion, the Owner can retain the current published content, accept the assistant's proposed change, or write a third/custom version. The interface should show the base version, current published version, and assistant proposal with the conflicting portions clearly identified, then assemble the Owner's choices into a reconciled draft. The Owner reviews the complete reconciled result before saving the resolution. Saving a resolution does not publish it or bypass the normal approval/publishing safeguards: the final reconciled proposal must be explicitly reviewed and approved by the Owner, and publishing remains a separate explicit action with a fresh stale-version check. Preserve the original assistant proposal and all source versions; record the Owner's selections/custom edits, identity, timestamp, and the resulting reconciled version in the request history. Never silently discard either side's changes.

## 10. Audit trail

A durable audit trail is required for accountability.

At minimum, the design should record important events such as:

- Request created.
- Request submitted.
- Owner approved or rejected.
- Owner feedback/comment added.
- The request creator replied to an Owner comment.
- Publishing started, succeeded, or failed.
- A revision was created from an earlier request.
- Relevant administrative permission changes.

Each event should identify the actor and timestamp. The full audit history is Owner-only under the current design. Assistants may see request information and status needed for their work, but not the full audit history.

The final event schema, retention policy, and whether audit events are append-only at the storage layer remain to be specified.

**Agreed planning decision (2026-12-17): Owner-only, immutable, searchable/exportable audit trail.** The full audit trail is visible only to the Owner. Assistants cannot edit or delete audit records. The Owner can search/filter and export the history, and has explicit permission to delete audit records through a controlled, clearly confirmed action. This supersedes the earlier proposal that even the Owner could not delete audit events. Each event should capture, where applicable:

- Actor identity and role (Owner or Assistant).
- Operation/action type (for example create, submit, edit proposal, request deletion, approve, reject, publish, retry, rollback, restore, resolve conflict, or permission change).
- Affected project (A1/A2/B1), content category, and specific lesson/item or resource.
- Event timestamp.
- Outcome (success, failure, or partial success).
- Relevant reason or justification, change summary, and error/failure details when applicable.
- Related request ID, so events can be traced across the request lifecycle and its operation attempts.

The audit record must distinguish an attempted operation from a verified successful result. Search and export do not alter source audit events. Owner-initiated deletion is a separate privileged action and must require clear scope selection and confirmation; the exact deletion safeguards and whether deletion metadata is retained in a separate protected operational record remain open for design. The technical deletion safeguards, export format, search filters, and retention policy remain open for technical design.

### 10.1 Owner comments and assistant replies

**Agreed planning decision (2026-12-17):** the Owner can add comments or feedback to a request, and the assistant who created that request can reply within the same request thread.

- Comments and replies are discussion records attached to the request; they do not edit or replace the submitted proposal or its mandatory reason.
- The original submitted request remains unchanged and preserved.
- Each comment/reply should record its author and timestamp.
- An assistant may reply, but cannot use the discussion thread to approve, reject, publish, or otherwise change the request's lifecycle status.
- The thread is for clarification and feedback, not a way to bypass the formal review process.

Comment editing/deletion is governed by this agreed rule: each participant may edit or delete only their own comments; the Owner may delete any comment. Every comment edit must preserve the previous text in the comment's edit history, with the editor identity and edit timestamp. The current displayed comment shows the latest text and must carry a visible **Edited** indicator after it has been changed. The Owner and assistants who are allowed to view that request can open the comment's edit history to inspect prior versions, including the editor identity and edit timestamp. Comment deletion is permanent: when an authorized person deletes a comment, its text and edit history are removed completely and are not retained in the conversation or a recoverable comment archive. The deletion action itself may be recorded as a metadata-only audit event (actor, timestamp, request ID), without preserving the deleted text. Discussion messages are visible to all assistants who can access the corresponding request through the shared queue, as well as the Owner and request creator.

## 11. Publishing and deletion safety

- Assistants never publish or delete live content.
- An approved request is not considered published until the system verifies success.
- A failed publish must remain visibly failed/pending remediation; it must not produce a false success message.
- Deletion requests require a reason and Owner approval.
- The actual deletion must be a controlled Owner-authorized server operation.
- Before applying an approved deletion, preserve a recoverable snapshot of the content. The Owner can restore deleted content if the deletion was mistaken. Each restoration must be recorded in the operation/audit history, including the actor, timestamp, affected content, and related deletion request where applicable. The exact retention period and technical restore procedure remain to be defined.
- Multi-file changes require special care: partial success must be detected and reported accurately; the system must not claim that the entire request was published if only some files changed.


### 11.1 Retry after a publishing failure

**Agreed planning decision (2026-12-17):** if publishing fails, the Owner may retry publishing from the same approved request. A retry does not create a new content request or change the original request ID. Each publishing attempt should be recorded separately with its start time, outcome, and relevant error/result metadata. The request must not be marked Published until an attempt is verified as successful. Retry must re-check the current content/base version and any stale-content or partial-application safeguards before applying changes again; it must not blindly repeat a partially completed operation.


### 11.2 Partial multi-file publishing failure and rollback

**Agreed planning decision (2026-12-17):** when one request changes multiple files and publishing succeeds for some files but fails for others, the system should attempt to roll back the files already changed by that publishing attempt to their pre-attempt state, rather than leave the request partially applied. The rollback must have a recorded reason explaining that it was triggered by a partial publishing failure. The attempt record should identify which files were changed, which rollback actions succeeded or failed, and the relevant error/result metadata. The request must not be marked Published unless the complete intended change is verified. If rollback itself is incomplete or fails, the system must clearly flag the request for Owner intervention and must not claim that the original state was fully restored. The exact technical recovery procedure remains subject to repository and API capability checks before implementation.


### 11.3 Owner-initiated rollback after a successful publish

**Agreed planning decision (2026-12-17):** the Owner may manually initiate a rollback after a publish was successfully completed if a problem is discovered later. The Owner must provide a reason before the rollback is started. The system should restore the content to the verified pre-publish snapshot where technically possible and record the rollback as a separate operation, including the Owner identity, reason, timestamp, affected files, and per-file outcomes. The original successful publish record must remain in history; a manual rollback must not erase or rewrite the fact that the publish previously succeeded. If restoration is incomplete or fails, the system must clearly flag the issue for Owner intervention. The exact lifecycle status/display after a manual rollback remains open for design.


### 11.4 Lifecycle status after a manual rollback

**Agreed planning decision (2026-12-17):** after an Owner-initiated rollback successfully restores the pre-publish content, the request's current lifecycle status becomes **Rolled Back**. The original Published event and the separate rollback event remain in history; the status change does not erase the fact that publishing previously succeeded. If rollback is incomplete or fails, do not mark the request Rolled Back; keep the outcome visibly unresolved and flag it for Owner intervention. The exact status handling for partial rollback remains an implementation detail to define safely.


### 11.5 Publishing and rollback attempt timeline

**Agreed planning decision (2026-12-17):** maintain a separate, chronological timeline for every publish and rollback operation associated with a request. The Owner can inspect the complete timeline, including each attempt's type (publish, retry, automatic rollback, or Owner-initiated rollback), start/completion timestamps, actor where applicable, outcome, affected files, per-file results, failure details, and recorded reason. Keep this operation timeline distinct from the request's current status and preserve earlier attempt records; a retry or later rollback must not overwrite a previous attempt. Assistants do not receive the Owner's full administrative audit history; their request views may show only the status and feedback already permitted by their role. The exact event schema and retention policy remain open for technical design.

## 12. Security and server-side enforcement

The agreed architecture is that administrative data reads and writes go through the central Server API.

- The browser sends a Firebase Authentication ID token to the API.
- The server validates the token (signature, issuer, audience, and expiry).
- The server reads the current admin-user record and checks that the account exists, is Active, has a valid role, and is authorized for the requested project and action.
- The server performs privileged data access using server-side credentials.
- No privileged credential or GitHub Personal Access Token may be exposed in browser code, client bundles, source maps, localStorage, sessionStorage, or API responses.
- Assistants' restrictions must be enforced on the server, not merely by hiding UI buttons.
- Firebase Admin SDK bypasses Firestore Security Rules, so server-side authorization checks are mandatory.
- Firestore client rules currently remain deny-all. Do not change them as part of this planning document.

## 13. Related admin-user record design

The current planned admin-user record is keyed by Firebase Auth UID and includes:

- UID
- displayName
- role: Owner / Assistant
- status: Active / Disabled
- allowedProjects: A1 / A2 / B1
- createdAt
- updatedAt
- actor/timestamp information for grants or changes

The server must check the current record on every privileged request. Missing, disabled, malformed, or out-of-scope records must be denied.

Only the Owner can manage assistant roles, status, and project scopes.

### 13.1 Optional future Assistant invitations (not part of the initial release)

**Current decision (2026-12-17):** the initial release is Owner-only because no Assistant has been confirmed. Do not build or send invitations, create Assistant records, or allocate project scopes as part of the initial release. The Owner's normal workflow must work fully without any Assistant.

The previously agreed Google-account invitation approach is retained only as a future option if the Owner later identifies a real Assistant and explicitly chooses to add them:
1. The Owner enters that person's Google account email and selects the allowed project scope (A1, A2, and/or B1).
2. The invitation remains pending and grants no permissions.
3. The person signs in through Google Authentication using the same Google account.
4. The server verifies the authenticated identity against the invitation; a different account cannot claim it.
5. The Owner explicitly activates the verified account before Assistant permissions take effect.

No Assistant is currently invited or provisioned. Email normalization, verified-email requirements, invitation expiry/revocation, duplicate invitations, and safe handling of Google account email changes remain future implementation questions. Authorization and identity matching must be enforced server-side, never based on a client-supplied email alone.

## 14. Decisions and open questions

### Agreed decisions

- Assistants can propose Add, Edit, and Delete operations.
- A mandatory reason is required for every request.
- All assistant proposals remain subject to Owner review.
- Assistants cannot approve, reject, publish, or execute deletion.
- Shouky can see the shared pending queue within assigned project scope, not only Shouky's own requests.
- Shouky cannot access full audit history or privileged administrative actions.
- A submitted request should not be editable by its creator; corrections use a separate request.
- Owner approval and publishing are separate explicit actions: Approved does not change student-facing content; the Owner must separately initiate Publish, and Published is recorded only after verified success.
- If publishing fails, the Owner may retry on the same approved request; each attempt is tracked separately, and retries must safely handle stale content or partial prior application.
- If a multi-file publish partially succeeds, the system should roll back the files changed by that attempt to their pre-attempt state and record the rollback reason and per-file outcomes; incomplete rollback requires Owner intervention.
- The Owner may also initiate a manual rollback after a successful publish, with a mandatory reason. Preserve the original publish record and track the rollback as a separate operation; after verified restoration, the request status becomes Rolled Back. Incomplete restoration requires Owner intervention.
- Maintain a separate chronological publish/rollback attempt timeline visible in full to the Owner, preserving every attempt and its outcome rather than overwriting prior records.
- An assistant may create a new revision based on a rejected request; the old rejected request remains preserved.
- The Owner can comment on a request, and its creator can reply in the same request thread without changing the submitted proposal or its status.
- Edited comments display a visible **Edited** indicator; authorized viewers can inspect the preserved edit history, including previous text, editor identity, and edit timestamp.
- Stale Content Protection blocks publishing when an Edit/Delete request is based on an outdated content version. The Owner must review the original, current, and proposed versions and explicitly resolve the conflict before publishing can proceed; newer content must never be silently overwritten.
- When resolving a stale-content conflict, the Owner sees the base, current, and proposed versions and chooses the final content: retain the current version, accept the assistant's proposal, or write a custom third version for each conflicting portion. The system assembles a reconciled draft for Owner review; it does not auto-merge or publish. Preserve both original sides and record the Owner's choices/custom edits, identity, timestamp, and reconciled result. The reconciled version still requires explicit Owner approval and a separate Publish action, with a fresh stale-version check.
- Before an approved deletion is applied, preserve a recoverable snapshot. The Owner can restore mistakenly deleted content, and every restoration is recorded in the operation/audit history.
- The Owner can preview proposed changes in the target A1/A2/B1 student-app presentation before approval and publishing; preview is read-only and must not alter live content.
- Administrative Firestore access is server-only; browser code does not access admin collections directly.
- The full audit trail is Owner-only. Assistants cannot edit or delete audit records; the Owner can search/filter, export, and explicitly delete selected audit records through a controlled confirmation flow. This supersedes the earlier no-deletion rule for the Owner.
- The Owner should be able to see remaining available storage capacity and receive a warning when usage approaches a configured threshold. The exact capacity sources, threshold, and warning channels remain open for technical design.

### Proposed details still requiring explicit confirmation

- Specify and verify the technical rollback/recovery procedure and the operational UI for failed or incomplete rollback. The agreed status rule is: failed/incomplete Owner-initiated rollback leaves the request Published; failed/incomplete automatic rollback after partial publishing leaves the request Failed. Both require a clear Owner alert and intervention.
- Confirm exact content categories and request payload structure.
- Define the detailed UI and technical process for preparing, recording, and approving a reconciled proposal after the Owner reviews a stale-content conflict.
- Define the technical event schema and retention policy for the Owner-visible publish/rollback attempt timeline and broader audit events.
- Define the exact permanent-deletion confirmation flow and any storage constraints for the Owner-only audit recycle bin. The agreed retention period is 30 days; the recycle bin is not accessible to assistants.
- Define how to measure/display remaining storage across the selected free services, warning thresholds, and alert delivery; do not enable paid billing or services.
- Define the retention period for pre-deletion snapshots and verify the technical restore procedure against the repositories.

## 15. Scope guardrails

This document records planning decisions only. It does not authorize:

- Starting Phase 1C implementation.
- Editing application code.
- Creating or changing Firebase documents or Security Rules.
- Adding Firebase SDK access to the browser.
- Configuring Vercel deployment or production domains.
- Deploying to production.
- Changing A1, A2, or B1 student applications.
- Merging branches or changing the default branch.
- Enabling paid services, billing, or trials.

Any implementation phase or external service change requires separate, explicit Owner approval.

## 16. Update procedure for future decisions

When a new detail is discussed:

1. Add it under the relevant section.
2. Mark it clearly as **Agreed decision**, **Proposed**, or **Open question**.
3. Add a dated entry to the decision history below.
4. Do not silently convert a proposal into an approved rule.
5. Preserve previous decisions and explain any superseded rule rather than erasing its history.

### Decision history

- **2026-12-17:** Superseded the earlier assumption that Shouky would be the initial Assistant. No Assistant is currently confirmed; the initial release is Owner-only. Google-account invitations and Assistant permissions remain optional future functionality and must not be activated until the Owner identifies a real person and explicitly requests access.

- **2026-12-17:** Agreed that the Owner can invite/register assistants by Google account email; the invitee must authenticate with that same Google account, and permissions are not granted until the server verifies the identity match and the Owner activates the account. Invitation expiry, email verification details, and related edge cases remain open for technical design.

- **2026-12-17:** Created this lifecycle and permissions reference.
- **2026-12-17:** Recorded the agreed ability to create a new revision from a rejected request while preserving the original rejected request.
- **2026-12-17:** Agreed assistant visibility: Shared Queue shows all assistants' Pending Review requests within allowed project scope; My Requests shows all statuses of the current assistant's own requests. Assistants do not see other assistants' non-pending request histories.
- **2026-12-17:** Agreed Owner-comment workflow: the Owner can comment on a request and its creator can reply in the same thread. Discussion does not modify the submitted proposal or change its lifecycle status; author and timestamp are recorded.
- **2026-12-17:** Approved comment editing/deletion in principle; each participant may edit or delete only their own comments, while the Owner may delete any comment. Also agreed that discussion messages are visible to all assistants who can access the corresponding request through the shared queue, not only the Owner and request creator.
- **2026-12-17:** Agreed that editing a comment preserves its previous text in an edit history, together with editor identity and timestamp. The latest text remains the current display; prior versions remain reviewable by the Owner and assistants authorized to view the request.
- **2026-12-17:** Agreed that deleting a comment removes its text and edit history permanently; no recoverable copy is kept. A metadata-only audit event may record who deleted it, when, and which request it belonged to, without retaining the deleted text.
- **2026-12-17:** Agreed that an edited comment displays a visible **Edited** indicator. Authorized viewers can open its edit history and inspect prior text, editor identity, and edit timestamp.
- **2026-12-17:** Agreed that Owner approval and publishing are separate explicit actions. Approval sets the request to Approved without changing student-facing content; the Owner separately initiates publishing, and Published is recorded only after verified success.
- **2026-12-17:** Agreed that the Owner may retry a failed publish on the same approved request, without creating a new content request. Each attempt is tracked separately; retry must account for stale content and partial application, and Published is recorded only after verified success.
- **2026-12-17:** Agreed that a partial multi-file publishing failure should trigger rollback of files already changed by that attempt, with a recorded reason. Per-file rollback outcomes must be tracked; if rollback is incomplete, the system must flag the issue for Owner intervention.
- **2026-12-17:** Agreed that the Owner may manually roll back a previously successful publish when a problem is discovered later. A reason is mandatory; the rollback is recorded separately and does not erase the original successful publish record.
- **2026-12-17:** Agreed to add the lifecycle status **Rolled Back** after a successful Owner-initiated rollback. The original Published event remains in history; incomplete rollback must not be marked Rolled Back.
- **2026-12-17:** Agreed to maintain a separate chronological timeline of all publish, retry, and rollback attempts, with full visibility for the Owner and per-attempt outcomes; previous attempt records must be preserved.
- **2026-12-17:** Agreed that the Owner can preview a proposal in the relevant A1/A2/B1 student-app presentation before approval and publishing. Preview must be read-only, clearly identify the proposed version, and never modify live content.
- **2026-12-17:** Agreed to provide the Owner with a read-only side-by-side comparison of currently published and proposed content, with additions, edits, and removals clearly identifiable. Exact rendering will be validated against each project's content structure.
- **2026-12-17:** Agreed to Stale Content Protection: if an Edit/Delete request is based on an outdated version, block publishing and require the Owner to compare the original base, latest published content, and proposal, then explicitly resolve the conflict before publishing. Never silently overwrite newer content.
- **2026-12-17:** Agreed that approved deletions must preserve a recoverable pre-deletion snapshot. The Owner can restore content deleted by mistake, and each restoration must be recorded in the operation/audit history; the exact snapshot retention period and restore implementation remain open.
- **2026-12-17:** Agreed the lifecycle transitions: Draft → Pending Review → Approved/Rejected; Approved → Published/Failed; Failed can be retried on the same request; a successful retry moves Failed → Published; Published → Rolled Back only after verified successful restoration. Rejected requests remain Rejected and require a new revision.
- **2026-12-17:** Agreed rollback-failure status handling: if an Owner-initiated rollback after a successful publish fails or is incomplete, retain Published and record/alert the failed rollback separately. If automatic rollback after a partial publish fails or is incomplete, retain Failed. In both cases, alert the Owner, require intervention, and never claim successful restoration.
- **2026-12-17:** Agreed Owner-controlled stale-content conflict resolution: show the base, current, and proposed versions; let the Owner choose current content, assistant proposal, or a custom third version per conflict; preserve both originals and record the reconciliation. The reconciled result requires explicit Owner approval and a separate publish action, with a fresh stale-version check.
- **2026-12-17:** Agreed the full audit trail is Owner-only, append-only, and cannot be edited or deleted even by the Owner through the Admin Center. The Owner can search/filter and export it; events should capture actor/role, action, affected project/content, timestamp, outcome, relevant reason/change/error details, and related request ID where applicable. Storage-level immutability, retention, export format, and detailed search behavior remain open for technical design.
- **2026-12-17:** Superseded the earlier Owner-no-deletion rule: the Owner must have permission to delete audit records; assistants remain unable to edit or delete them. The Owner retains search/filter and export access. Safe deletion safeguards and retention behavior remain open.
- **2026-12-17:** Agreed the Owner should be able to view remaining available storage capacity and receive warnings as storage approaches a configured threshold. Measurement sources, threshold, and alert delivery remain open; no paid service or billing may be enabled.
- **2026-12-17:** Agreed to provide an Owner-only recycle bin for audit records selected for deletion, with a 30-day retention period before permanent deletion. The Owner can restore records during this period; assistants cannot access the recycle bin. Exact permanent-deletion confirmation flow remains open for design.
