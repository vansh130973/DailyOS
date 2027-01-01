# DailyOS staged development plan

This is the working backlog derived from the supplied blueprint and the repository review. Complete one dependable end-to-end slice at a time.

## P0 - Stabilize the current foundation

- [x] Keep Telegram out of scope.
- [x] Stop seeding sample financial, fitness, career and email records into new authenticated accounts.
- [x] Make task and expense create endpoints idempotent when the caller supplies an idempotency key.
- [x] Validate reminder ownership when linking a task.
- [x] Clearly label automation test actions as previews, not executions.
- [x] Disclose missing Gmail/job/fitness integrations in the UI.
- [ ] Install dependencies and pass typecheck, unit tests and production build in CI.
- [ ] Add API integration tests for authentication, user isolation, idempotency and validation.

## P1 - Complete planner and notification loop

- [ ] Add a persistent notification table and notification preferences.
- [ ] Add device registration for Expo push tokens.
- [ ] Add a durable scheduler/worker for reminders, morning briefing and evening review.
- [ ] Add bounded retries, deterministic run keys, cooldowns and failure history.
- [ ] Add notification actions: complete, snooze, dismiss and reschedule.
- [ ] Add a reminder test covering Asia/Kolkata and user-configured timezones.

## P2 - Native mobile application

- [ ] Create an Expo application with Home, Assistant, My Day, Quick Capture and More navigation.
- [ ] Use the shared API and existing identity provider; do not create a second user database.
- [ ] Add offline capture queue with client-generated idempotency keys.
- [ ] Add Expo push registration and notification deep links.
- [ ] Exercise loading, error, empty, offline and retry states on a device/simulator.

## P3 - Complete personal modules

- [ ] Fitness: food catalog, serving units, nutrition provenance, workouts/exercises/sets and dated body measurements.
- [ ] Career: job source adapters, job opportunity records, saved/interested pipeline state, application events and skill-match explanations.
- [ ] Email: Gmail OAuth, minimal scopes, sync checkpoint, revoke/disconnect flow, read-only digest and user-requested draft creation.
- [ ] Learning: goals, roadmaps, topics, subtopics, resources and progress summaries.
- [ ] Projects: milestones, notes, labels, blockers, estimates and read-only GitHub repository sync.
- [ ] Expenses: recurring transactions, category budgets, threshold notifications and CSV export.

## P4 - AI and automation runtime

- [ ] Expand server-side tools to cover the approved module actions.
- [ ] Persist individual tool runs with arguments, results, duration and status.
- [ ] Add targeted clarification for ambiguous amounts, dates, portions and recipients.
- [ ] Add a versioned automation definition with trigger, conditions, actions, destination and approval policy.
- [ ] Implement scheduled/event triggers, single-flight protection and idempotent run records.
- [ ] Keep external actions approval-gated; never send email or submit applications automatically.

## P5 - Production hardening

- [ ] Add request rate limits and security headers.
- [ ] Add secret rotation and encrypted provider token storage.
- [ ] Add backups and restore drills.
- [ ] Add structured logs, health/readiness checks and error monitoring.
- [ ] Add export and privacy deletion workflows.
- [ ] Add CI gates for lint/typecheck, tests, migrations and production build.

## First target acceptance flow

A user signs in on the web app, creates a task through the AI assistant, sees it in My Day, receives a reminder at the correct local time, and sees the same data in the mobile app. The first acceptance version must prove authentication, shared API persistence, AI tool validation, idempotency, timezone-safe scheduling and actual notification delivery.
