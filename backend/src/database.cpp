#include "database.h"

#include <drogon/drogon.h>
#include <libpq-fe.h>
#include <unistd.h>

#include <cstdlib>
#include <exception>
#include <memory>
#include <stdexcept>
#include <string>
#include <string_view>

namespace careertrack
{
namespace
{
std::string_view setting(const char* name, std::string_view fallback = {})
{
    const auto* value = std::getenv(name);
    return value && *value ? std::string_view(value) : fallback;
}

void appendOption(std::string& connection, std::string_view key, std::string_view value)
{
    connection.append(key).append("='");
    for (char ch : value)
    {
        if (ch == '\'' || ch == '\\')
        {
            connection.push_back('\\');
        }
        connection.push_back(ch);
    }
    connection.append("' ");
}

using ConnectionOptions = std::unique_ptr<PQconninfoOption, decltype(&PQconninfoFree)>;

std::string_view optionValue(const ConnectionOptions& options, std::string_view key)
{
    for (const auto* field = options.get(); field->keyword; ++field)
        if (key == field->keyword && field->val)
            return field->val;
    return {};
}

std::string verifiedConnectionInfo(std::string_view url)
{
    if (!url.starts_with("postgresql://") && !url.starts_with("postgres://"))
    {
        throw std::runtime_error("DATABASE_URL must be a PostgreSQL URL.");
    }

    const auto sslMode = setting("DATABASE_SSLMODE", "verify-full");
    if (sslMode != "verify-full" &&
        !(sslMode == "disable" && setting("CAREERTRACK_ENV") == "development"))
    {
        throw std::runtime_error("DATABASE_SSLMODE must be verify-full outside local development.");
    }

    ConnectionOptions options(PQconninfoParse(url.data(), nullptr), PQconninfoFree);
    if (!options)
    {
        throw std::runtime_error("DATABASE_URL is not a valid PostgreSQL URL.");
    }

    auto option = [&](std::string_view key) { return optionValue(options, key); };

    const auto host = option("host");
    if (host.empty() || host.find_first_of(",/@") != std::string_view::npos ||
        option("dbname").empty() || option("dbname").find('=') != std::string_view::npos ||
        option("dbname").starts_with("postgresql://") || option("dbname").starts_with("postgres://") ||
        option("user").empty() || option("password").empty())
    {
        throw std::runtime_error("DATABASE_URL must include a TCP host, database, user, and password.");
    }

    std::string connection;
    for (const auto key : {"host", "port", "dbname", "user", "password", "channel_binding"})
    {
        const auto value = option(key);
        if (!value.empty())
        {
            appendOption(connection, key, value);
        }
    }

    appendOption(connection, "sslmode", sslMode);
    appendOption(connection, "sslrootcert", setting("DATABASE_SSL_ROOT_CERT", "/etc/ssl/certs/ca-certificates.crt"));
    appendOption(connection, "ssl_min_protocol_version", "TLSv1.2");
    appendOption(connection, "gssencmode", "disable");
    appendOption(connection, "application_name", "careertrack");
    appendOption(connection, "connect_timeout", "5");
    return connection;
}
}  // namespace

void runStartupMigrations()
{
    const auto ownerConnection = verifiedConnectionInfo(setting("DATABASE_MIGRATION_URL"));
    const auto runtimeConnection = verifiedConnectionInfo(setting("DATABASE_URL"));
    ConnectionOptions owner(PQconninfoParse(ownerConnection.c_str(), nullptr), PQconninfoFree);
    ConnectionOptions runtime(PQconninfoParse(runtimeConnection.c_str(), nullptr), PQconninfoFree);
    if (!owner || !runtime)
        throw std::runtime_error("Could not configure migration connections.");
    for (const auto key : {"host", "dbname"})
        if (optionValue(owner, key) != optionValue(runtime, key))
            throw std::runtime_error("Migration and runtime URLs must target the same database.");
    const auto port = [](const ConnectionOptions& options) {
        const auto value = optionValue(options, "port");
        return value.empty() ? std::string_view("5432") : value;
    };
    if (port(owner) != port(runtime) || optionValue(owner, "user") == optionValue(runtime, "user"))
        throw std::runtime_error("Migration and runtime URLs must use the same database with separate roles.");

    const auto set = [](const char* name, std::string_view value) {
        if (setenv(name, std::string(value).c_str(), 1) != 0)
            throw std::runtime_error("Could not configure the migration environment.");
    };
    unsetenv("PGHOSTADDR");
    set("CAREERTRACK_RUNTIME_ROLE", optionValue(runtime, "user"));
    set("PGHOST", optionValue(owner, "host"));
    set("PGPORT", port(owner));
    set("PGDATABASE", optionValue(owner, "dbname"));
    set("PGUSER", optionValue(owner, "user"));
    set("PGPASSWORD", optionValue(owner, "password"));
    set("PGSSLMODE", optionValue(owner, "sslmode"));
    set("PGSSLROOTCERT", optionValue(owner, "sslrootcert"));
    set("PGSSLMINPROTOCOLVERSION", "TLSv1.2");
    set("PGGSSENCMODE", "disable");
    set("PGCONNECT_TIMEOUT", "5");
    set("PGOPTIONS", "-c lock_timeout=15000 -c statement_timeout=30000");
    const auto channelBinding = optionValue(owner, "channel_binding");
    set("PGCHANNELBINDING", channelBinding.empty() ? "prefer" : channelBinding);
    unsetenv("DATABASE_MIGRATION_URL");
    unsetenv("DATABASE_URL");
    execl("/app/db/startup-migrate.sh", "startup-migrate.sh", static_cast<char*>(nullptr));
    throw std::runtime_error("Could not start the PostgreSQL migration script.");
}

drogon::orm::DbClientPtr connectDatabase()
{
    const auto url = setting("DATABASE_URL");
    if (url.empty())
    {
        return {};
    }

    auto client = drogon::orm::DbClient::newPgClient(verifiedConnectionInfo(url), 2);
    client->setTimeout(4.0);
    return client;
}

void registerDatabaseReadiness(drogon::orm::DbClientPtr client)
{
    drogon::app().registerHandler(
        "/api/ready",
        [client = std::move(client)](const drogon::HttpRequestPtr&,
                                     std::function<void(const drogon::HttpResponsePtr&)>&& respond) {
            const auto send = [respond = std::move(respond)](bool ready) {
                Json::Value body;
                body["status"] = ready ? "ready" : "unavailable";
                auto response = drogon::HttpResponse::newHttpJsonResponse(body);
                response->setStatusCode(ready ? drogon::k200OK : drogon::k503ServiceUnavailable);
                response->addHeader("Cache-Control", "no-store");
                respond(response);
            };

            if (!client)
            {
                send(false);
                return;
            }

            client->execSqlAsync(
                R"(SELECT NOT (rolsuper OR rolbypassrls) AND EXISTS (
                       SELECT 1 FROM careertrack.schema_migrations WHERE version = '014_account_settings'
                   ) AS ready
                   FROM pg_catalog.pg_roles WHERE rolname = current_user)",
                [send](const drogon::orm::Result& rows) {
                    send(!rows.empty() && rows[0]["ready"].as<bool>());
                },
                [send](const std::exception_ptr&) { send(false); });
        },
        {drogon::Get});
}
}  // namespace careertrack
