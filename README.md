<h1 align="center"><img src="readme-assets/title.svg" alt="CareerTrack" width="100%"></h1>

<p align="center">
  <a href="https://careertrack-83q8.onrender.com/">Live site</a> &nbsp;·&nbsp;
  <a href="https://careertrack-83q8.onrender.com/#/demo/board">Demo</a> &nbsp;·&nbsp;
  <a href="#setup">Setup</a> &nbsp;·&nbsp;
  <a href="#checks">Checks</a>
</p>

**CareerTrack** is a job application tracker with a React frontend, a C++20 REST API and a PostgreSQL database. Each application has a timeline that keeps the original submission, status changes, interviews and follow-ups together.

## Features

| Workspace | Function |
| --- | --- |
| Overview | Upcoming interviews, overdue follow-ups, weekly submissions and recent activity |
| Applications | Searchable records with contact details, job descriptions, notes, résumés and cover letters |
| Board | Drag-and-drop stages from saved jobs through interviews, offers and rejections |
| Interviews | Scheduling, preparation notes, interviewers and outcomes |
| Analytics | Response times, interview conversion, offer rates and submission trends |

<details>
<summary><strong>Board screenshot</strong> · Sample applications in guest mode</summary>

[![CareerTrack with job applications arranged by hiring stage](readme-assets/board.webp)](https://careertrack-83q8.onrender.com/#/demo/board)

The [guest demo](https://careertrack-83q8.onrender.com/#/demo/board) keeps sample records in memory. Refreshing resets changes. Persistent storage and analytics require an account.

</details>

## Architecture

- **Frontend.** [React and TypeScript](frontend/src) run on Vite. The board uses dnd-kit for dragging cards, and Recharts draws the analytics views.
- **API.** [Drogon handlers](backend/src/applications.cpp) use C++20 coroutines for database operations. [Authentication](backend/src/auth.cpp) uses Argon2id password hashing and server-side sessions.
- **Database.** PostgreSQL [row-level security](db/migrations/004_ownership.sql) scopes records to each account. The [container entrypoint](db/start-container.sh) runs migrations with a separate schema owner before starting the service with a restricted login.

## Setup

### Frontend demo

With Node.js and npm installed, start Vite from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Append `#/demo/board` to the URL Vite prints, usually [localhost:5173/#/demo/board](http://localhost:5173/#/demo/board). This route uses [sample data](frontend/src/features/sample-data.ts) and runs without the API.

<details>
<summary><strong>Full application</strong> · Docker and PostgreSQL</summary>

From the repository root, copy [`.env.example`](.env.example) to `.env`. Create two logins for one PostgreSQL database and use direct connection strings.

- `DATABASE_MIGRATION_URL` uses the schema owner.
- `DATABASE_URL` uses the restricted application login.

For local HTTP set the following values.

```dotenv
CAREERTRACK_ENV=development
CAREERTRACK_ORIGIN=http://localhost:3000
```

Keep TLS verification enabled for Neon. Only set `DATABASE_SSLMODE=disable` for a local database without TLS.

```sh
docker build -t careertrack .
docker run --rm --env-file .env -p 3000:3000 careertrack
```

Open [localhost:3000](http://localhost:3000). The [health endpoint](http://localhost:3000/api/health) returns `{"status":"ok"}` when the server is running.

</details>

## Checks

Run `npm run typecheck` and `npm run lint` from `frontend/`. For a manual check, move a demo application between stages, open its timeline and verify that the previous and new stages appear.

---

<sub>I used OpenAI Codex to help build and refine the frontend.</sub>
