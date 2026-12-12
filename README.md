# CareerTrack

I built CareerTrack to keep my job applications, interviews, and follow-ups in one place. You can try it in Demo mode without an account.

## Run locally

Copy [`.env.example`](.env.example) to `.env` and fill in your PostgreSQL URLs. Set `CAREERTRACK_ENV=development` and `CAREERTRACK_ORIGIN=http://localhost:3000`.

```sh
docker build -t careertrack .
docker run --rm --env-file .env -p 3000:3000 careertrack
```

Open [localhost:3000](http://localhost:3000).

## Deploy

Connect the repo to Render using [`render.yaml`](render.yaml). Use a free Neon database and set `DATABASE_URL`, `DATABASE_MIGRATION_URL`, and `CAREERTRACK_INVITATION_CODE` in Render.
