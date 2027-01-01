# DailyOS

DailyOS is a private workspace for daily planning, reminders, fitness and diet logs, career tracking, learning sessions and projects. The approved platform scope is **Web + Mobile**. Telegram is out of scope.

> **Implementation status:** this repository currently contains a responsive React web application served by Express. It is not yet the complete Next.js + Expo web/native split described in the product blueprint. See [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) for the implementation gap list.

## Current stack

- React 19 + Vite + TypeScript for the responsive web interface
- Express 4 + TypeScript for the HTTP API and production web server
- Firebase Authentication (Google sign-in) for user identity
- PostgreSQL + Drizzle ORM for application data
- Gemini API through the server-side Google Gen AI SDK for AI interactions and tool calling
- Zod for request and tool-argument validation

The current UI has a mobile layout, but a native Expo application, mobile push registration and offline queue have not been added yet.

## Features currently represented in the app

- Overview, tasks, subtasks, schedule, habits and reminders
- Learning session logging
- Project and project-task tracking
- Meal and workout logging
- Manual job-application tracking
- Legacy email draft and approval records retained as backend data; the app does not create approval requests or send those drafts
- Automation definitions, editable daily times, toggles and preview-run history
- Profile preferences, JSON export and audit history

Some modules are interface/data foundations only. Expense, assistant and legacy approval records remain in the backend but are hidden from the current app interface. DailyOS sends only system notifications to the signed-in account: due pending reminders, the 8:00 AM local briefing with an overdue task summary, and deadline alerts within 24 hours of due time (09:00 local when a task has no start time). It does not create approval requests or send user-created email drafts or messages to other recipients. Delivery requires `RESEND_API_KEY` and a verified `EMAIL_FROM` on the server. Live Gmail sync, job discovery, scheduled automation execution, body measurements, a food catalog, Forma Fitness sync and a native mobile client remain future work.

## Requirements

- Node.js 22 or newer
- PostgreSQL 14 or newer (managed PostgreSQL is also suitable)
- Firebase project with Google sign-in enabled
- Gemini API key only if you use the retained server-side assistant API (it is hidden from the current app UI)

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a PostgreSQL database and user.

3. Copy `.env.example` to `.env` and fill in the database credentials and `GEMINI_API_KEY`.

4. Confirm `firebase-applet-config.json` points to your Firebase project. The browser configuration is public client configuration; do not put service-account private keys in this file. The server uses the Firebase Admin SDK and must have application-default credentials or an equivalent service identity in its runtime.

5. Apply the checked-in Drizzle migrations using the configured database credentials. For example, after confirming the target database is correct:

   ```bash
   npx drizzle-kit migrate --config=src/db/drizzle.config.ts
   ```

   Review pending migration SQL before applying it to a database containing important data.

6. Start the development server:

   ```bash
   npm run dev
   ```

7. Open `http://localhost:3000`. Use **Explore demo** to inspect sample data without writing it to your authenticated account, or sign in with Google for the live database workspace.

## Useful scripts

```bash
npm run dev        # Express + Vite development server
npm run build      # Build the web client into dist/
npm start          # Start Express; set NODE_ENV=production to serve dist/
npm run typecheck  # TypeScript check
npm test           # Utility tests
npm run check      # Typecheck, tests and production web build
```

## Environment variables

See `.env.example`. The API expects the server-side database and Gemini values at runtime. Set `SQL_SSL=true` when your managed PostgreSQL provider requires TLS, and configure its CA trust correctly rather than disabling certificate verification by default. Do not commit `.env` or deploy secrets in client-side `VITE_*` variables.

## Authentication and account data

The API requires a Firebase ID token in the `Authorization: Bearer <token>` header. Firebase Admin verification is performed server-side. New authenticated workspaces are initialized empty; sample content is only used by the explicit demo-preview mode. Existing accounts that were populated by an earlier prototype are not automatically cleaned up, to avoid deleting user data.

## Important behavior boundaries

- An automation **Preview run** records a preview only. No schedule, worker or delivery action runs yet.
- DailyOS system emails go only to the signed-in account through Resend. Reminder and deadline sends are deduplicated in PostgreSQL; user-created email drafts are never sent.
- Career currently tracks roles entered by the user; live job discovery and submissions are not connected.
- Fitness currently logs meals and workouts; nutrition values may be estimates. Weight/measurement history and the Forma Fitness connector are not connected.
- No Telegram bot, Telegram API, webhook or account linking is included.

## Product blueprint

The original product specification supplied with this project is preserved at `docs/reference/DailyOS_Product_Technical_Blueprint_v1.txt`. The PDF export is in `docs/reference/DailyOS_Full_Project_Blueprint_v1.pdf`. These reference copies are kept outside the public web root. Current code status and the staged implementation plan are documented in [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) and [`docs/DEVELOPMENT_PLAN.md`](docs/DEVELOPMENT_PLAN.md).
