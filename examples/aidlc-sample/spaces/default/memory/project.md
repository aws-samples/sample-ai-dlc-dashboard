# Project-Level Rules

## Decided

- The "reminder" business term maps to the `Notification` aggregate in the codebase. (learned 2026-07-15)
- Single-repo intent; all work targets the workspace root. (learned 2026-07-15)

## Forbidden

- NEVER schedule reminders directly from the API handler — always enqueue through the scheduler service (affirmed 2026-07-15)
- NEVER hardcode credentials or API keys; resolve secrets at runtime via the secrets manager (affirmed 2026-07-15)

## Mandated

- ALWAYS publish a cache-invalidation event when a reminder's status changes (affirmed 2026-07-15)
- ALWAYS include an integration test for every new scheduler job type (affirmed 2026-07-15)
