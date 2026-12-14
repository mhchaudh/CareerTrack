# CareerTrack

A job application tracker with a C++ backend.

[Live app / guest demo](https://careertrack-83q8.onrender.com) · `C++20` `Drogon` `React` `PostgreSQL`

I built CareerTrack to keep track of where I've applied, what stage I'm at and who I need to follow up with.

| 30 REST API operations | C++20 coroutines | PostgreSQL row-level security |
| :---: | :---: | :---: |

## Application workflow

- Kanban board for tracking applications by stage.
- Interview scheduling and follow-up history.
- Application notes, attachments and activity.
- Analytics for responses and outcomes.
- Guest demo without registration; changes reset on refresh.

## Architecture

```text
React / TypeScript / Vite
            |
         REST API
            |
     C++20 / Drogon
            |
  PostgreSQL (Neon)
```

The backend uses asynchronous PostgreSQL transactions, session authentication, Argon2id password hashing, CSRF protection and database-level ownership restrictions. Docker packages the frontend and backend, with migrations applied at startup.

## Stack

| Area | Tools |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, dnd-kit, Recharts |
| Backend | C++20, Drogon, CMake, libsodium |
| Database | PostgreSQL, Neon |
| Deployment | Docker, Render |

I used OpenAI Codex to help build and refine the frontend.

## Run locally

You'll need Docker and a PostgreSQL database with a schema owner and separate restricted application login.

Copy [`.env.example`](.env.example) to `.env` and set:

```dotenv
DATABASE_MIGRATION_URL=<schema owner connection string>
DATABASE_URL=<application role connection string>
CAREERTRACK_ENV=development
CAREERTRACK_ORIGIN=http://localhost:3000
```

```bash
docker build -t careertrack .
docker run --rm --env-file .env -p 3000:3000 careertrack
```

Open [localhost:3000](http://localhost:3000).

## Source

[backend/](backend/) — API and authentication · [frontend/](frontend/) — application interface · [db/migrations/](db/migrations/) — schema and access policies
