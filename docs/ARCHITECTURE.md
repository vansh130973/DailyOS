# DailyOS architecture

## Current runtime

```mermaid
flowchart TD
  B[Browser: responsive React + Vite] --> S[Express server]
  S --> A[Authenticated REST API]
  A --> F[Firebase Admin token verification]
  A --> D[(PostgreSQL via Drizzle)]
  A --> G[Gemini AI interaction API]
  S --> V[Vite dev middleware / static dist]
```

The current project is intentionally a single deployable web/API process. Domain data is stored in PostgreSQL. Firebase is used for identity, not as the application database. Gemini credentials remain on the server.

## Target product topology from the supplied blueprint

```mermaid
flowchart TB
  WEB[Next.js web dashboard] --> API[Central TypeScript API]
  MOB[Expo mobile app] --> API
  API --> AUTH[Authentication and authorization]
  AUTH --> DOMAIN[Domain services and validated AI tools]
  DOMAIN --> DB[(PostgreSQL)]
  DOMAIN --> QUEUE[Background queue]
  QUEUE --> WORKER[Scheduled and event workers]
  WORKER --> DELIVER[Web, mobile and email delivery adapters]
  DOMAIN --> PROVIDERS[Gmail, GitHub, job sources, Forma Fitness]
```

## Architectural rules

- PostgreSQL is the authoritative store for DailyOS records.
- All clients call the same authenticated API. No client writes directly to PostgreSQL.
- Every API query and mutation must be scoped to the authenticated user.
- The AI may request only allow-listed tools. The API validates tool arguments and applies permissions before writes.
- External actions such as sending an email, submitting an application or destructive actions require explicit, auditable user approval.
- Store monetary values as decimal strings/NUMERIC, not binary floating point.
- Use the user's IANA timezone for date interpretation and scheduling; store absolute timestamps in UTC when time-based events are introduced.
- Every retryable command needs a stable idempotency key.
- Provider integrations must be isolated behind adapters and secrets must remain server-side.

## Migration approach

1. Keep the current React/Express/Drizzle/Firebase/Gemini foundation stable while closing correctness and security gaps.
2. Extract domain services and API contracts into shared packages without changing the database behavior.
3. Add a dedicated Expo app that uses the same API and authentication model.
4. Add persistent notifications and a real scheduler/worker with idempotent runs and bounded retries.
5. Add Gmail, GitHub, job-source and Forma Fitness provider adapters one at a time.
6. Revisit a Next.js migration only when the web app needs server-rendering or routing capabilities that justify the migration cost.
