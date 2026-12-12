#include "repository.h"

#include <coroutine>
#include <stdexcept>
#include <utility>

namespace careertrack
{
namespace
{
// Overview and Analytics share the same submitted cohort.
constexpr char submittedCohort[] = R"(submitted AS (
    SELECT a.* FROM owned a
    WHERE a.status <> 'saved'
      AND (a.applied_on IS NOT NULL
        OR (a.applied_on IS NULL AND (
            a.status IN ('applied', 'screening', 'interview', 'offer', 'rejected') OR EXISTS (
                SELECT 1 FROM careertrack.application_status_history h
                WHERE h.application_id = a.id AND (
                    h.new_status IN ('applied', 'screening', 'interview', 'offer', 'rejected')
                    OR h.previous_status IN ('applied', 'screening', 'interview', 'offer', 'rejected')
                )
            )
        )))
))";

using Transaction = std::shared_ptr<drogon::orm::Transaction>;

class CommitAwaiter : public drogon::CallbackAwaiter<bool>
{
  public:
    explicit CommitAwaiter(Transaction transaction) : transaction_(std::move(transaction))
    {
    }

    void await_suspend(std::coroutine_handle<> handle)
    {
        auto transaction = std::move(transaction_);
        transaction->setCommitCallback([this, handle](bool committed) {
            setValue(committed);
            handle.resume();
        });
        // Drogon submits COMMIT when its last transaction reference is released.
        transaction.reset();
    }

    void await_resume() const
    {
        if (!drogon::CallbackAwaiter<bool>::await_resume())
        {
            throw std::runtime_error("Database transaction could not be committed.");
        }
    }

  private:
    Transaction transaction_;
};

std::optional<std::string> returnedId(const drogon::orm::Result& rows)
{
    if (rows.empty())
    {
        return std::nullopt;
    }
    return rows[0]["id"].as<std::string>();
}
}  // namespace

Repository::Repository(drogon::orm::DbClientPtr client) : client_(std::move(client))
{
    if (!client_)
    {
        throw std::invalid_argument("A database client is required for the repository.");
    }
}

drogon::Task<Transaction> Repository::transactionFor(std::string userId) const
{
    auto transaction = co_await client_->newTransactionCoro();
    const auto rows = co_await transaction->execSqlCoro(
        R"(SELECT set_config('careertrack.user_id', ($1::uuid)::text, true)
           FROM pg_catalog.pg_roles
           WHERE rolname = current_user AND NOT (rolsuper OR rolbypassrls))",
        userId);
    if (rows.empty())
    {
        throw std::runtime_error("The database runtime role must enforce row-level security.");
    }
    co_return transaction;
}

drogon::Task<drogon::orm::Result> Repository::findUser(std::string userId) const
{
    auto transaction = co_await transactionFor(userId);
    co_return co_await transaction->execSqlCoro(
        "SELECT id, email, display_name, created_at FROM careertrack.users WHERE id = $1::uuid",
        userId);
}

drogon::Task<drogon::orm::Result> Repository::listSessions(std::string userId) const
{
    auto transaction = co_await transactionFor(userId);
    co_return co_await transaction->execSqlCoro(
        R"(SELECT id, created_at, expires_at, revoked_at
           FROM careertrack.auth_sessions WHERE user_id = $1::uuid
           ORDER BY expires_at DESC, id)",
        userId);
}

