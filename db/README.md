# PostgreSQL setup

Accounts and signed-in applications use PostgreSQL. The Demo uses temporary sample data.

## Local development

Install the PostgreSQL command-line tools (`psql` and `pg_isready`), then run this from the project folder. The password here is just for the local container.

```sh
docker network create careertrack-dev
docker run -d --name careertrack-postgres --network careertrack-dev \
  -p 127.0.0.1:5432:5432 -v careertrack-dev-data:/var/lib/postgresql/data \
  -e POSTGRES_DB=careertrack_dev -e POSTGRES_PASSWORD=local-postgres-only postgres:17-alpine

export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=careertrack_dev
export PGPASSWORD=local-postgres-only
until pg_isready -q; do sleep 1; done
./db/migrate.sh
psql -X
```

At the `psql` prompt, create the role the app will log in as. Pick a password when prompted.

```sql
CREATE ROLE careertrack_app LOGIN;
\password careertrack_app
\q
```

Back in your shell, grant the app role access.

```sh
psql -X -v ON_ERROR_STOP=1 -v runtime_role=careertrack_app -f db/runtime-grants.sql

# Run this if you plan to run the database tests.
CAREERTRACK_ENV=development ./db/seed.sh

unset PGPASSWORD
```

Copy `.env.example` to `.env`. Replace `chosen-dev-password` with the password you picked for `careertrack_app`. URL-encode any special characters in the password.

```dotenv
CAREERTRACK_ENV=development
DATABASE_SSLMODE=disable
DATABASE_URL=postgresql://careertrack_app:chosen-dev-password@careertrack-postgres:5432/careertrack_dev
CAREERTRACK_ORIGIN=http://localhost:3000
```

```sh
docker build -t careertrack .
docker run --rm --network careertrack-dev --env-file .env \
  -p 127.0.0.1:3000:3000 careertrack
```

With the app running, check the connection from another terminal.

```sh
curl -fsS http://localhost:3000/api/ready
```

