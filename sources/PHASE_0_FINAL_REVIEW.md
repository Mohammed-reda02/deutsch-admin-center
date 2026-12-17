# Phase 0 — Final review and remaining verification

**Date:** 2026-12-17  
**Branch:** `planning`  
**Scope:** Read-only review of A1, A2, B1 on `website-url`; central admin architecture planning  
**User-confirmed operating model:** Free, personal/educational use to make German learning easier for the owner and classmates. No paid subscriptions or content sales are intended.

## 1. Hosting decision

Given the confirmed free, personal, non-commercial use, **Vercel Hobby is an appropriate initial hosting choice**, subject to Vercel's current plan terms and usage limits. No paid upgrade is proposed.

Firebase should remain on the free Spark plan only if the actual project plans and usage allow it. The current Firebase billing plans and usage could not be verified through the available repository/hosting access. Do not enable billing or upgrade a Firebase project without the Owner's explicit approval.

## 2. CRUD trace — confirmed behavior

### Shared content types across A1/A2/B1

| Operation | Current behavior | Audit implication |
|---|---|---|
| Add/import lesson | JSON or structured text is parsed in the browser; chapter data and optional questions are added to in-memory state and localStorage. Optional dictionary payload is imported separately. | Validate the entire payload server-side before creating a pending change. |
| Edit rule / structure / dialogue | The modal edits one item in browser state, then calls local save functions. | Store an explicit before/after diff and target path in the review request. |
| Edit shortcut | Updates the shortcut bucket in browser state and localStorage. | Preserve each project's shortcut buckets and capabilities. |
| Reorder shortcut | Swaps adjacent items and saves locally. | Reordering is a content change and must be reviewable. |
| Delete shortcut | Two-step confirmation, then removes item and saves locally. | Deletion must require Owner approval before publication. |
| Add rule / structure / dialogue | Parses form or JSON/text and inserts at selected position; writes to localStorage. | Keep insert position and original item order in the diff. |
| Add / delete exam question | Uses the quiz modal or direct question-delete handlers; saves the question bank locally. | Exam bank edits are shared content changes, not student attempts. |
| Import full chapter | Supports one or multiple lesson objects, with optional embedded dictionary data; chapter and quiz data are stored locally. | Validate chapter IDs, collisions, and quiz schema before approval. |
| Reset to defaults | Removes local cached book, quiz, shortcut, and custom HTML keys, then reloads source data. | Do not expose this as a central destructive action; model it as a reviewed restore/revert operation. |
| Inline lesson HTML edit | Stores custom HTML locally and includes it in the lesson payload when publishing. | Treat HTML as untrusted input; sanitize/validate on the server before publication. |
| Dictionary import/manual add | Validates and merges words/meanings/examples/synonyms, then saves to device localStorage. | A central dictionary requires explicit migration/export of existing local additions. |

The three projects have substantially similar CRUD flows in the inspected files. Their project-specific content, schemas, and presentation must remain separate; do not infer that identical UI operations imply identical content.

### Student data — keep separate from content administration

Firebase Auth and Firestore sync signed-in users' progress, exam attempts, and unfinished exams. Guest/local progress remains in browser storage. The app contains local/cloud conflict selection and merge logic. These records belong to each student and must not be included in the admin content approval queue.

## 3. Additional implementation risks confirmed

1. The GitHub publisher writes each file in an independent Contents API request. A multi-file publication can partially succeed.
2. The current delete helper does not throw when GitHub returns a non-success HTTP response. The caller can therefore reach a success toast even though a deletion failed.
3. The local `saveBookData`, `saveQuizBank`, and `saveShortcutsBank` helpers swallow localStorage write exceptions. The UI may not distinguish a quota/storage failure from a successful local save.
4. The current admin key is checked against the external Abacus counter service and held in sessionStorage. It is a shared unlock mechanism, not a trusted Owner/Assistant authorization system.
5. A GitHub fine-grained token is entered into the browser and used by client-side code for repository writes. It is not saved persistently by the inspected implementation, but browser-side use still cannot enforce separate Assistant permissions.
6. Dictionary additions are device-local. A shared dictionary migration without first exporting/reconciling existing additions could lose user-created entries.
7. B1's checked-in Firestore rules do not include a match for `users/{uid}/activeExams/{examKey}`, while the B1 app code uses that path. A1 and A2 do not have checked-in root `firestore.rules` or `firebase.json` files in the audited branch. These are repository observations only; deployed rules must be checked before diagnosing live sync behavior.

## 4. Recommended Phase 1 design constraints

- Server-side authentication and role authorization for every admin read/write endpoint.
- Owner and Assistant roles with project-level scopes; the server, not the browser, decides permissions.
- Assistants can prepare and submit drafts but cannot publish, permanently delete, archive, restore, manage users, or change system settings.
- Owner approval required before any change reaches a student-facing source branch.
- Keep GitHub write credentials server-only. Prefer a narrowly scoped GitHub App or server-held fine-grained credential.
- Validate and stage all files first; publish a multi-file change in one atomic Git commit or reviewed pull request, after checking the base commit has not changed.
- Record request ID, actor, role, project, affected paths, base commit, approval decision, resulting commit SHA, and errors in an audit trail.
- Separate content publication from Vercel production deployment. Use Preview for validation and require explicit Owner approval for production.
- Preserve per-user Firebase progress, exam attempts, and active exams. Do not mix student data with course-content records.
- Plan a safe dictionary export/import reconciliation before switching from device-local additions to shared storage.
- No paid hosting, Firebase billing, or external paid service without explicit approval.

## 5. Phase 0 status

**Architecture and source-code audit:** sufficiently documented to prepare a Phase 1 proposal.

**Not verified and must remain explicit prerequisites before implementation touches Firebase or student-facing data:**

- Deployed Firestore rules for each Firebase project.
- Actual Firebase billing plan and current usage.
- Whether any deployed app still relies on protected content or other collections not visible in the inspected source.
- Exact GitHub token scopes and ownership/rotation procedure. No secret values were requested, copied, or recorded.
- Whether the Abacus admin-key endpoint and shared key are still required by the visit counter, separate from admin authorization.

The remaining checks require Firebase/Abacus account-level access or Owner confirmation. They cannot be established reliably from the GitHub source alone.

## 6. Approval gate

This document is a planning/audit artifact only. It does not authorize Phase 1 implementation. No student-app source, Firebase rules, Vercel project settings, deployed content, or production deployment was changed.

**Next proposed deliverable:** a Phase 1 implementation plan with endpoint boundaries, data model, permission matrix, GitHub publication flow, migration sequence, and test gates. It must be reviewed and explicitly approved by the Owner before implementation begins.