drogon::Task<drogon::orm::Result> Repository::exportApplications(std::string userId) const
{
    auto transaction = co_await transactionFor(userId);
    co_return co_await transaction->execSqlCoro(R"(
        SELECT jsonb_build_object('version', 1, 'applications', COALESCE(
            jsonb_agg((to_jsonb(a) - 'user_id') || jsonb_build_object(
                'notes_log', COALESCE((SELECT jsonb_agg(to_jsonb(n) - 'application_id' ORDER BY n.created_at, n.id)
                    FROM careertrack.application_notes n WHERE n.application_id = a.id), '[]'),
                'interviews', COALESCE((SELECT jsonb_agg(to_jsonb(i) - 'application_id' ORDER BY i.starts_at, i.id)
                    FROM careertrack.interviews i WHERE i.application_id = a.id), '[]'),
                'status_history', COALESCE((SELECT jsonb_agg(to_jsonb(h) - 'application_id' ORDER BY h.changed_at, h.id)
                    FROM careertrack.application_status_history h WHERE h.application_id = a.id), '[]'),
                'follow_up_history', COALESCE((SELECT jsonb_agg(to_jsonb(f) - 'application_id' ORDER BY f.changed_at, f.id)
                    FROM careertrack.application_follow_up_history f WHERE f.application_id = a.id), '[]'),
                'documents', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'kind', d.kind, 'filename', d.filename, 'uploaded_at', d.uploaded_at) ORDER BY d.kind)
                    FROM careertrack.application_documents d WHERE d.application_id = a.id), '[]')
            ) ORDER BY a.created_at, a.id), '[]')) AS export
        FROM careertrack.job_applications a WHERE a.user_id = $1::uuid)", userId);
}

drogon::Task<drogon::orm::Result> Repository::analytics(
    std::string userId, std::optional<std::string> asOf, std::string timeZone) const
{
    auto transaction = co_await transactionFor(userId);
    const auto sql = std::string{R"(WITH dates AS (
               SELECT today, date_trunc('week', today::timestamp) AS week_start,
                      date_trunc('month', today::timestamp) AS month_start,
                      COALESCE((SELECT name FROM pg_catalog.pg_timezone_names WHERE name = $3), 'UTC') AS time_zone
               FROM (SELECT COALESCE($2::date, CURRENT_DATE) AS today) d
           ), owned AS MATERIALIZED (
               SELECT id, status, source, applied_on FROM careertrack.job_applications WHERE user_id = $1::uuid
           ), )"} + submittedCohort + R"(, history AS MATERIALIZED (
               SELECT a.id AS application_id, h.id, h.changed_at, h.new_status,
                      CASE WHEN h.id <> r.id OR r.id IS NULL THEN h.previous_status END AS previous_status,
                      h.new_status IN ('screening', 'interview', 'offer', 'rejected') AS responds,
                      COALESCE((h.id <> r.id OR r.id IS NULL) AND
                          h.previous_status IN ('screening', 'interview', 'offer', 'rejected'), false) AS responded_before,
                      EXISTS (
                          SELECT 1 FROM careertrack.application_status_history initial
                          WHERE initial.application_id = a.id AND initial.previous_status IS NULL
                      ) AS has_initial
               FROM submitted a
               LEFT JOIN LATERAL (
                   SELECT id, changed_at FROM careertrack.application_status_history
                   WHERE application_id = a.id AND new_status IN ('saved', 'applied')
                   ORDER BY changed_at DESC, id DESC LIMIT 1
               ) r ON true
               JOIN careertrack.application_status_history h ON h.application_id = a.id
                   AND (r.id IS NULL OR (h.changed_at, h.id) >= (r.changed_at, r.id))
           ), milestones AS (
               SELECT application_id,
                      bool_or(responds OR responded_before) AS responded,
                      bool_or('interview' IN (previous_status, new_status)) AS interviewed,
                      bool_or('offer' IN (previous_status, new_status)) AS offered,
                      bool_or('rejected' IN (previous_status, new_status)) AS rejected,
                      bool_or(has_initial) AS has_initial
               FROM history GROUP BY application_id
           ), first_response AS (
               SELECT DISTINCT ON (application_id)
                      application_id, changed_at, previous_status, responds, responded_before
               FROM history WHERE responds OR responded_before
               ORDER BY application_id, changed_at, id
           ), measured AS (
               SELECT a.*,
                      COALESCE(m.responded, false) OR a.status IN ('screening', 'interview', 'offer', 'rejected') AS responded,
                      COALESCE(m.interviewed, false) OR a.status = 'interview' AS interviewed,
                      COALESCE(m.offered, false) OR a.status = 'offer' AS offered,
                      COALESCE(m.rejected, false) OR a.status = 'rejected' AS rejected,
                      COALESCE(m.has_initial, false) AS has_initial,
                      CASE WHEN m.has_initial AND f.previous_status IS NOT NULL AND f.responds AND NOT f.responded_before
                           THEN (f.changed_at AT TIME ZONE (SELECT time_zone FROM dates))::date - a.applied_on
                      END AS response_days
               FROM submitted a LEFT JOIN milestones m ON m.application_id = a.id
               LEFT JOIN first_response f ON f.application_id = a.id
           ), totals AS (
               SELECT count(*) AS submitted, count(*) FILTER (WHERE responded) AS responses,
                      count(*) FILTER (WHERE interviewed) AS interviews, count(*) FILTER (WHERE offered) AS offers,
                      count(*) FILTER (WHERE rejected) AS rejections, count(*) FILTER (WHERE applied_on IS NULL) AS undated,
                      count(*) FILTER (WHERE NOT has_initial) AS missing_initial_history,
                      count(*) FILTER (WHERE response_days >= 0) AS response_samples,
                      round(avg(response_days) FILTER (WHERE response_days >= 0), 1) AS average_response_days
               FROM measured
           ), periods AS (
               SELECT 'week' AS unit, p::date AS start_date, '1 week'::interval AS duration
               FROM dates, LATERAL generate_series(week_start - interval '7 weeks', week_start, interval '1 week') p
               UNION ALL
               SELECT 'month', p::date, '1 month'::interval
               FROM dates, LATERAL generate_series(month_start - interval '5 months', month_start, interval '1 month') p
           ), trend AS (
               SELECT unit, start_date, count(a.id) AS submitted
               FROM periods p LEFT JOIN submitted a ON a.applied_on >= p.start_date AND a.applied_on < p.start_date + p.duration
                   AND a.applied_on <= (SELECT today FROM dates)
               GROUP BY unit, start_date
           ), distribution AS (
               SELECT status, count(*) AS count FROM owned GROUP BY status
           ), sources AS (
               SELECT min(NULLIF(btrim(source), '')) AS source, count(*) AS submitted,
                      count(*) FILTER (WHERE responded) AS responses, count(*) FILTER (WHERE interviewed) AS interviews,
                      count(*) FILTER (WHERE offered) AS offers, count(*) FILTER (WHERE rejected) AS rejections
               FROM measured GROUP BY lower(NULLIF(btrim(source), ''))
           )
           SELECT jsonb_build_object(
               'totals', to_jsonb(totals),
               'weekly', (SELECT jsonb_agg(to_jsonb(t) - 'unit' ORDER BY start_date) FROM trend t WHERE unit = 'week'),
               'monthly', (SELECT jsonb_agg(to_jsonb(t) - 'unit' ORDER BY start_date) FROM trend t WHERE unit = 'month'),
               'distribution', COALESCE((SELECT jsonb_agg(to_jsonb(d) ORDER BY status) FROM distribution d), '[]'),
               'sources', COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY submitted DESC, source NULLS LAST) FROM sources s), '[]')
           ) AS analytics FROM totals)";
    co_return co_await transaction->execSqlCoro(sql, userId, asOf, timeZone);
}

