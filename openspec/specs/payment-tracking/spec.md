## ADDED Requirements

### Requirement: Bill payment status MUST use a three-state model
The system SHALL represent bill payment status with `UNPAID`, `PARTIAL`, and `PAID` only.

#### Scenario: New bill defaults to unpaid
- **WHEN** a bill is generated
- **THEN** the system MUST set status to `UNPAID` and `paidAmount` to `0`

### Requirement: Owner MUST be able to record partial payments manually
The system SHALL allow manual updates of `paidAmount`, `status`, and `note` for payment tracking without requiring transaction-ledger entries.

#### Scenario: Record partial payment with note
- **WHEN** owner updates `paidAmount` to less than total due and sets status to `PARTIAL`
- **THEN** the system MUST persist updated amount, status, and note

### Requirement: Overpayment MUST be blocked
The system MUST reject updates where `paidAmount` exceeds `amountDue`.

#### Scenario: Reject overpayment attempt
- **WHEN** owner submits `paidAmount` greater than bill `amountDue`
- **THEN** the system MUST return a validation error and keep original bill data

### Requirement: Status and paid amount MUST remain consistent
The system MUST enforce consistency between status and paid amount.

#### Scenario: Paid status requires full settlement
- **WHEN** owner sets status to `PAID`
- **THEN** the system MUST require `paidAmount` to equal `amountDue`
