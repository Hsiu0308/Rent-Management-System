## ADDED Requirements

### Requirement: Authentication MUST use Google OAuth
The system SHALL authenticate users via Google OAuth for MVP access.

#### Scenario: Successful Google sign-in
- **WHEN** a user completes Google OAuth callback successfully
- **THEN** the system MUST establish an authenticated session

### Requirement: Authorization MUST restrict access to owner allowlist
The system MUST allow application access only to configured owner email identities.

#### Scenario: Deny non-allowlisted account
- **WHEN** an authenticated Google account email is not in the owner allowlist
- **THEN** the system MUST deny access to protected pages and APIs

### Requirement: Protected routes and APIs MUST require authenticated owner context
The system SHALL enforce owner authorization on dashboard pages and operational APIs.

#### Scenario: Block unauthenticated API request
- **WHEN** a request without valid owner session calls a protected API endpoint
- **THEN** the system MUST respond with unauthorized status