drogon::Task<drogon::orm::Result> Repository::dashboard(
    std::string userId, std::optional<std::string> asOf) const
{
    auto transaction = co_await transactionFor(userId);
    const auto sql = std::string{R"(WITH dates AS (
               SELECT today, date_trunc('week', today::timestamp)::date AS week_start
               FROM (SELECT COALESCE($2::date, CURRENT_DATE) AS today) d
           ), owned AS MATERIALIZED (
               SELECT id, company_name, role_title, status, applied_on, created_at, follow_up_on, follow_up_completed_at
               FROM careertrack.job_applications WHERE user_id = $1::uuid
           ), )"} + submittedCohort + R"(, summary AS (
               SELECT count(*) AS application_count,
                      (SELECT count(*) FROM submitted) AS submitted,
                      count(*) FILTER (WHERE status IN ('applied', 'screening', 'interview', 'offer')) AS active,
                      count(*) FILTER (WHERE status = 'applied') AS awaiting_response,
                      count(*) FILTER (WHERE status = 'offer') AS offers,
                      (SELECT count(*) FROM submitted WHERE applied_on BETWEEN (SELECT week_start FROM dates) AND (SELECT today FROM dates)) AS submitted_this_week
               FROM owned
           ), weeks AS (
               SELECT week::date AS week_start
               FROM dates, LATERAL generate_series(
                   (dates.week_start - 35)::timestamp, dates.week_start::timestamp, interval '1 week'
               ) AS week
           ), weekly AS (
               SELECT w.week_start, count(a.id) AS submitted
               FROM weeks w LEFT JOIN submitted a
                   ON a.applied_on >= w.week_start AND a.applied_on < w.week_start + 7
                   AND a.applied_on <= (SELECT today FROM dates)
               GROUP BY w.week_start
           ), activity AS (
               SELECT a.id AS id, a.id AS application_id, a.created_at AS occurred_at,
                      'created'::text AS kind, NULL::text AS detail FROM owned a
               UNION ALL
               SELECT h.id, h.application_id, h.changed_at, 'status', h.new_status::text
               FROM owned a JOIN careertrack.application_status_history h ON h.application_id = a.id
               WHERE h.previous_status IS NOT NULL
               UNION ALL
               SELECT i.id, i.application_id, i.created_at, 'interview', i.title
               FROM owned a JOIN careertrack.interviews i ON i.application_id = a.id
           ), recent AS (
               SELECT e.*, a.company_name, a.role_title
               FROM activity e JOIN owned a ON a.id = e.application_id
               ORDER BY occurred_at DESC, kind, e.id LIMIT 6
           ), upcoming AS (
               SELECT i.id, i.application_id, a.company_name, i.title, i.starts_at
               FROM owned a JOIN careertrack.interviews i ON i.application_id = a.id
               WHERE i.outcome IS NULL AND COALESCE(i.ends_at, i.starts_at) >= now()
               ORDER BY i.starts_at, i.id LIMIT 4
           ), follow_ups AS (
               SELECT id AS application_id, company_name, role_title, follow_up_on,
                      follow_up_on < (SELECT today FROM dates) AS overdue,
                      row_number() OVER (
                          PARTITION BY follow_up_on < (SELECT today FROM dates) ORDER BY follow_up_on, id
                      ) AS position
               FROM owned WHERE follow_up_on IS NOT NULL AND follow_up_completed_at IS NULL
           )
           SELECT jsonb_build_object(
               'as_of', (SELECT today FROM dates),
               'summary', to_jsonb(summary) || jsonb_build_object(
                   'interviews', (SELECT count(*) FROM owned a
                       JOIN careertrack.interviews i ON i.application_id = a.id
                       WHERE i.outcome IS DISTINCT FROM 'cancelled')),
               'weekly', (SELECT jsonb_agg(to_jsonb(w) ORDER BY week_start) FROM weekly w),
               'recent', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY occurred_at DESC, kind, id) FROM recent r), '[]'),
               'upcoming_interviews', COALESCE((SELECT jsonb_agg(to_jsonb(i) ORDER BY starts_at, id) FROM upcoming i), '[]'),
               'follow_ups', COALESCE((SELECT jsonb_agg(to_jsonb(f) - 'position' ORDER BY follow_up_on, application_id)
                                       FROM follow_ups f WHERE position <= 4), '[]')
           ) AS dashboard
           FROM summary)";
    co_return co_await transaction->execSqlCoro(sql, userId, asOf);
}

