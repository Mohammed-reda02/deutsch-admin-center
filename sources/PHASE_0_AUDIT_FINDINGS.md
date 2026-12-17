# Phase 0 — Read-only audit findings

**Date:** 2026-12-17  
**Status:** Initial source-code and hosting audit; verification items remain open  
**Repositories audited:** A1, A2, and B1 on `website-url`  
**Central repository:** `Mohammed-reda02/deutsch-admin-center`, branch `planning`  
**Change policy:** This report documents findings only. No student-app code, Firebase rules, Vercel settings, production content, or deployments were changed.

---

## 1. Executive summary

The three student apps share a broadly similar content-management implementation, but their data is split across several storage systems. The current admin experience is not a secure central Owner/Assistant system.

The most important findings are:

1. Lesson, exam-question, and shortcut changes are staged in the browser and then written directly from browser JavaScript to GitHub using a user-entered GitHub token.
2. The current admin menu is unlocked using a shared bearer key checked through the external visit-counter service. This is a UI gate, not a server-enforced Owner/Assistant authorization model.
3. Dictionary additions are stored in browser `localStorage`, so they are device-local and are not automatically shared with students or other administrators.
4. Student progress and exam data use Firebase/Firestore plus local browser storage. This is separate from shared learning content.
5. The existing GitHub publish loop writes files one at a time. A multi-file update can partially publish if a later operation fails. The current delete helper also does not throw on a failed DELETE response, so the caller can show a success message despite a deletion failure.
6. B1's checked-in Firestore rules do not include the `activeExams` subcollection used by the app code. This is a potential rules/code mismatch; deployed rules still need to be checked in Firebase Console. A1 and A2 do not contain checked-in `firestore.rules` or `firebase.json` files.

**Conclusion:** Do not extend the existing browser-to-GitHub credential flow to support Assistants. The central dashboard needs a server-side authorization boundary and a server-only repository credential. Preserve the existing apps and their student-progress paths during migration.

---

## 2. Content and storage inventory

The following paths were confirmed in all three `website-url` branches:

| Content / data | Current source of truth | Current save or sync behavior |
|---|---|---|
| Lessons / chapters | `data/book/Kapitel.json` | Edited in app state/browser cache; `GH_SYNC` writes the JSON file to the project's configured GitHub branch. |
| Questions / exams | `data/quiz/Fragen.json` | Edited in app state/browser cache; `GH_SYNC` writes the JSON file to GitHub. Exam models are represented through the question bank and app logic. |
| Shortcuts | `data/shortcuts/shortcuts.json` | Edited in app state/browser cache; `GH_SYNC` writes the JSON file to GitHub. |
| Base dictionary | `assets/dictionary-data.js` | Static project file loaded by the app. |
| Added dictionary entries | Browser key `{siteId}_DICTIONARY_ADDITIONS_V1` | `dictionary-manager.js` merges additions into the in-memory dictionary and stores them in localStorage only. |
| Custom inline lesson HTML | Embedded in chapter payload as `customHtml`; also cached locally | Included in the lesson payload when `GH_SYNC` publishes the chapter JSON. |
| Student progress | Firestore `users/{uid}/data/progress` plus user/guest localStorage keys | Per-user sync with local/cloud reconciliation. |
| Exam attempts | Firestore `users/{uid}/examAttempts/{attemptId}` plus local browser data | Per-user sync. |
| Unfinished exams | Firestore `users/{uid}/activeExams/{examKey}` plus local browser data | App code attempts to save and sync these separately. |
| Visit counter / admin gate | External Abacus counter service | A shared admin key is checked against the counter service and kept in sessionStorage for the current tab. |

### Project-specific configuration

- A1 uses site ID `a1v1` and repository `spektrum-deutsch-a1`.
- A2 uses site ID `a2v1` and repository `spektrum-deutsch-a2`.
- B1 uses site ID `b1v1` and repository `deutsch-spektrum-b1`.
- All three checked-in data directories contain the same three primary JSON paths listed above.
- Keep each project's data and UI differences intact; matching paths do not mean their content schemas or presentation can be blindly normalized.

