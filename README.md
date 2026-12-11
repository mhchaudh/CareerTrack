# CareerTrack

I’m building CareerTrack to keep my job applications and interviews in one place. The screens use sample data for now.

## Run locally

Start Docker and run these from the project folder.

```sh
docker build -t careertrack .
docker run --rm -p 127.0.0.1:3000:3000 careertrack
```

Open [localhost:3000](http://localhost:3000). You can try the preview without a database.

For local PostgreSQL or Neon, see the [database setup](db/README.md).