drogon::Task<drogon::orm::Result> Repository::listApplications(std::string userId, ApplicationQuery query) const
{
    std::string sql = R"(SELECT id, company_name, company_website, role_title, job_url, status,
                  applied_on, created_at, COALESCE(updated_at, created_at) AS updated_at,
                  location, employment_type, deadline, salary_min, salary_max, currency, source, follow_up_on, notes,
                  to_jsonb(follow_up_completed_at) #>> '{}' AS follow_up_completed_at
           FROM careertrack.job_applications WHERE user_id = $1::uuid
             AND ($2::text IS NULL OR strpos(lower(concat_ws(' ', company_name, role_title, location)), lower($2)) > 0)
             AND ($3::careertrack.application_status IS NULL OR status = $3)
             AND ($4::text IS NULL OR employment_type = $4)
             AND ($5::date IS NULL OR applied_on >= $5)
             AND ($6::date IS NULL OR applied_on <= $6)
             AND ($7::text IS NULL OR lower(source) = lower($7))
             AND CASE $8::text
                   WHEN 'none' THEN follow_up_on IS NULL
                   WHEN 'completed' THEN follow_up_completed_at IS NOT NULL
                   WHEN 'overdue' THEN follow_up_completed_at IS NULL AND follow_up_on < COALESCE($9::date, CURRENT_DATE)
                   WHEN 'today' THEN follow_up_completed_at IS NULL AND follow_up_on = COALESCE($9::date, CURRENT_DATE)
                   WHEN 'upcoming' THEN follow_up_completed_at IS NULL AND follow_up_on > COALESCE($9::date, CURRENT_DATE)
                   ELSE true
                 END
           ORDER BY )";
    // Only these fixed expressions can become part of the SQL statement.
    switch (query.order)
    {
        case ApplicationOrder::Newest:
            sql += "COALESCE(applied_on, (created_at AT TIME ZONE 'UTC')::date) DESC, created_at DESC, id DESC";
            break;
        case ApplicationOrder::Oldest:
            sql += "COALESCE(applied_on, (created_at AT TIME ZONE 'UTC')::date), created_at, id";
            break;
        case ApplicationOrder::Company:
            sql += "lower(company_name), id";
            break;
        case ApplicationOrder::JobTitle:
            sql += "lower(role_title), id";
            break;
        case ApplicationOrder::LastUpdated:
            sql += "COALESCE(updated_at, created_at) DESC, id";
            break;
    }
    auto transaction = co_await transactionFor(userId);
    co_return co_await transaction->execSqlCoro(sql, userId, query.search, query.status, query.employmentType,
        query.appliedFrom, query.appliedTo, query.source, query.followUp, query.asOf);
}

