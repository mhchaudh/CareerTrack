#include "database.h"
#include "repository.h"

#include <drogon/orm/Exception.h>
#include <drogon/utils/coroutine.h>

#include <cstdlib>
#include <iostream>
#include <stdexcept>
#include <string>
#include <string_view>

namespace
{
void require(bool condition, std::string_view message)
{
    if (!condition)
    {
        throw std::runtime_error(std::string(message));
    }
}

template <typename Operation>
void requireDatabaseRejection(Operation operation, std::string_view message)
{
    try
    {
        operation();
    }
    catch (const drogon::orm::DrogonDbException&)
    {
        return;
    }
    throw std::runtime_error(std::string(message));
}

void verifyDatabase()
{
    using drogon::sync_wait;
    const std::string rowan = "10000000-0000-4000-8000-000000000001";
    const std::string morgan = "10000000-0000-4000-8000-000000000002";
    const std::string seededApplication = "20000000-0000-4000-8000-000000000001";

    const auto client = careertrack::connectDatabase();
    require(client != nullptr, "Set DATABASE_URL to a migrated and seeded development database.");
    const auto connection = client->execSqlSync(
        "SELECT ssl FROM pg_catalog.pg_stat_ssl WHERE pid = pg_backend_pid()");
    require(connection.size() == 1, "The client could not inspect its PostgreSQL connection.");
    const auto* sslMode = std::getenv("DATABASE_SSLMODE");
    if (!sslMode || std::string_view(sslMode) != "disable")
    {
        require(connection[0]["ssl"].as<bool>(), "The Drogon connection must use TLS.");
    }

    careertrack::Repository repository(client);
    require(sync_wait(repository.findUser(rowan)).size() == 1, "The seed user must be readable.");
    require(sync_wait(repository.listSessions(rowan)).empty(), "The seed must have no sessions.");
    require(sync_wait(repository.listApplications(rowan)).size() >= 2, "The development applications are missing.");
    require(sync_wait(repository.listInterviews(rowan, seededApplication)).size() == 1, "The seed interview is missing.");
    require(sync_wait(repository.listNotes(rowan, seededApplication)).size() == 1, "The seed note is missing.");
    require(sync_wait(repository.listStatusHistory(rowan, seededApplication)).size() == 1, "The initial history is missing.");

    require(sync_wait(repository.listStatusHistory(morgan, seededApplication)).empty(), "A second user read status history.");
    require(sync_wait(repository.listInterviews(morgan, seededApplication)).empty(), "A second user read interviews.");
    require(sync_wait(repository.listNotes(morgan, seededApplication)).empty(), "A second user read notes.");
    require(!sync_wait(repository.updateStatus(morgan, seededApplication, "offer")), "A second user changed status.");
    require(!sync_wait(repository.addNote(morgan, seededApplication, "Foreign note")), "A second user added a note.");
    require(sync_wait(repository.addInterview(morgan, seededApplication, {
        "Foreign interview", "2027-01-15T14:00:00Z", {}, {}
    })).empty(), "A second user added an interview.");

    const auto application = sync_wait(repository.createApplication(rowan, {
        "Aster's Workshop", "Design Engineer", "2026-12-10", {}, {}
    }));
    require(sync_wait(repository.listStatusHistory(rowan, application)).size() == 1,
        "Application creation must record its first status.");
    require(sync_wait(repository.updateStatus(rowan, application, "screening")), "The owner could not change status.");
    require(sync_wait(repository.updateStatus(rowan, application, "screening")), "An identical status update did not find the application.");
    const auto history = sync_wait(repository.listStatusHistory(rowan, application));
    require(history.size() == 2 &&
            history[0]["previous_status"].as<std::string>() == "applied" &&
            history[0]["new_status"].as<std::string>() == "screening",
        "A change must record exactly one transition.");

    {
        auto transaction = client->newTransaction();
        transaction->execSqlSync("SELECT set_config('careertrack.user_id', $1, true)", rowan);
        transaction->execSqlSync(
            "UPDATE careertrack.job_applications SET status = 'offer' WHERE id = $1::uuid",
            application);
        const auto pendingHistory = transaction->execSqlSync(
            R"(SELECT new_status FROM careertrack.application_status_history
               WHERE application_id = $1::uuid ORDER BY changed_at DESC, id)",
            application);
        require(pendingHistory.size() == 3 && pendingHistory[0]["new_status"].as<std::string>() == "offer",
            "The status change and history must be visible inside the same transaction.");
        transaction->rollback();
    }
    const auto rolledBack = sync_wait(repository.findApplication(rowan, application));
    require(rolledBack[0]["status"].as<std::string>() == "screening" &&
            sync_wait(repository.listStatusHistory(rowan, application)).size() == 2,
        "Rolling back a status change must also roll back its history.");
    require(sync_wait(repository.findApplication(morgan, application)).empty() &&
            sync_wait(repository.listStatusHistory(morgan, application)).empty(),
        "A different owner could read the application timeline.");

