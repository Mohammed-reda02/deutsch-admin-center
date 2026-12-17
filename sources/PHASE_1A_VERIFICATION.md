# Phase 1A — Pre-implementation Verification

**Status:** In progress — read-only repository and Vercel checks completed; Firebase account checks and Owner confirmations remain open.  
**Date:** 2026-12-17  
**Target repository:** `Mohammed-reda02/deutsch-admin-center`  
**Working branch:** `planning`  
**Scope:** Verification only. No application code, student-app files, Firebase rules, Vercel settings, secrets, or deployments changed.

## 1. Safety and scope confirmation

- The only approved work in this step is Phase 1A verification.
- No billing account, paid service, paid trial, or plan upgrade was enabled.
- No student application branch was edited.
- No Vercel deployment was triggered.
- No GitHub token, Firebase credential, private key, or password was requested or copied into this report.

## 2. GitHub repository and branch checks

All three student repositories are accessible and their `website-url` branches exist:

| Project | Repository | Working branch | Backup branch |
|---|---|---|---|
| A1 | `Mohammed-reda02/spektrum-deutsch-a1` | `website-url` | `pre-admin-center-backup-2026-12-17` |
| A2 | `Mohammed-reda02/spektrum-deutsch-a2` | `website-url` | `pre-admin-center-backup-2026-12-17` |
| B1 | `Mohammed-reda02/deutsch-spektrum-b1` | `website-url` | `pre-admin-center-backup-2026-12-17` |

The backup branches were found in all three repositories. This check confirms branch existence, not a byte-for-byte comparison against the current working branch.

The central repository is private. Its default branch is `main`; the planning documents are on `planning`. The `deutsch-admin-center` Vercel project was not found in the connected Vercel team.

## 3. Vercel account and plan check

The connected Vercel team is on the **Hobby** plan. The existing A1, A2, and B1 projects are linked to their corresponding GitHub repositories. No central admin project currently exists.

Official Vercel documentation currently describes Hobby as a free plan for personal, non-commercial use. The documented included usage includes 1,000,000 Function Invocations, 100 GB-Hours of Function Duration, and 4 CPU-hours; limits and quotas apply. Current Function documentation describes a 300-second maximum on Hobby when Fluid Compute is enabled. Environment-variable limits are documented separately (up to 1,000 per environment per project and 64 KB total for supported runtimes).

**Assessment:** A small, on-demand server-side API appears technically compatible with Hobby at the proposed scale, subject to actual usage and Vercel's terms. This is not a guarantee of unlimited availability or capacity. The project must remain personal/non-commercial, avoid paid add-ons, and fail safely if quotas are reached.

References:
- https://vercel.com/docs/plans/hobby
- https://vercel.com/docs/limits
- https://vercel.com/docs/functions/configuring-functions/duration

## 4. Firebase project discovery and source-code checks

The three student apps reference these Firebase project IDs in their client configuration:

| Student app | Firebase project ID | Google sign-in code present? | Actual provider state |
|---|---|---:|---|
| A1 | `spektrum-deutsch-a1` | Yes | Not verified in Console |
| A2 | `spektrum-deutsch-a2` | Yes | Not verified in Console |
| B1 | `deutsche-spektrum-b1` | Yes | Not verified in Console |

The client code imports Firebase Authentication's Google provider and popup sign-in functions. This proves the application code is prepared to use Google sign-in; it does **not** prove that Google is enabled in each Firebase Console project.

The actual Spark/Blaze billing plan and current usage for these three projects could not be read through the connected tools. They remain unverified.

Official Firebase documentation says Spark is a no-cost plan with no payment method required for no-cost products. It lists social sign-in among no-cost Authentication options. Firestore has no-cost quotas (currently documented as 1 GiB stored data, 50,000 reads/day, 20,000 writes/day, 20,000 deletes/day, and 10 GiB/month egress). On Spark, exceeding a quota for a paid-tier product shuts off that product for the remainder of the month rather than automatically charging overage. Linking a Cloud Billing account can switch a project to Blaze.

**Assessment:** Spark can fit the zero-spend requirement if each project is actually on Spark, the workload stays within quotas, and billing remains unlinked. Actual project plans and usage must be confirmed before selecting Firestore for admin records.

References:
- https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- https://firebase.google.com/pricing

## 5. Firestore rules and compatibility findings

### A1 and A2
On the inspected `website-url` branches, neither repository has a root `firestore.rules` nor a root `firebase.json`. This does not mean there are no deployed rules; the deployed Firebase Console configuration is unknown.

### B1
The checked-in `firestore.rules` currently includes:
- Owner-UID read/write access for `/users/{uid}/data/{doc}`.
- Owner-UID read/write access for `/users/{uid}/examAttempts/{attemptId}`.
- Authenticated read-only access for `/protectedContent/{type}/{items=**}`.

The B1 app code also reads and writes `/users/{uid}/activeExams/{examKey}`, but the checked-in rules have no matching `activeExams` rule. If the deployed rules match this file, active-exam cloud sync may be denied by Firestore's default-deny behavior.

