## ADDED Requirements

### Requirement: Manage room and tenant master records
The system SHALL allow the owner to create, update, list, and archive room and tenant records.

#### Scenario: Create a rentable room record
- **WHEN** the owner submits a room number and room status
- **THEN** the system MUST persist the room as a master data record

### Requirement: Contracts MUST link room and tenant without overlap
The system SHALL store contracts as the relationship pivot between one room and one tenant, and MUST reject overlapping active contracts for the same room.

#### Scenario: Reject overlapping active contracts
- **WHEN** the owner creates a contract whose active period overlaps an existing active contract for the same room
- **THEN** the system MUST return a validation error and refuse creation

### Requirement: Contract billing parameters MUST be configurable
The contract model SHALL include base monthly rent, electricity rate, optional miscellaneous fee, and initial meter reading.

#### Scenario: Accept nullable miscellaneous fee
- **WHEN** the owner creates a contract with miscellaneous fee omitted
- **THEN** the system MUST store miscellaneous fee as `NULL` and keep contract valid

### Requirement: Deposit status MUST be managed independently
The system SHALL manage deposit amount and deposit status independently from recurring monthly bills.

#### Scenario: Update deposit status without changing monthly bill
- **WHEN** the owner marks deposit status as refunded
- **THEN** the system MUST update deposit fields only and leave monthly bills unchanged

### Requirement: Contract rent override periods MUST be supported
The system SHALL support rent overrides that apply to one or more billing months within a contract.

#### Scenario: Apply one override across multiple months
- **WHEN** the owner configures an override for two consecutive billing months
- **THEN** the billing engine MUST use the override rent for both months instead of base monthly rent