    require(sync_wait(repository.addNote(rowan, application, "Aster's first conversation.")).has_value(),
        "The owner could not add a note containing an apostrophe.");
    require(sync_wait(repository.listNotes(rowan, application))[0]["body"].as<std::string>() ==
            "Aster's first conversation.", "Bound text did not round-trip.");
    require(!sync_wait(repository.addInterview(rowan, application, {
        "Portfolio review", "2027-01-15T14:00:00Z", "2027-01-15T14:45:00Z", "Video call"
    })).empty(), "The owner could not add an interview.");

    requireDatabaseRejection([&] { sync_wait(repository.addNote(rowan, application, " \t\n")); },
        "A whitespace-only note passed database validation.");
    requireDatabaseRejection([&] {
        sync_wait(repository.addInterview(rowan, application, {
            "Invalid interview", "2027-01-15T14:00:00Z", "2027-01-15T13:00:00Z", {}
        }));
    }, "An interview ended before it started.");
    requireDatabaseRejection([&] { sync_wait(repository.updateStatus(rowan, application, "unknown")); },
        "An invalid application status was accepted.");
    require(sync_wait(repository.listNotes(rowan, application)).size() == 1 &&
            sync_wait(repository.listInterviews(rowan, application)).size() == 1 &&
            sync_wait(repository.listStatusHistory(rowan, application)).size() == 2,
        "A rejected write changed database state.");

    const auto unscoped = client->execSqlSync("SELECT count(*) FROM careertrack.job_applications");
    require(unscoped[0][0].as<int>() == 0, "The pooled connection leaked its user context.");

    {
        auto owner = client->newTransaction();
        owner->execSqlSync("SELECT set_config('careertrack.user_id', $1, true)", rowan);
        requireDatabaseRejection([&] {
            owner->execSqlSync(
                R"(INSERT INTO careertrack.application_status_history (application_id, new_status)
                   VALUES ($1::uuid, 'offer'))",
                application);
        }, "The runtime role wrote history directly.");
    }

    auto restricted = client->newTransaction();
    restricted->execSqlSync("SELECT set_config('careertrack.user_id', $1, true)", morgan);
    const auto hidden = restricted->execSqlSync(
        "SELECT id FROM careertrack.job_applications WHERE id = $1::uuid", seededApplication);
    require(hidden.empty(), "PostgreSQL exposed an application to a different owner.");
    requireDatabaseRejection([&] {
        restricted->execSqlSync(
            "INSERT INTO careertrack.application_notes (application_id, body) VALUES ($1::uuid, $2)",
            seededApplication, "Foreign write");
    }, "PostgreSQL allowed a note on another user's application.");

    std::cout << "PostgreSQL connection, ownership, repository writes, history, and validation passed.\n";
}
}  // namespace

int main()
{
    const auto* environment = std::getenv("CAREERTRACK_ENV");
    if (!environment || std::string_view(environment) != "development")
    {
        std::cerr << "Run integration tests against a development database with CAREERTRACK_ENV=development.\n";
        return EXIT_FAILURE;
    }

    try
    {
        verifyDatabase();
    }
    catch (const std::exception& error)
    {
        std::cerr << error.what() << '\n';
        return EXIT_FAILURE;
    }
}
