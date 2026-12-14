# CareerTrack

I built CareerTrack to keep track of where I've applied, when I need to follow up and how my job search is going.

**[Live app](https://careertrack-83q8.onrender.com)** — try the guest demo without creating an account.

## Features

- Drag-and-drop Kanban board for application stages.
- Interview scheduling, notes, attachments and follow-up history.
- Analytics for application responses and outcomes.
- Guest mode; demo changes reset on refresh.

## Under the hood

CareerTrack has a React frontend and a C++20 backend built with Drogon. The API exposes 30 operations and uses coroutines for asynchronous PostgreSQL transactions. Authentication uses sessions, Argon2id password hashing and CSRF protection. PostgreSQL row-level security restricts access to each user's records.

| Frontend | Backend | Database |
| --- | --- | --- |
| React, TypeScript, Vite, Tailwind CSS, dnd-kit, Recharts | C++20, Drogon, CMake, libsodium | PostgreSQL / Neon |

Docker builds and serves the application on Render. Database migrations run on startup.

## Run locally

Requires Docker and a PostgreSQL database with separate schema-owner and application roles.

Copy [`.env.example`](.env.example) to `.env` and configure:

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

[Backend](backend/) · [Frontend](frontend/) · [Database migrations](db/migrations/)

I used OpenAI Codex to help build and refine the frontend.