drogon::Task<drogon::orm::Result> Repository::findApplication(
    std::string userId, std::string applicationId) const
{
    auto transaction = co_await transactionFor(userId);
    co_return co_await transaction->execSqlCoro(
        R"(SELECT a.*, to_jsonb(a.follow_up_completed_at) #>> '{}' AS follow_up_completed_at_iso,
                  to_jsonb(a.created_at) #>> '{}' AS created_at_iso,
                  COALESCE((
                      SELECT jsonb_agg(jsonb_build_object('id', h.id, 'previous_status', h.previous_status,
                          'new_status', h.new_status, 'changed_at', h.changed_at) ORDER BY h.changed_at, h.id)
                      FROM careertrack.application_status_history h WHERE h.application_id = a.id
                  ), '[]') AS status_history,
                  COALESCE((
                      SELECT jsonb_agg(to_jsonb(f) - 'application_id' ORDER BY f.changed_at, f.id)
                      FROM careertrack.application_follow_up_history f WHERE f.application_id = a.id
                  ), '[]') AS follow_up_history,
                  COALESCE((
                      SELECT jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body,
                          'created_at', n.created_at, 'updated_at', n.updated_at) ORDER BY n.created_at DESC, n.id)
                      FROM careertrack.application_notes n WHERE n.application_id = a.id
                  ), '[]') AS note_entries,
                  COALESCE((
                      SELECT jsonb_agg(to_jsonb(i) - 'application_id' ORDER BY i.starts_at, i.id)
                      FROM careertrack.interviews i WHERE i.application_id = a.id
                  ), '[]') AS interviews,
                  COALESCE((
                      SELECT jsonb_object_agg(d.kind, jsonb_build_object('filename', d.filename,
                          'size', octet_length(d.content), 'uploaded_at', d.uploaded_at))
                      FROM careertrack.application_documents d WHERE d.application_id = a.id
                  ), '{}') AS documents
           FROM careertrack.job_applications a WHERE a.user_id = $1::uuid AND a.id = $2::uuid)",
        userId, applicationId);
}

