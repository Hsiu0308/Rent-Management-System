## ADDED Requirements

### Requirement: Batch billing MUST generate monthly bills for active contracts
The system SHALL provide monthly batch billing that scans all active contracts and generates unpaid bills for the target month.

#### Scenario: Generate bills for all active contracts
- **WHEN** monthly billing runs for a target billing month
- **THEN** the system MUST create an `UNPAID` bill for each eligible active contract

### Requirement: Bill period composition MUST be month-oriented
A bill for month X SHALL include month X base rent and month X-1 electricity settlement.

#### Scenario: Compose March bill correctly
- **WHEN** billing month is March
- **THEN** the bill MUST include March rent and electricity usage calculated from February meter cycle

### Requirement: Meter continuity MUST be enforced
The system MUST carry forward previous meter reading and reject current meter inputs lower than previous meter value.

#### Scenario: Reject decreasing meter input
- **WHEN** previous meter is 1200 and owner enters current meter as 1190
- **THEN** the system MUST reject the update with a validation error

### Requirement: Electricity charges MUST use deterministic formula
The system SHALL calculate total due using:
`amountDue = baseRent + ((currentMeter - previousMeter) * electricityRate) + miscFee`
where `miscFee` is treated as `0` when null.

#### Scenario: Calculate total due with nullable misc fee
- **WHEN** baseRent is 10000, previousMeter is 500, currentMeter is 550, rate is 5, and misc fee is null
- **THEN** the system MUST calculate amount due as 10250

### Requirement: Manual rerun MUST be idempotent by default with force option
Manual billing triggers SHALL skip existing bills by default for the same contract and month, and MUST support `force` mode to recalculate existing bills.

#### Scenario: Default rerun skips existing bill
- **WHEN** owner manually triggers billing for a month where a bill already exists
- **THEN** the system MUST skip the existing bill unless `force=true` is provided

### Requirement: Contracts with missing required meter data MUST be skipped
If required meter data is missing during billing, the system MUST skip bill generation for that contract and create a pending work item.

#### Scenario: Missing reading creates pending task
- **WHEN** billing runs and a contract lacks required prior/current meter data
- **THEN** the system MUST not create the bill and MUST record a pending dashboard task with skip reason
