# CareerTrack

I built CareerTrack to keep track of where I’ve applied, what stage I’m at, and who I need to follow up with. It has a Kanban board, interview scheduling, application notes and attachments, and an analytics page for tracking responses and outcomes.

You can sign up to save your applications or open the demo to try it without an account. Demo changes reset when you refresh.

## Tech Stack

- React, TypeScript, Vite, and Tailwind CSS
- dnd-kit for the Kanban board and Recharts for analytics
- C++20, Drogon, and CMake for the backend
- PostgreSQL on Neon, with libsodium for password hashing
- Docker and Render for hosting

I used OpenAI Codex to help build and refine the frontend.

## Run Locally

You’ll need Docker and a PostgreSQL database with a schema owner and a separate app login. Copy [`.env.example`](.env.example) to `.env` and set `DATABASE_MIGRATION_URL` to the owner’s connection string and `DATABASE_URL` to the app login’s connection string. The container runs migrations on startup.

Set `CAREERTRACK_ENV=development` and `CAREERTRACK_ORIGIN=http://localhost:3000`, then run:

```bash
docker build -t careertrack .
docker run --rm --env-file .env -p 3000:3000 careertrack
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Live Site

[careertrack-83q8.onrender.com](https://careertrack-83q8.onrender.com)