drogon::Task<drogon::orm::Result> Repository::listStatusHistory(
    std::string userId, std::string applicationId) const
{
    auto transaction = co_await transactionFor(userId);
    co_return co_await transaction->execSqlCoro(
        R"(SELECT h.id, h.previous_status, h.new_status, h.changed_at
           FROM careertrack.application_status_history h
           JOIN careertrack.job_applications a ON a.id = h.application_id
           WHERE a.user_id = $1::uuid AND a.id = $2::uuid
           ORDER BY h.changed_at DESC, h.id)",
        userId, applicationId);
}

drogon::Task<drogon::orm::Result> Repository::listInterviews(
    std::string userId, std::optional<std::string> applicationId) const
{
    auto transaction = co_await transactionFor(userId);
    co_return co_await transaction->execSqlCoro(
        R"(SELECT i.id, (to_jsonb(i) || jsonb_build_object('company_name', a.company_name)) AS interview
           FROM careertrack.interviews i
           JOIN careertrack.job_applications a ON a.id = i.application_id
           WHERE a.user_id = $1::uuid AND ($2::uuid IS NULL OR a.id = $2::uuid)
           ORDER BY i.starts_at, i.id)",
        userId, applicationId);
}

drogon::Task<drogon::orm::Result> Repository::listNotes(
    std::string userId, std::string applicationId) const
{
    auto transaction = co_await transactionFor(userId);
    co_return co_await transaction->execSqlCoro(
        R"(SELECT n.id, n.body, n.created_at
           FROM careertrack.application_notes n
           JOIN careertrack.job_applications a ON a.id = n.application_id
           WHERE a.user_id = $1::uuid AND a.id = $2::uuid
           ORDER BY n.created_at DESC, n.id)",
        userId, applicationId);
}

drogon::Task<std::string> Repository::createApplication(
    std::string userId, NewApplication application) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(INSERT INTO careertrack.job_applications
               (user_id, company_name, role_title, applied_on, company_website, job_url, status,
                location, employment_type, deadline, salary_min, salary_max, currency, source, follow_up_on, notes)
           VALUES ($1::uuid, $2, $3, $4::date, $5, $6, $7::careertrack.application_status,
                   $8, $9, $10::date, $11::numeric, $12::numeric, $13, $14, $15::date, $16)
           RETURNING id)",
        userId, application.companyName, application.roleTitle, application.appliedOn,
        application.companyWebsite, application.jobUrl, application.status, application.location,
        application.employmentType, application.deadline, application.salaryMin, application.salaryMax,
        application.currency, application.source, application.followUpOn, application.notes);
    auto id = rows[0]["id"].as<std::string>();
    co_await CommitAwaiter(std::move(transaction));
    co_return id;
}

drogon::Task<bool> Repository::updateApplication(
    std::string userId, std::string applicationId, NewApplication application) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(UPDATE careertrack.job_applications SET
               company_name = $3, role_title = $4, applied_on = $5::date, job_url = $6,
               status = $7::careertrack.application_status, location = $8, employment_type = $9,
               deadline = $10::date, salary_min = $11::numeric, salary_max = $12::numeric,
               currency = $13, source = $14, follow_up_on = $15::date, notes = $16
           WHERE user_id = $1::uuid AND id = $2::uuid RETURNING id)",
        userId, applicationId, application.companyName, application.roleTitle, application.appliedOn,
        application.jobUrl, application.status, application.location, application.employmentType,
        application.deadline, application.salaryMin, application.salaryMax, application.currency,
        application.source, application.followUpOn, application.notes);
    co_await CommitAwaiter(std::move(transaction));
    co_return !rows.empty();
}

drogon::Task<bool> Repository::deleteApplication(std::string userId, std::string applicationId) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        "DELETE FROM careertrack.job_applications WHERE user_id = $1::uuid AND id = $2::uuid RETURNING id",
        userId, applicationId);
    co_await CommitAwaiter(std::move(transaction));
    co_return !rows.empty();
}