### Evidence links

- [A1 app-core.js — GitHub loading and direct save](https://github.com/Mohammed-reda02/spektrum-deutsch-a1/blob/website-url/assets/app-core.js#L150-L715)
- [A2 app-core.js](https://github.com/Mohammed-reda02/spektrum-deutsch-a2/blob/website-url/assets/app-core.js)
- [B1 app-core.js](https://github.com/Mohammed-reda02/deutsch-spektrum-b1/blob/website-url/assets/app-core.js)
- [A1 dictionary manager](https://github.com/Mohammed-reda02/spektrum-deutsch-a1/blob/website-url/assets/dictionary-manager.js)
- [A1 dictionary data](https://github.com/Mohammed-reda02/spektrum-deutsch-a1/blob/website-url/assets/dictionary-data.js)
- [B1 Firebase initialization and sync](https://github.com/Mohammed-reda02/deutsch-spektrum-b1/blob/website-url/assets/firebase-init.js)
- [B1 Firestore rules](https://github.com/Mohammed-reda02/deutsch-spektrum-b1/blob/website-url/firestore.rules)

---

## 3. Current admin and credential flow

### Existing content editor

The student apps expose editing controls after the admin menu is unlocked. The checked code shows:

- The admin key is submitted to the external Abacus counter endpoint.
- After a successful response, the key is stored in `sessionStorage` for the tab.
- The UI then exposes editing actions.
- Content edits are saved locally first; a separate GitHub sync operation asks for a GitHub token.
- The GitHub token is held in a JavaScript variable for the current page session, rather than persisted in localStorage.
- The browser calls GitHub Contents API directly with PUT and DELETE operations against the configured project branch.

The token is not stored persistently by the current code, which is better than saving it in browser storage. However, it is still present in the browser runtime and is used directly by client-side code. This does not provide a trusted place to enforce Assistant restrictions.

### Authorization gap

No independent server-side Owner/Assistant role check was found in the inspected content-management flow. The shared admin key unlocks the existing UI; it does not provide separate permissions for viewing, drafting, approving, publishing, archiving, restoring, deleting, or managing assistants.

**Required direction:** Authenticate the user, resolve the role and project scope on the server, and authorize every read/write action there. Repository write credentials must remain server-side. An Assistant must never be able to publish or delete by calling an endpoint directly.

---

## 4. Publish reliability and conflict risks

The current `GH_SYNC` implementation:

- Compares current in-memory content with its loaded snapshot.
- Builds a list of files to upload and files to delete.
- Sends GitHub PUT requests sequentially, then DELETE requests sequentially.
- Uses the known file SHA when updating or deleting a file.

Risks to address in the replacement:

1. **Partial publication:** Each successful file operation is committed independently. If a later request fails, earlier files may already be live on the branch.
2. **Delete failure reporting:** The current delete helper only updates its local SHA map when the response is successful; it does not throw when the DELETE response fails. The outer loop may therefore continue to a success toast.
3. **Stale source version:** The new workflow must re-check the base version immediately before publication and reject/reconcile stale requests.
4. **No assistant publication:** Assistant submissions must create pending review records and must not write to student-facing branches.

**Recommended publishing model to validate:** store an immutable review request with its base commit/version; let the Owner review a before/after diff; then publish the approved set as one atomic Git commit (or a reviewed pull request) after re-checking the base version. Record the resulting commit SHA and outcome in an audit log. Keep production deployment as a separate approval gate.

---

## 5. Firebase and student-data findings

The app code uses Firebase Authentication and Firestore for signed-in student progress, exam attempts, and unfinished exams. Visitor/local progress remains in browser storage. The current progress workflow includes local/cloud comparison and merge behavior; this data must not be mixed with shared course-content publishing.

### Checked-in rules

B1's `firestore.rules` currently contains matches for:

- `users/{uid}/data/{doc}` — owner-UID-only read/write.
- `users/{uid}/examAttempts/{attemptId}` — owner-UID-only read/write.
- `protectedContent/{type}/{items=**}` — authenticated read, no write.

The B1 app code also reads/writes `users/{uid}/activeExams/{examKey}`, but no matching `activeExams` rule appears in this checked-in rules file. Firestore denies unmatched paths by default, so this must be verified against the deployed rules before relying on unfinished-exam cloud sync.

A1 and A2 have no checked-in `firestore.rules` or `firebase.json` at the audited branch root. This does **not** prove that their deployed rules are missing; it means the repository alone cannot establish the current deployed policy.

### Verification still required

- Inspect the actual deployed rules for all three Firebase projects.
- Confirm the current billing plan for each project; this audit did not have Firebase Console access.
- Confirm whether any content is currently stored in `protectedContent` and whether the collection is used by the apps.
- Verify that all progress and exam subcollections have matching deployed rules.

Do not change any deployed rules as part of this audit.

---

## 6. Vercel and free-tier feasibility

The connected Vercel account currently reports a **Hobby** team. The three existing A1/A2/B1 projects are linked to their corresponding GitHub repositories. No Vercel project for `deutsch-admin-center` appeared in the current project list.

Vercel's official Hobby documentation describes the plan as intended for personal, non-commercial use. The current plan page lists included function usage and other limits; those limits and the usage policy must be considered before selecting Vercel Hobby for the central dashboard.

- [Vercel Hobby plan and usage policy](https://vercel.com/docs/plans/hobby)
- [Vercel limits](https://vercel.com/docs/limits)

Firebase's Spark plan provides no-cost quotas for Firestore and does not require payment information, but exceeding a Spark quota can make the affected service unavailable until the quota resets. The actual billing plan and current usage of the user's Firebase projects were not accessible in this audit.

- [Firebase pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)
- [Firebase pricing](https://firebase.google.com/pricing)

**Pre-Phase-1 decision needed:** Confirm whether the German learning platform is strictly personal/non-commercial or supports paid/commercial activity. If it is commercial, do not assume Vercel Hobby is an eligible hosting choice. Do not upgrade or enable billing without explicit approval.

---

## 7. Initial architecture recommendation

Subject to the outstanding checks and the user's approval:

1. Keep `deutsch-admin-center` as the only central admin application repository.
2. Use a server-side API layer for all repository writes and protected admin actions.
3. Use Firebase Authentication for identity only after confirming the existing provider setup; keep admin roles and allowed project scopes in server-controlled records.
4. Keep GitHub credentials in server-side encrypted environment variables or a narrowly scoped GitHub App installation. Never send them to the browser.
5. Model assistant submissions as pending review requests. The Owner alone approves, rejects, publishes, archives, restores, permanently deletes, manages assistants, and changes system settings.
6. Keep A1/A2/B1 source files and schemas project-specific behind explicit project adapters. Avoid changing the student apps until migration tests pass.
7. Treat dictionary additions as a separate migration: export and reconcile existing device-local additions before introducing a shared dictionary source. Do not silently overwrite or discard local entries.
8. Preserve student progress and exam history in their existing per-user paths; do not migrate these into admin content records.
9. Use preview deployments and test identities for validation. Production publishing and merges remain separate approval gates.

---

## 8. Open items required to complete Phase 0

- [ ] Verify deployed Firestore rules for A1, A2, and B1.
- [ ] Verify Firebase billing plan and current Firestore usage for each project.
- [ ] Confirm whether Vercel Hobby is suitable for the platform's actual personal/commercial use.
- [ ] Complete a function-by-function CRUD trace for every content editor action, including add, edit, reorder, import, delete, reset, and HTML export.
- [ ] Confirm the current GitHub token scopes and the Abacus admin-key validation arrangement without copying or recording any secret.
- [ ] Define a safe export/reconciliation procedure for dictionary additions stored on students'/administrators' devices.
- [ ] Finalize branch, preview, approval, and rollback behavior for the central dashboard.

Phase 0 is not complete until these items are either verified or explicitly recorded as accepted limitations. No Phase 1 implementation should begin before the Owner reviews and approves the final report and implementation plan.
