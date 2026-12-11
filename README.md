# CareerTrack

A small app I’m building to keep track of job applications and interviews. The current version uses sample data.

## Run locally

From the project folder, with Docker running:

```sh
docker build -t careertrack .
docker run --rm -p 127.0.0.1:3000:3000 careertrack
```

Open [localhost:3000](http://localhost:3000).