drogon::Task<drogon::orm::Result> Repository::findDocument(
    std::string userId, std::string applicationId, std::string kind) const
{
    auto transaction = co_await transactionFor(userId);
    co_return co_await transaction->execSqlCoro(
        R"(SELECT d.filename, d.extension, translate(encode(d.content, 'base64'), chr(10), '') AS encoded
           FROM careertrack.application_documents d
           JOIN careertrack.job_applications a ON a.id = d.application_id
           WHERE a.user_id = $1::uuid AND a.id = $2::uuid AND d.kind = $3)",
        userId, applicationId, kind);
}

drogon::Task<drogon::orm::Result> Repository::saveDocument(
    std::string userId, std::string applicationId, std::string kind,
    std::string filename, std::string extension, std::vector<char> content) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(INSERT INTO careertrack.application_documents (application_id, kind, filename, extension, content)
           SELECT id, $3, $4, $5, $6::bytea FROM careertrack.job_applications
           WHERE user_id = $1::uuid AND id = $2::uuid
           ON CONFLICT (application_id, kind) DO UPDATE
               SET filename = excluded.filename, extension = excluded.extension,
                   content = excluded.content, uploaded_at = clock_timestamp()
           RETURNING filename, octet_length(content) AS size, to_jsonb(uploaded_at) #>> '{}' AS uploaded_at)",
        userId, applicationId, kind, filename, extension, content);
    co_await CommitAwaiter(std::move(transaction));
    co_return rows;
}

drogon::Task<bool> Repository::deleteDocument(
    std::string userId, std::string applicationId, std::string kind) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(DELETE FROM careertrack.application_documents d USING careertrack.job_applications a
           WHERE a.user_id = $1::uuid AND a.id = $2::uuid AND d.application_id = a.id AND d.kind = $3
           RETURNING d.application_id)",
        userId, applicationId, kind);
    co_await CommitAwaiter(std::move(transaction));
    co_return !rows.empty();
}

drogon::Task<bool> Repository::updateDetails(
    std::string userId, std::string applicationId, ApplicationDetails details) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(UPDATE careertrack.job_applications SET
               job_description = $3, recruiter_name = $4, recruiter_email = $5
           WHERE user_id = $1::uuid AND id = $2::uuid RETURNING id)",
        userId, applicationId, details.jobDescription, details.recruiterName, details.recruiterEmail);
    co_await CommitAwaiter(std::move(transaction));
    co_return !rows.empty();
}

drogon::Task<std::optional<std::string>> Repository::completeFollowUp(
    std::string userId, std::string applicationId, std::string date) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(UPDATE careertrack.job_applications
           SET follow_up_completed_at = COALESCE(follow_up_completed_at, clock_timestamp())
           WHERE user_id = $1::uuid AND id = $2::uuid AND follow_up_on = $3::date
           RETURNING to_jsonb(follow_up_completed_at) #>> '{}' AS completed_at)",
        userId, applicationId, date);
    co_await CommitAwaiter(std::move(transaction));
    if (rows.empty())
        co_return std::nullopt;
    co_return rows[0]["completed_at"].as<std::string>();
}

drogon::Task<bool> Repository::updateFollowUp(
    std::string userId, std::string applicationId, std::optional<std::string> date) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(UPDATE careertrack.job_applications SET follow_up_on = $3::date, follow_up_completed_at = NULL
           WHERE user_id = $1::uuid AND id = $2::uuid RETURNING id)",
        userId, applicationId, date);
    co_await CommitAwaiter(std::move(transaction));
    co_return !rows.empty();
}

drogon::Task<bool> Repository::updateNote(
    std::string userId, std::string applicationId, std::string noteId, std::string body) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(UPDATE careertrack.application_notes n SET body = $4, updated_at = clock_timestamp()
           FROM careertrack.job_applications a
           WHERE a.user_id = $1::uuid AND a.id = $2::uuid AND n.application_id = a.id
             AND n.id = $3::uuid RETURNING n.id)",
        userId, applicationId, noteId, body);
    co_await CommitAwaiter(std::move(transaction));
    co_return !rows.empty();
}

