#include "applications.h"
#include "auth.h"
#include "repository.h"

#include <drogon/drogon.h>

#include <algorithm>
#include <array>
#include <chrono>
#include <cstdlib>
#include <regex>
#include <stdexcept>

namespace careertrack
{
namespace
{
using namespace drogon;

constexpr std::array fields{
    "company_name", "role_title", "location", "employment_type", "job_url",
    "applied_on", "deadline", "salary_min", "salary_max", "currency",
    "source", "status", "follow_up_on", "notes"
};

HttpResponsePtr response(HttpStatusCode status, const Json::Value& body = {})
{
    auto result = status == k204NoContent ? HttpResponse::newHttpResponse()
                                           : HttpResponse::newHttpJsonResponse(body);
    result->setStatusCode(status);
    result->addHeader("Cache-Control", "no-store");
    return result;
}

HttpResponsePtr failure(HttpStatusCode status, const char* message)
{
    Json::Value body;
    body["error"] = message;
    return response(status, body);
}

std::optional<std::string> readText(const Json::Value& body, const char* field, std::size_t limit)
{
    const auto& value = body[field];
    if (value.isNull())
        return std::nullopt;
    if (!value.isString())
        throw std::invalid_argument("Application fields must be text.");
    auto text = value.asString();
    if (text.size() > limit || text.find('\0') != std::string::npos)
        throw std::invalid_argument("An application field is too long or contains invalid text.");
    const auto start = text.find_first_not_of(" \t\r\n\f\v");
    if (start == std::string::npos)
        return std::nullopt;
    return text.substr(start, text.find_last_not_of(" \t\r\n\f\v") - start + 1);
}

std::optional<std::string> readDate(const Json::Value& body, const char* field)
{
    using namespace std::chrono;
    static const std::regex pattern("[0-9]{4}-[0-9]{2}-[0-9]{2}");
    const auto value = readText(body, field, 10);
    if (!value)
        return std::nullopt;
    if (std::regex_match(*value, pattern))
    {
        const auto yyyy = std::stoi(value->substr(0, 4));
        const auto mm = std::stoi(value->substr(5, 2));
        const auto dd = std::stoi(value->substr(8, 2));
        if (yyyy > 0 && (year(yyyy) / month(mm) / day(dd)).ok())
            return value;
    }
    throw std::invalid_argument("Enter a valid application, deadline, or follow-up date.");
}

std::optional<std::string> readSalary(const Json::Value& body, const char* field)
{
    static const std::regex pattern(R"([0-9]{1,10}(\.[0-9]{1,2})?)");
    const auto amount = readText(body, field, 13);
    if (amount && !std::regex_match(*amount, pattern))
        throw std::invalid_argument("Enter a nonnegative salary with at most two decimal places.");
    return amount;
}

NewApplication readApplication(const Json::Value& body)
{
    constexpr std::array statuses{"saved", "applied", "screening", "interview", "offer", "rejected", "withdrawn"};
    constexpr std::array employmentTypes{"full-time", "part-time", "contract", "temporary", "internship", "other"};
    static const std::regex currencyPattern("[A-Z]{3}");
    static const std::regex urlPattern(R"(https?://([A-Za-z0-9.-]+|\[[0-9A-Fa-f:]+\])(:[0-9]{1,5})?([/?#][^[:space:]\\]*)?)",
        std::regex::icase);
    NewApplication application;
    application.companyName = readText(body, "company_name", 200).value_or("");
    application.roleTitle = readText(body, "role_title", 200).value_or("");
    if (application.companyName.empty() || application.roleTitle.empty())
        throw std::invalid_argument("Company name and job title are required.");
    application.status = readText(body, "status", 12).value_or("");
    if (std::ranges::find(statuses, application.status) == statuses.end())
        throw std::invalid_argument("Choose an application status.");
    application.location = readText(body, "location", 200);
    application.employmentType = readText(body, "employment_type", 20);
    if (application.employmentType &&
        std::ranges::find(employmentTypes, *application.employmentType) == employmentTypes.end())
        throw std::invalid_argument("Choose a valid employment type.");
    application.jobUrl = readText(body, "job_url", 2048);
    if (application.jobUrl && !std::regex_match(*application.jobUrl, urlPattern))
        throw std::invalid_argument("Enter an HTTP or HTTPS job listing URL.");
    application.appliedOn = readDate(body, "applied_on");
    application.deadline = readDate(body, "deadline");
    application.followUpOn = readDate(body, "follow_up_on");
    application.salaryMin = readSalary(body, "salary_min");
    application.salaryMax = readSalary(body, "salary_max");
    application.currency = readText(body, "currency", 3);
    const bool hasSalary = application.salaryMin || application.salaryMax;
    if (hasSalary != application.currency.has_value() ||
        (application.currency && !std::regex_match(*application.currency, currencyPattern)))
        throw std::invalid_argument("Enter a three-letter currency code with the salary range.");
    if (application.salaryMin && application.salaryMax &&
        std::stod(*application.salaryMin) > std::stod(*application.salaryMax))
        throw std::invalid_argument("Minimum salary must be less than or equal to maximum salary.");
    application.source = readText(body, "source", 200);
    application.notes = readText(body, "notes", 10000);
    return application;
}

Json::Value serialize(const orm::Row& row)
{
    Json::Value body;
    body["id"] = row["id"].as<std::string>();
    body["created_at"] = row["created_at"].as<std::string>();
    for (const auto field : fields)
        body[field] = row[field].isNull() ? Json::Value() : Json::Value(row[field].as<std::string>());
    return body;
}

Task<HttpResponsePtr> handle(const orm::DbClientPtr& database, const std::string& origin,
                             const HttpRequestPtr& request, std::string id)
{
    if (!database)
        co_return failure(k503ServiceUnavailable, "Applications are temporarily unavailable.");
    try
    {
        const auto user = co_await authenticatedUser(database, request);
        if (!user)
            co_return failure(k401Unauthorized, "Sign in to access your applications.");
        const auto method = request->method();
        if (method != Get && !validWriteOrigin(request, origin))
            co_return failure(k403Forbidden, "Application request was rejected.");
        static const std::regex uuid("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");
        const auto notFound = [] { return failure(k404NotFound, "Application not found."); };
        if (!id.empty() && !std::regex_match(id, uuid))
            co_return notFound();

        Repository repository(database);
        if (method == Get)
        {
            if (id.empty())
            {
                const auto rows = co_await repository.listApplications(user->id);
                Json::Value body(Json::arrayValue);
                for (const auto& row : rows)
                    body.append(serialize(row));
                co_return response(k200OK, body);
            }
            const auto rows = co_await repository.findApplication(user->id, id);
            co_return rows.empty() ? notFound() : response(k200OK, serialize(rows[0]));
        }
        if (method == Delete)
        {
            const bool deleted = co_await repository.deleteApplication(user->id, id);
            co_return deleted ? response(k204NoContent) : notFound();
        }

        const auto body = request->getJsonObject();
        if (!body || !body->isObject())
            co_return failure(k400BadRequest, "Send application data as JSON.");
        auto application = readApplication(*body);
        if (method == Post)
        {
            Json::Value created;
            created["id"] = co_await repository.createApplication(user->id, std::move(application));
            co_return response(k201Created, created);
        }
        const bool updated = co_await repository.updateApplication(user->id, id, std::move(application));
        co_return updated ? response(k204NoContent) : notFound();
    }
    catch (const std::invalid_argument& error)
    {
        co_return failure(k400BadRequest, error.what());
    }
    catch (...)
    {
        co_return failure(k503ServiceUnavailable, "Applications are temporarily unavailable.");
    }
}
}  // namespace

void registerApplications(orm::DbClientPtr database)
{
    const auto* configuredOrigin = std::getenv("CAREERTRACK_ORIGIN");
    const std::string origin = configuredOrigin ? configuredOrigin : "";
    app().registerHandler("/api/applications",
        [database, origin](HttpRequestPtr request) -> Task<HttpResponsePtr> {
            co_return co_await handle(database, origin, request, {});
        }, {Get, Post});
    app().registerHandler("/api/applications/{1}",
        [database, origin](HttpRequestPtr request, std::string id) -> Task<HttpResponsePtr> {
            co_return co_await handle(database, origin, request, std::move(id));
        }, {Get, Put, Delete});
}
}  // namespace careertrack
