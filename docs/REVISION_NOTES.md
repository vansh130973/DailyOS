# DailyOS repository update notes

**Review date:** 31 December 2026  
**Source:** user-uploaded `dailyos.zip`  
**Product scope:** Web + Mobile. Telegram is excluded.

## What changed in this update

- Reworked the README to describe the actual repository, setup steps, environment variables, current capabilities and unfinished integrations.
- Added an implementation matrix, architecture note and staged development plan against the supplied DailyOS product/technical blueprint.
- Moved the supplied text and PDF blueprint references out of the public web directory into `docs/reference/`.
- Prevented new authenticated workspaces from being populated with demo records. Demo seed data remains a demo-preview concern; existing user records are not automatically deleted.
- Added calendar-valid date, time, timezone, currency and fixed-precision decimal validation shared by API and AI tool arguments.
- Added user-scoped idempotency handling for task and expense creation when the client supplies an `Idempotency-Key`.
- Added ownership validation when a reminder links to a task.
- Added a database readiness endpoint at `GET /api/ready` while retaining the liveness endpoint at `GET /api/health`.
- Changed automation test actions to explicitly create a preview/skipped record instead of implying that an actual schedule or external action ran.
- Updated fitness, career and inbox screens to disclose the integrations and data models that are not yet connected.
- Added project scripts for tests, typechecking and the combined check pipeline.

## Deliberately not represented as complete

- The repository remains a Vite/React web app served by Express. The native Expo application and separate Next.js web migration have not been implemented.
- Redis/BullMQ, durable reminder scheduling, background workers and real notification delivery are not implemented.
- Gmail OAuth and live synchronization, live job discovery, GitHub provider integration and Forma Fitness synchronization are not implemented.
- The current approval queue records a decision; it does not send email or submit job applications.
- No Telegram bot, Telegram API, webhook, account linking or bot workflow is included.

## Verification

- Source-level TypeScript/TSX transpilation scan: 26 files scanned, no syntax/transpilation diagnostics.
- Full `tsc --noEmit`, unit tests and Vite production build: not completed because dependencies could not be installed in this environment. See `IMPLEMENTATION_STATUS.md`.
- Before deploying, run `npm install`, inspect/apply database migrations against the intended database, and run `npm run check` in a network-enabled environment.
