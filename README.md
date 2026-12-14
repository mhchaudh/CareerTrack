<h1 align="center"><img src="readme-assets/title.svg" alt="CareerTrack" width="100%"></h1>

<p align="center">
  <a href="https://careertrack-83q8.onrender.com/">Live site</a> ·
  <a href="https://careertrack-83q8.onrender.com/#/demo/board">Demo</a> ·
  <a href="#features">Features</a> ·
  <a href="#setup">Setup</a> ·
  <a href="#checks">Checks</a>
</p>

<p align="center">
  <code>C++20</code> <code>Drogon</code> <code>React</code> <code>TypeScript</code> <code>PostgreSQL</code> <code>Recharts</code> <code>Docker</code> <code>Render</code>
</p>

**CareerTrack** keeps a record of a job search from the first saved posting to the final decision. Each application has a timeline of status changes, interviews and follow-ups, alongside the original posting and the documents sent with it.

## <img src="readme-assets/section-01.svg" width="42" alt="" align="absmiddle">Features

| Workspace | Function |
| --- | --- |
| **Overview** | Upcoming interviews, overdue follow-ups, weekly submissions and recent activity |
| **Applications** | Searchable records with contact details, job descriptions, notes, résumés and cover letters |
| **Board** | Drag-and-drop stages from saved jobs through interviews, offers and rejections |
| **Interviews** | Scheduling, preparation notes, interviewers and outcomes |
| **Analytics** | Response times, interview conversion, offer rates and submission trends |

> **Guest demo** &nbsp; Changes to sample applications reset on refresh. Saving records and viewing analytics require an account.

## <img src="readme-assets/section-02.svg" width="42" alt="" align="absmiddle">Architecture

**React client**<br>
Vite serves the [TypeScript frontend](frontend/src) during development. The board uses dnd-kit for dragging cards, and Recharts draws the analytics views.

**C++ REST API**<br>
[Drogon handlers](backend/src/applications.cpp) use C++20 coroutines for database operations. [Authentication](backend/src/auth.cpp) uses Argon2id password hashing and server-side sessions.

**PostgreSQL**<br>
The database uses [row-level security](db/migrations/004_ownership.sql) to isolate each account’s records. The [container entrypoint](db/start-container.sh) runs migrations with a separate schema owner before starting the service with a restricted login.

## <img src="readme-assets/section-03.svg" width="42" alt="" align="absmiddle">Setup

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

## <img src="readme-assets/section-04.svg" width="42" alt="" align="absmiddle">Checks

From `frontend/`, run the TypeScript and ESLint checks.

```sh
npm run typecheck
npm run lint
```

To check the board, move a demo application between stages, open its timeline and verify that the previous and new stages appear.

---

<sub>I used OpenAI Codex to help build and refine the frontend.</sub>
