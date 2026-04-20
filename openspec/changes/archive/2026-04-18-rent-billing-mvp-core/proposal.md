## Why

Landlords currently handle monthly rent, utility settlement, and payment follow-up manually, which creates repetitive work and avoidable errors. We need a focused system now to reduce operational load with predictable billing, meter safeguards, and clear payment tracking.

## What Changes

- Build a full-containerized MVP with Next.js App Router, PostgreSQL, Prisma, and Docker Compose.
- Implement core master data modules for rooms, tenants, contracts, and deposit status.
- Implement monthly billing generation for active contracts, including rent pre-collection and prior-month electricity settlement.
- Implement meter continuity safeguards (`currentMeter >= previousMeter`) and reusable billing calculations.
- Implement lightweight bill payment state tracking (`UNPAID`, `PARTIAL`, `PAID`) with manual updates for `paidAmount` and `note`.
- Implement a dashboard-first workflow where landlords can input current meter readings directly from a task list.
- Add both scheduled monthly billing (Asia/Taipei) and manual billing trigger with idempotent default behavior and optional force recalculation.
- Integrate Google OAuth login for single-owner MVP access.

## Capabilities

### New Capabilities
- `master-data-contracts`: Manage room, tenant, and contract relationships with parameterized rent and fee rules.
- `billing-metering-engine`: Generate monthly bills, enforce meter safeguards, and calculate bill totals consistently.
- `payment-tracking`: Track bill collection status and manual payment notes with strict amount validation.
- `dashboard-worklist`: Provide a dashboard task list for rapid monthly actions, including inline meter entry.
- `auth-owner-access`: Restrict system access to authenticated owner users via Google OAuth in MVP scope.

### Modified Capabilities
- None.

## Impact

- Adds new application runtime and infrastructure files (`app`, `prisma`, `docker-compose.yml`, auth and API modules).
- Introduces database schema, migrations, and seed data for rental billing operations.
- Adds scheduled job and manual trigger API for billing runs.
- Requires integration and end-to-end tests for billing generation, meter validation, and payment state transitions.
