## ADDED Requirements

### Requirement: Dashboard MUST surface pending operational tasks
The dashboard SHALL show pending billing and metering tasks immediately after login.

#### Scenario: Show skipped-meter contracts as pending
- **WHEN** contracts are skipped during billing due to missing meter data
- **THEN** the dashboard MUST list them as pending tasks with actionable context

### Requirement: Dashboard MUST support inline meter input
The owner SHALL be able to enter current meter readings directly from dashboard list rows without navigating to detail pages.

#### Scenario: Submit meter reading inline
- **WHEN** owner enters current meter value in a dashboard row input and submits
- **THEN** the system MUST validate and persist the reading and update task state accordingly

### Requirement: Bill status MUST be visually scannable
The UI SHALL render low-saturation but distinct badges for `UNPAID`, `PARTIAL`, and `PAID` states.

#### Scenario: Scan mixed payment states in list
- **WHEN** a bill list includes multiple statuses
- **THEN** each status MUST be represented by a distinct badge style that remains readable in high-contrast black/white/gray layout

### Requirement: Amount and meter values MUST be primary visual focus
Dashboard and bill list presentation MUST prioritize amount and meter fields via typography weight and spacing rather than decorative UI effects.

#### Scenario: Display bill row hierarchy
- **WHEN** a bill row is rendered
- **THEN** amount due, paid amount, and meter values MUST appear in higher visual emphasis than secondary metadata