The app code in all three projects uses the `activeExams` collection. The deployed rules must be inspected before drawing conclusions. **No rules were changed.**

## 6. Content schema and CRUD mapping

The same three GitHub-backed JSON paths exist in all three projects on `website-url`:

- `data/book/Kapitel.json`
- `data/quiz/Fragen.json`
- `data/shortcuts/shortcuts.json`

### Lessons — `data/book/Kapitel.json`
- All projects currently contain 12 chapter records.
- The chapter-level keys observed are `id`, `code`, `titleDe`, `titleAr`, `curriculumTopics`, `introAr`, `rules`, `dialogues`, and `structures`.
- Nested rule, dialogue, and structure records have their own fields and must be validated as separate subtypes.
- Counts differ by project: A1 has 64 rules, 47 dialogues, and 103 structures; A2 and B1 each have 60 rules, 61 dialogues, and 171 structures.
- Chapter content and file hashes differ; schemas that appear shared must not be used to overwrite one project's content with another's.

### Exam questions — `data/quiz/Fragen.json`
- Each project groups questions under `k1` through `k12`.
- Observed question fields are `q`, `options`, `correct`, and `explain`; `difficulty` and `category` are present on some questions and must remain optional where appropriate.
- Current question totals: A1 380; A2 402; B1 402.

### Shortcuts — `data/shortcuts/shortcuts.json`
- All three projects currently have the same file hash.
- The observed groups are `general` and `k1`; one shortcut record is currently present.
- Shortcut records use `title`, `type`, `body`, `ex`, and `content`.

### Existing publication mechanism
The existing student-app editor's `GH_SYNC` code sends GitHub Contents API write requests directly from browser JavaScript. The token is held in a page-memory variable for the current session; legacy localStorage token data is removed. This is better than persistent browser storage, but the browser still handles the write credential and performs repository writes directly. It is not a suitable authorization boundary for the central Owner/Assistant model.

The current uploader processes files sequentially. The delete helper only clears local metadata when the HTTP response is successful; it does not throw on a failed DELETE response. Its caller can therefore continue to the success notification after a failed delete. The central implementation should replace this with server-side validation and atomic multi-file commits, not reuse the existing browser-side write flow.

## 7. Dictionary, student data, and Abacus boundaries

- Dictionary base data is stored separately from device-local dictionary additions. Dictionary additions remain out of the first central release until export, review, deduplication, and reconciliation are designed.
- Student progress, exam attempts, active exams, and visitor/local progress must remain separate from admin content and review records.
- The current `visit-counter.js` in all three student apps still calls the Abacus service for visit-counter data and retains an admin-key flow. This is separate from secure central-dashboard authentication. Its future status must be decided without breaking the existing visit counter or assuming the shared admin key is a safe role system.

## 8. GitHub credential status

The existing student-app source prompts for a Fine-grained GitHub token and uses it from browser JavaScript. The repository source cannot reveal the token's actual permissions, resource-owner selection, selected repositories, or expiration date.

Before choosing a credential for the central server, the Owner must confirm the intended credential can be limited to the three repositories, with only the required repository Contents permissions and a finite expiration. Do not send the token or any secret in chat. A separate server-side credential may be created later and stored only as a Vercel server environment variable after its scope and storage procedure are agreed.

## 9. Owner and Assistant policy

- GitHub confirms `Mohammed-reda02` owns the three student repositories and the private central repository.
- The Firebase Google account/UID that should be allow-listed as the dashboard Owner has not been independently verified.
- Safe initial default: no Assistant accounts are active until the Owner explicitly adds named accounts and project scopes.
- Owner identity and any Assistant list/scopes require Owner confirmation before authentication/role implementation.

## 10. Remaining Owner checks required to close Phase 1A

Please verify in Firebase Console for **each** of the following projects:
- `spektrum-deutsch-a1`
- `spektrum-deutsch-a2`
- `deutsche-spektrum-b1`

1. **Project settings / Usage and billing:** confirm the plan is Spark (not Blaze) and check current Firestore usage. Do not link a billing account or upgrade.
2. **Authentication → Sign-in method:** confirm Google is enabled.
3. **Firestore Database → Rules:** copy the currently deployed rules text for review. Do not publish or change rules.
4. Confirm whether the Google account you use as the Firebase project Owner is the account that should own the central dashboard. Do not send passwords, tokens, or private keys.

For GitHub, inspect the Fine-grained PAT details in GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens. Report only:
- Resource owner.
- Whether access is restricted to the three student repositories.
- Repository permissions (especially Contents read/write).
- Expiration date.
Do not paste the token.

Also confirm the intended initial assistant policy. The safe default is no assistants until added explicitly.

## 11. Phase 1A gate

**Phase 1A is not yet complete.** Repository/schema checks and Vercel plan discovery are complete, but Firebase Console plans/usage/deployed rules, Google provider state, GitHub credential scope/expiry, and Owner identity remain unverified.

No Phase 1B code should begin until these checks are reviewed, unresolved risks are accepted or redesigned, and the Owner gives separate approval to begin Phase 1B.