drogon::Task<bool> Repository::deleteNote(
    std::string userId, std::string applicationId, std::string noteId) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(DELETE FROM careertrack.application_notes n USING careertrack.job_applications a
           WHERE a.user_id = $1::uuid AND a.id = $2::uuid AND n.application_id = a.id
             AND n.id = $3::uuid RETURNING n.id)",
        userId, applicationId, noteId);
    co_await CommitAwaiter(std::move(transaction));
    co_return !rows.empty();
}

drogon::Task<bool> Repository::updateStatus(
    std::string userId, std::string applicationId, std::string status) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(UPDATE careertrack.job_applications SET status = $3::careertrack.application_status
           WHERE user_id = $1::uuid AND id = $2::uuid
           RETURNING id)",
        userId, applicationId, status);
    co_await CommitAwaiter(std::move(transaction));
    co_return !rows.empty();
}

drogon::Task<bool> Repository::updateInterviewOutcome(
    std::string userId, std::string applicationId, std::string interviewId, std::optional<std::string> outcome) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(UPDATE careertrack.interviews i SET outcome = $4
           FROM careertrack.job_applications a
           WHERE a.user_id = $1::uuid AND a.id = $2::uuid AND i.application_id = a.id
             AND i.id = $3::uuid RETURNING i.id)",
        userId, applicationId, interviewId, outcome);
    co_await CommitAwaiter(std::move(transaction));
    co_return !rows.empty();
}

drogon::Task<drogon::orm::Result> Repository::addInterview(
    std::string userId, std::string applicationId, NewInterview interview) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(INSERT INTO careertrack.interviews AS i
               (application_id, title, starts_at, ends_at, location, interview_type, interviewer_name, preparation_notes, outcome)
           SELECT id, $3, $4::timestamptz, $5::timestamptz, $6, $7, $8, $9, $10
           FROM careertrack.job_applications WHERE user_id = $1::uuid AND id = $2::uuid
           RETURNING to_jsonb(i) - 'application_id' AS interview)",
        userId, applicationId, interview.title, interview.startsAt, interview.endsAt, interview.location,
        interview.type, interview.interviewerName, interview.preparationNotes, interview.outcome);
    co_await CommitAwaiter(std::move(transaction));
    co_return rows;
}

drogon::Task<drogon::orm::Result> Repository::updateInterview(
    std::string userId, std::string applicationId, std::string interviewId, NewInterview interview) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(UPDATE careertrack.interviews i SET title = $4, starts_at = $5::timestamptz,
               ends_at = $6::timestamptz, location = $7, interview_type = $8,
               interviewer_name = $9, preparation_notes = $10, outcome = $11
           FROM careertrack.job_applications a
           WHERE a.user_id = $1::uuid AND a.id = $2::uuid AND i.application_id = a.id
             AND i.id = $3::uuid RETURNING to_jsonb(i) - 'application_id' AS interview)",
        userId, applicationId, interviewId, interview.title, interview.startsAt, interview.endsAt,
        interview.location, interview.type, interview.interviewerName, interview.preparationNotes, interview.outcome);
    co_await CommitAwaiter(std::move(transaction));
    co_return rows;
}

drogon::Task<bool> Repository::deleteInterview(
    std::string userId, std::string applicationId, std::string interviewId) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(DELETE FROM careertrack.interviews i USING careertrack.job_applications a
           WHERE a.user_id = $1::uuid AND a.id = $2::uuid AND i.application_id = a.id
             AND i.id = $3::uuid RETURNING i.id)",
        userId, applicationId, interviewId);
    co_await CommitAwaiter(std::move(transaction));
    co_return !rows.empty();
}

drogon::Task<std::optional<std::string>> Repository::addNote(
    std::string userId, std::string applicationId, std::string body) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(INSERT INTO careertrack.application_notes (application_id, body)
           SELECT id, $3 FROM careertrack.job_applications
           WHERE user_id = $1::uuid AND id = $2::uuid
           RETURNING id)",
        userId, applicationId, body);
    co_await CommitAwaiter(std::move(transaction));
    co_return returnedId(rows);
}
}  // namespace careertrack