`/api/health` tells you if the server is up. `/api/ready` checks the database connection, the expected migration, and the runtime role. Open [localhost:3000](http://localhost:3000) and create an account. You can also open the Demo without an account.

## Sign-in settings

If you already have a database, run `./db/migrate.sh` and rerun `db/runtime-grants.sql` to apply new migrations and update the app role. Migration `006_application_management` adds the application fields and maps the old Closed status to Withdrawn, including existing history. Migration `007_application_details` adds job descriptions, contact and document references, and note edit timestamps. Migration `008_application_documents` adds optional private PostgreSQL attachments for the résumé and cover letter. Each file can be a PDF, DOC, or DOCX up to 2 MB. Migration `009_application_search` adds application update tracking and indexes for date, recent activity, and follow-up queries. Existing applications use their creation date for last-updated sorting until they change. Migration `010_interview_outcomes` adds optional interview outcomes and their recorded times. Migration `011_interview_management` adds interview types, interviewer names, preparation notes, and rescheduling timestamps. Migration `012_follow_up_completion` keeps the optional follow-up date and adds a completion timestamp. A new date reopens the follow-up. Active timing uses the browser’s local date, and completed items are excluded from upcoming follow-ups. Migration `013_follow_up_history` records follow-up activity in the same transaction as the change. It starts tracking when the migration is applied. Run the grants script again after applying the migrations.

Set `CAREERTRACK_ORIGIN` to the exact address in your browser, without a trailing slash. Use the Vite origin if you access the UI through Vite, and the HTTPS origin on Render. Set `CAREERTRACK_ENV=development` for local HTTP only.

Sessions last seven days. Signing out revokes the current session. Passwords must be 12–128 bytes and are hashed with libsodium Argon2id. Auth writes require the configured origin and a custom header. Login limits are per server process.

## Account settings

Apply migration `014_account_settings` and rerun `db/runtime-grants.sql` before starting the new app version. The migration adds narrowly scoped account functions and changes how verified logins create sessions.

Changing a password requires the current password. The password update and revocation of other sessions happen in one transaction. The session used to change the password remains active. Account deletion requires the current password and the confirmation text `DELETE`. PostgreSQL removes the account, its sessions, and its applications with their interviews, notes, status history, follow-up history, and attachments through cascading foreign keys in the same transaction.

The JSON export includes application fields, notes, interviews, both histories, and attachment filenames and metadata. Download the actual résumé or cover letter from the application detail page. Theme preference is saved in the browser.

## Neon and Render

1. Use the **direct** Neon hostname and the database owner's credentials for migrations. Set `PGHOST`, `PGDATABASE`, and `PGUSER` from Neon and supply the password through your local PostgreSQL credentials. Set `PGSSLMODE=verify-full` and point `PGSSLROOTCERT` at your system CA bundle. On Debian that's `/etc/ssl/certs/ca-certificates.crt`.
2. Run `./db/migrate.sh`. Create `careertrack_app`, set its password, and run the grant command as shown above. Use a separate login with no table ownership, superuser access, or `BYPASSRLS`.
3. In Render, set `DATABASE_URL` to the direct Neon URL for `careertrack_app` and set the health check path to `/api/ready`. Run new migrations before restarting the app.

The app verifies the certificate and hostname even if the Neon URL says `sslmode=require`. The Docker image already has a CA bundle. Set `DATABASE_SSL_ROOT_CERT` if you need to use a different one. Keep `DATABASE_SSLMODE=disable` for local development with `CAREERTRACK_ENV=development`.

For TLS errors, see [Neon's connection guide](https://neon.com/docs/connect/connection-errors) or the [libpq TLS docs](https://www.postgresql.org/docs/17/libpq-ssl.html).

## Analytics

Overview and Analytics count a submission when the application is currently outside Saved and has an application date. If the date is missing, the current status or status history must show Applied, Screening, Interview, Offer, or Rejected. An undated Withdrawn application needs that evidence too. Future-dated submissions count toward the total immediately and appear in date-based charts once their date arrives.

| Metric | Definition |
| --- | --- |
| Total submitted | Number of applications that meet the submission rule above. |
| Response rate | Submitted applications recorded in Screening, Interview, Offer, or Rejected at least once, divided by total submitted. |
| Interview conversion | Submitted applications recorded in Interview at least once, divided by total submitted. |
| Offer rate | Submitted applications recorded in Offer at least once, divided by total submitted. |
| Rejection rate | Submitted applications recorded in Rejected at least once, divided by total submitted. |
| Average time to first response | Average calendar days from the application date to the first recorded transition into a response status. The denominator is the number of submitted applications with an application date, an initial history entry, and a first response recorded as a transition from a known non-response status on or after the application date. |
| Submissions per week and month | Count of dated submissions in each of the latest eight Monday-start weeks or six calendar months, including the current partial period. Empty periods count as zero. |
| Current status distribution | Count of all tracked applications by current status, including Saved and Withdrawn. |
| Outcomes by source | Submitted count and the four outcome counts per source, using the same rules as the rates. Source names are grouped without regard to capitalization and blank sources appear together. |

Milestone rates and response timing use the current status and history since the most recent entry into Saved or Applied. Returning to either status starts a new attempt for Analytics. Later stages such as Rejected can preserve an Interview milestone from the same attempt. One application can count toward multiple rates. Missing history can leave earlier milestones unknown. For example, an Offer counts as a response and an offer. Interview conversion still requires an Interview status.

Response timing uses the browser’s time zone to turn the status timestamp into a calendar date. That timestamp measures when the status was saved in CareerTrack. An application created directly in a response status has evidence of a response but no observed response transition. Undated submissions can count toward rates and source outcomes. Rates with zero submissions and timing with zero eligible samples appear as a dash.

On Overview, active applications are in Applied through Offer, and Applied is the awaiting-response stage. Its interview count includes recorded rounds other than cancellations.

## Migrations and tests

`./db/migrate.sh` uses your PostgreSQL connection settings. It applies new files in number order, wraps each one in a transaction, and records what ran. An advisory lock keeps two runs from applying the same migration. For schema changes, add the next numbered file.

Pass a trusted server-side user ID to the repository. It sets the row-level security context for that transaction. Interviews, notes, and status history follow the application's ownership. A database trigger writes history in the same transaction as the application change. Saving the same status adds no entry. The app role can read history. The timeline uses the application creation time, status transition times, interview scheduling time, and recorded outcome time. For future analytics, these timestamps keep transitions and recorded outcomes separate from the application date and the scheduled interview time. Interview times are stored as PostgreSQL `timestamptz` values and shown in the browser’s local time zone. A status timestamp records when the change was saved in CareerTrack. It does not establish the exact time an employer responded. Company details live on the application record.

The seed adds fictional users, applications, interviews, and notes without creating credentials or sessions. The commands below require local test files in `backend/tests/`. Run them against a disposable database after migrating and seeding it. The tests write their own sample records too.

```sh
docker build --target backend-build --build-arg BUILD_TESTING=ON -t careertrack-db-test .
docker run --rm --network careertrack-dev --env-file .env careertrack-db-test \
  ctest --test-dir /build --output-on-failure
```

With the app running against a disposable development database, run the HTTP
CRUD and cross-account tests. The test creates two fictional accounts.

```sh
CAREERTRACK_ENV=development CAREERTRACK_TEST_ORIGIN=http://localhost:3000 \
  python3 backend/tests/applications_api_test.py
```
