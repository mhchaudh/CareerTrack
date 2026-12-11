#include "repository.h"

#include <coroutine>
#include <stdexcept>
#include <utility>

namespace careertrack
{
namespace
{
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

drogon::Task<drogon::orm::Result> Repository::listApplications(std::string userId) const
{
    auto transaction = co_await transactionFor(userId);
    co_return co_await transaction->execSqlCoro(
        R"(SELECT id, company_name, company_website, role_title, job_url, status, applied_on, created_at
           FROM careertrack.job_applications WHERE user_id = $1::uuid
           ORDER BY applied_on DESC, id)",
        userId);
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
    std::string userId, std::string applicationId) const
{
    auto transaction = co_await transactionFor(userId);
    co_return co_await transaction->execSqlCoro(
        R"(SELECT i.id, i.title, i.starts_at, i.ends_at, i.location
           FROM careertrack.interviews i
           JOIN careertrack.job_applications a ON a.id = i.application_id
           WHERE a.user_id = $1::uuid AND a.id = $2::uuid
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
               (user_id, company_name, role_title, applied_on, company_website, job_url)
           VALUES ($1::uuid, $2, $3, $4::date, $5, $6)
           RETURNING id)",
        userId, application.companyName, application.roleTitle, application.appliedOn,
        application.companyWebsite, application.jobUrl);
    auto id = rows[0]["id"].as<std::string>();
    co_await CommitAwaiter(std::move(transaction));
    co_return id;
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

drogon::Task<std::optional<std::string>> Repository::addInterview(
    std::string userId, std::string applicationId, NewInterview interview) const
{
    auto transaction = co_await transactionFor(userId);
    const auto rows = co_await transaction->execSqlCoro(
        R"(INSERT INTO careertrack.interviews (application_id, title, starts_at, ends_at, location)
           SELECT id, $3, $4::timestamptz, $5::timestamptz, $6
           FROM careertrack.job_applications WHERE user_id = $1::uuid AND id = $2::uuid
           RETURNING id)",
        userId, applicationId, interview.title, interview.startsAt, interview.endsAt, interview.location);
    co_await CommitAwaiter(std::move(transaction));
    co_return returnedId(rows);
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
