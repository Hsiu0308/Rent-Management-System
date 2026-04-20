## Context

This repository currently contains OpenSpec scaffolding only and no application runtime code. The change introduces a full MVP implementation for landlord-focused rental operations: master data, billing and metering, payment tracking, and dashboard-first task execution.

Constraints and confirmed decisions from discovery:
- Single-owner MVP scope (no multi-tenant organization model in v1).
- Authentication uses Google OAuth.
- Monthly billing must support scheduled auto-run and manual rerun.
- Billing schedule timezone is `Asia/Taipei`.
- Overpayment is blocked by both backend and frontend validation.
- Missing meter data at billing time causes contract-level skip and pending task creation.

## Goals / Non-Goals

**Goals:**
- Implement Next.js App Router + Prisma + PostgreSQL solution with Docker Compose runtime.
- Model room, tenant, contract, and bill entities with strong integrity constraints.
- Provide deterministic billing generation for active contracts and current billing month.
- Enforce meter continuity and billing formula correctness.
- Implement minimal payment status state machine (`UNPAID`, `PARTIAL`, `PAID`).
- Deliver a dashboard that allows inline meter input and rapid monthly task completion.

**Non-Goals:**
- No multi-owner RBAC/organization hierarchy.
- No bank transfer ledger, reconciliation engine, or accounting export.
- No notification center (email/LINE/SMS) in this change.
- No automated late-fee policy in this change.

## Decisions

### 1) Use Next.js App Router as unified web + API runtime
- Decision: Implement UI and API route handlers in one Next.js codebase.
- Rationale: Minimizes operational complexity for MVP and aligns with requested stack.
- Alternative considered: Separate frontend/backend services.
- Why not alternative: Adds deployment and coordination overhead before requirements stabilize.

### 2) Use Prisma with PostgreSQL and explicit integrity constraints
- Decision: Use Prisma schema models for `Room`, `Tenant`, `Contract`, `Bill`, and `ContractChargeOverride`.
- Rationale: Prisma migrations give predictable schema evolution and strongly typed data access.
- Alternative considered: Drizzle ORM.
- Why not alternative: Prisma offers faster iteration for team familiarity and migration ergonomics in this MVP.

### 3) Represent billing runs with idempotent month generation + optional force mode
- Decision: Add unique key `(contractId, billingMonth)`; manual generation defaults to skip existing rows; force mode recalculates and overwrites mutable bill fields with audit note.
- Rationale: Prevent duplicate bills while still allowing corrected reruns.
- Alternative considered: Always error on existing bill.
- Why not alternative: Operators need practical recovery flow without manual DB edits.

### 4) Support prorated or custom rent using per-contract override periods
- Decision: Add `ContractChargeOverride` with month range and overridden base rent amount.
- Rationale: Covers first-period prorated rent and multi-period custom rent policy without changing core contract rent.
- Alternative considered: Single `firstMonthRent` field on contract.
- Why not alternative: Cannot satisfy confirmed requirement for multi-period override.

### 5) Handle meter gaps by skipping bill generation for affected contracts
- Decision: During batch generation, if required previous/current readings are unavailable, skip contract and create a dashboard work item.
- Rationale: Avoid silent incorrect electricity fees and keep operator action visible.
- Alternative considered: Generate bill with temporary `0` electricity fee.
- Why not alternative: Causes inaccurate receivables and extra correction workflow.

### 6) Use minimal payment state machine and derived consistency checks
- Decision: Persist `paidAmount`, `status`, and `note`; enforce `paidAmount <= amountDue` and status consistency in service layer and DB checks where possible.
- Rationale: Keeps interaction lightweight while preventing impossible states.
- Alternative considered: Full payment transaction ledger.
- Why not alternative: Out of MVP scope and increases complexity significantly.

### 7) Restrict MVP access via Google OAuth owner allowlist
- Decision: Authenticate via Google and authorize by configured allowed email list.
- Rationale: Fast secure login with minimal user management overhead.
- Alternative considered: local username/password.
- Why not alternative: Adds credential lifecycle burden and weaker baseline security for MVP.

## Risks / Trade-offs

- [Timezone boundary confusion around month turnover] -> Mitigation: normalize billing month calculations to Asia/Taipei and centralize month utility functions.
- [Force rerun may overwrite manually edited bill notes/amounts] -> Mitigation: preserve `manualAdjustmentNote` and append rerun metadata.
- [Skipped billing due to missing meter may delay receivables] -> Mitigation: prioritize dashboard pending list and expose clear skip reasons.
- [Single-owner authorization limits extensibility] -> Mitigation: isolate auth adapter and owner access checks for later multi-owner expansion.

## Migration Plan

1. Initialize Next.js project, Prisma, and Docker Compose skeleton.
2. Create initial Prisma schema and run first migration.
3. Implement seed data for local verification.
4. Implement API and service modules for master data, billing, metering, and payments.
5. Add scheduled billing job and manual trigger endpoint.
6. Implement dashboard UI and inline meter input workflow.
7. Run unit/integration/E2E tests in Dockerized environment.
8. Rollback strategy: revert deployment image + rollback Prisma migration to previous baseline.

## Open Questions

- Should force rerun create an immutable revision history table in this change, or is append-note audit sufficient for MVP?
- Should dashboard pending tasks include SLA-like age indicators in v1, or simple chronological sorting only?
