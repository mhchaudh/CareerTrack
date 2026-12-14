# CareerTrack

I built CareerTrack to keep track of which résumé I sent to each company, who I spoke to and when to follow up.

**[Try the board](https://careertrack-83q8.onrender.com/#/demo/board)** &nbsp; · &nbsp; [Open CareerTrack](https://careertrack-83q8.onrender.com/)

[![CareerTrack demo board with job applications grouped by hiring stage](readme-assets/board.webp)](https://careertrack-83q8.onrender.com/#/demo/board)

## Try a status change

Drag **Paperwell** from **Applied** to **Screening**, then open the card. The timeline records the move. Reschedule the follow-up and you'll see that change there too.

Each application keeps its own résumé, cover letter, interview dates and notes. The analytics page shows response rates and how long it takes to hear back. You can try the demo without an account. Refreshing the page resets the sample data.

## How the board saves changes

The [React and TypeScript board](frontend/src/features/board.tsx) handles both drag-and-drop and the status menu on each card. In the demo, changes live in [React state](frontend/src/App.tsx). For signed-in users, the [C++20 API](backend/src/applications.cpp) uses Drogon coroutines to write changes to PostgreSQL. [Row-level security](db/migrations/004_ownership.sql) limits each account to its own applications.

## Run locally

You'll need Docker and a PostgreSQL database with two logins. Copy [`.env.example`](.env.example) to `.env` and use direct connection strings to the same database.

- Set `DATABASE_MIGRATION_URL` to the schema owner's connection string.
- Set `DATABASE_URL` to the restricted application login's connection string.

For local HTTP, change these two settings in `.env`.

```dotenv
CAREERTRACK_ENV=development
CAREERTRACK_ORIGIN=http://localhost:3000
```

For a local PostgreSQL instance without TLS, set `DATABASE_SSLMODE=disable`. Keep the default for Neon.

```sh
docker build -t careertrack .
docker run --rm --env-file .env \
  -p 3000:3000 careertrack
```

The container [runs migrations](db/start-container.sh) before starting the app. Open [localhost:3000](http://localhost:3000).

I used OpenAI Codex to help build and refine the frontend.
