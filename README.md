# Deutsch Admin Center

Private central administration dashboard for the Deutsch Spektrum learning projects:

- A1 — `Mohammed-reda02/spektrum-deutsch-a1`
- A2 — `Mohammed-reda02/spektrum-deutsch-a2`
- B1 — `Mohammed-reda02/deutsch-spektrum-b1`

## Purpose

Provide one secure Owner/Assistant administration workflow for managing learning content across A1, A2, and B1 while preserving each project's content, design, and implementation differences.

## Governance

- The Owner has full administrative control.
- Assistants may prepare additions and edits as review requests.
- Assistant changes require Owner approval before publication.
- Only the Owner may publish, archive, restore, permanently delete, manage assistants, or change system settings.
- Authorization must be enforced server-side; hiding controls in the UI is not sufficient.

## Safety and scope

- This repository is the home of the central admin application and its documentation.
- Student-facing repositories remain separate.
- Do not expose GitHub credentials or other secrets in browser code.
- Do not change Firebase rules, Vercel settings, student apps, production branches, or production deployments without explicit Owner approval.
- Prefer the existing free-tier services; no paid service or billing change without approval.

## Project status

Planning only. The initial Phase 0 audit and Phase 1 proposal must be reviewed and explicitly approved before implementation begins.

See [Phase 0 plan](https://github.com/Mohammed-reda02/deutsch-admin-center/blob/planning/sources/PHASE_0_ADMIN_PLAN.md) on the `planning` branch.
