## 1. OpenSpec Baseline

- [x] 1.1 Create proposal, design, and capability specs for MVP scope
- [x] 1.2 Create implementation task list with dependency order

## 2. Project Foundation

- [x] 2.1 Initialize Next.js App Router TypeScript project and base configs
- [x] 2.2 Add runtime dependencies (Prisma, NextAuth, Zod, scheduler tooling)
- [x] 2.3 Add Docker Compose and environment templates for web + PostgreSQL

## 3. Data Model and Persistence

- [x] 3.1 Define Prisma schema for Room, Tenant, Contract, Bill, ContractChargeOverride, and enums
- [x] 3.2 Add migration and seed script with minimal sample data
- [x] 3.3 Add repository helpers and shared validation utilities

## 4. Core Business APIs

- [x] 4.1 Implement master data APIs for Room, Tenant, and Contract with contract overlap checks
- [x] 4.2 Implement metering and billing calculation service with continuity validation
- [x] 4.3 Implement monthly billing generation APIs (scheduled and manual force/idempotent modes)
- [x] 4.4 Implement bill payment update API with status/amount consistency checks and overpayment blocking

## 5. Dashboard and UX

- [x] 5.1 Implement dashboard task list query for pending meter/billing work
- [x] 5.2 Implement inline meter input flow on dashboard rows
- [x] 5.3 Implement bill list with UNPAID/PARTIAL/PAID badges and quick payment edit

## 6. Authentication and Verification

- [x] 6.1 Implement Google OAuth owner allowlist guard for pages and APIs
- [x] 6.2 Add tests for billing formula, meter validation, and payment state transitions
- [x] 6.3 Run lint/typecheck/test and update completed tasks
