#include "applications.h"
#include "auth.h"
#include "repository.h"

#include <drogon/drogon.h>
#include <drogon/utils/Utilities.h>

#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cctype>
#include <cstdlib>
#include <regex>
#include <span>
#include <stdexcept>

namespace careertrack
{
namespace
{
using namespace drogon;

constexpr std::array statuses{"saved", "applied", "screening", "interview", "offer", "rejected", "withdrawn"};
constexpr std::array employmentTypes{"full-time", "part-time", "contract", "temporary", "internship", "other"};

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

ApplicationQuery readApplicationQuery(const HttpRequestPtr& request)
{
    Json::Value parameters;
    for (const auto key : {"q", "status", "employment_type", "applied_from", "applied_to",
                            "source", "follow_up", "as_of", "sort"})
        parameters[key] = request->getParameter(key);

    ApplicationQuery query;
    query.search = readText(parameters, "q", 200);
    query.status = readText(parameters, "status", 12);
    if (query.status && std::ranges::find(statuses, *query.status) == statuses.end())
        throw std::invalid_argument("Choose a valid application status.");
    query.employmentType = readText(parameters, "employment_type", 20);
    if (query.employmentType && std::ranges::find(employmentTypes, *query.employmentType) == employmentTypes.end())
        throw std::invalid_argument("Choose a valid employment type.");
    query.appliedFrom = readDate(parameters, "applied_from");
    query.appliedTo = readDate(parameters, "applied_to");
    if (query.appliedFrom && query.appliedTo && *query.appliedFrom > *query.appliedTo)
        throw std::invalid_argument("The application date range is reversed.");
    query.source = readText(parameters, "source", 200);
    query.followUp = readText(parameters, "follow_up", 12);
    constexpr std::array followUpStatuses{"none", "overdue", "today", "upcoming", "completed"};
    if (query.followUp && std::ranges::find(followUpStatuses, *query.followUp) == followUpStatuses.end())
        throw std::invalid_argument("Choose a valid follow-up status.");
    query.asOf = readDate(parameters, "as_of");
    const auto sort = readText(parameters, "sort", 16).value_or("newest");
    if (sort == "oldest") query.order = ApplicationOrder::Oldest;
    else if (sort == "company") query.order = ApplicationOrder::Company;
    else if (sort == "job-title") query.order = ApplicationOrder::JobTitle;
    else if (sort == "last-updated") query.order = ApplicationOrder::LastUpdated;
    else if (sort != "newest") throw std::invalid_argument("Choose a supported application sort.");
    return query;
}

std::string readStatus(const Json::Value& body)
{
    const auto status = readText(body, "status", 12).value_or("");
    if (std::ranges::find(statuses, status) == statuses.end())
        throw std::invalid_argument("Choose an application status.");
    return status;
}

ApplicationDetails readDetails(const Json::Value& body)
{
    ApplicationDetails details{
        readText(body, "job_description", 30000), readText(body, "recruiter_name", 200),
        readText(body, "recruiter_email", 254)
    };
    static const std::regex email(R"([^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+)");
    if (details.recruiterEmail && !std::regex_match(*details.recruiterEmail, email))
        throw std::invalid_argument("Enter a valid recruiter email.");
    return details;
}

std::optional<std::string> readTimestamp(const Json::Value& body, const char* name)
{
    const auto value = readText(body, name, 27);
    if (!value)
        return std::nullopt;
    static const std::regex format(R"([0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\.[0-9]{1,6})?Z)");
    if (!std::regex_match(*value, format))
        throw std::invalid_argument("Enter a valid interview date and time.");
    Json::Value day;
    day["date"] = value->substr(0, 10);
    readDate(day, "date");
    // Normalize precision so UTC timestamps sort chronologically before binding.
    std::string normalized = value->substr(0, 19);
    normalized += '.';
    if (value->size() > 20)
        normalized += value->substr(20, value->size() - 21);
    normalized.resize(26, '0');
    return normalized + 'Z';
}

std::optional<std::string> readOutcome(const Json::Value& body)
{
    constexpr std::array outcomes{"completed", "advanced", "rejected", "cancelled", "no-show"};
    const auto outcome = readText(body, "outcome", 12);
    if (outcome && std::ranges::find(outcomes, *outcome) == outcomes.end())
        throw std::invalid_argument("Choose a valid interview outcome.");
    return outcome;
}

NewInterview readInterview(const Json::Value& body)
{
    NewInterview interview{
        readText(body, "title", 160).value_or(""), readTimestamp(body, "starts_at").value_or(""),
        readTimestamp(body, "ends_at"), readText(body, "location", 300),
        readText(body, "interview_type", 20), readText(body, "interviewer_name", 200),
        readText(body, "preparation_notes", 10000), readOutcome(body)
    };
    constexpr std::array types{"technical", "hr", "behavioral", "hiring-manager", "panel", "other"};
    if (interview.type && std::ranges::find(types, *interview.type) == types.end())
        throw std::invalid_argument("Choose a valid interview type.");
    if (interview.title.empty() || interview.startsAt.empty())
        throw std::invalid_argument("Enter an interview title and start time.");
    if (interview.endsAt && *interview.endsAt <= interview.startsAt)
        throw std::invalid_argument("The interview must end after it starts.");
    return interview;
}

NewApplication readApplication(const Json::Value& body)
{
    static const std::regex currencyPattern("[A-Z]{3}");
    static const std::regex urlPattern(R"(https?://([A-Za-z0-9.-]+|\[[0-9A-Fa-f:]+\])(:[0-9]{1,5})?([/?#][^[:space:]\\]*)?)",
        std::regex::icase);
    NewApplication application;
    application.companyName = readText(body, "company_name", 200).value_or("");
    application.roleTitle = readText(body, "role_title", 200).value_or("");
    if (application.companyName.empty() || application.roleTitle.empty())
        throw std::invalid_argument("Company name and job title are required.");
    application.status = readStatus(body);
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

Json::Value serialize(const orm::Row& row, std::span<const char* const> names)
{
    Json::Value body;
    body["id"] = row["id"].as<std::string>();
    for (const auto field : names)
        body[field] = row[field].isNull() ? Json::Value() : Json::Value(row[field].as<std::string>());
    return body;
}

Json::Value serializeDetails(const orm::Row& row)
{
    Json::Value body = serialize(row, fields);
    for (const auto field : {"job_description", "recruiter_name", "recruiter_email", "cv_version",
                              "cover_letter_reference"})
        body[field] = row[field].isNull() ? Json::Value() : Json::Value(row[field].as<std::string>());
    Json::Reader reader;
    for (const auto field : {"status_history", "follow_up_history", "note_entries", "interviews", "documents"})
    {
        if (!reader.parse(row[field].as<std::string>(), body[field]))
            throw std::runtime_error("Invalid application activity result.");
    }
    return body;
}

HttpResponsePtr notFound()
{
    return failure(k404NotFound, "Application or activity not found.");
}

HttpResponsePtr changed(bool found)
{
    return found ? response(k204NoContent) : notFound();
}

HttpResponsePtr created(const std::optional<std::string>& id)
{
    if (!id)
        return notFound();
    Json::Value body;
    body["id"] = *id;
    return response(k201Created, body);
}

std::string encodeFilename(std::string_view filename)
{
    constexpr std::string_view hex = "0123456789ABCDEF";
    std::string encoded;
    for (unsigned char character : filename)
    {
        if ((character >= 'A' && character <= 'Z') || (character >= 'a' && character <= 'z') ||
            (character >= '0' && character <= '9') || character == '.' || character == '-' || character == '_')
        {
            encoded += static_cast<char>(character);
        }
        else
        {
            encoded += '%';
            encoded += hex[character >> 4];
            encoded += hex[character & 15];
        }
    }
    return encoded;
}

Task<HttpResponsePtr> handleDocument(const Repository& repository, const std::string& userId,
                                     const HttpRequestPtr& request, const std::string& id, const std::string& kind)
{
    if (kind != "resume" && kind != "cover-letter")
        co_return notFound();

    if (request->method() == Get)
    {
        const auto rows = co_await repository.findDocument(userId, id, kind);
        if (rows.empty())
            co_return notFound();
        auto result = HttpResponse::newHttpResponse();
        result->setContentTypeCode(CT_APPLICATION_OCTET_STREAM);
        result->addHeader("Cache-Control", "no-store");
        result->addHeader("X-Content-Type-Options", "nosniff");
        result->addHeader("Content-Disposition", "attachment; filename=\"" + kind + "." +
            rows[0]["extension"].as<std::string>() + "\"; filename*=UTF-8''" +
            encodeFilename(rows[0]["filename"].as<std::string>()));
        result->setBody(utils::base64Decode(rows[0]["encoded"].as<std::string>()));
        co_return result;
    }
    if (request->method() == Delete)
        co_return changed(co_await repository.deleteDocument(userId, id, kind));

    const auto contents = request->body();
    if (contents.empty() || contents.size() > 2 * 1024 * 1024)
        co_return failure(k400BadRequest, "Choose a document up to 2 MB.");
    const auto filename = utils::urlDecode(request->getHeader("x-careertrack-filename"));
    if (filename.empty() || filename.size() > 255 ||
        std::ranges::any_of(filename, [](unsigned char ch) { return ch < 32 || ch == 127 || ch == '/' || ch == '\\'; }))
        co_return failure(k400BadRequest, "Choose a document with a valid filename.");

    const auto dot = filename.find_last_of('.');
    auto extension = dot == std::string::npos ? std::string{} : filename.substr(dot + 1);
    std::ranges::transform(extension, extension.begin(), [](unsigned char ch) { return std::tolower(ch); });
    const bool pdf = extension == "pdf" && contents.starts_with("%PDF-");
    const bool doc = extension == "doc" && contents.starts_with("\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1");
    const bool docx = extension == "docx" && contents.starts_with("PK\x03\x04") &&
        contents.find("word/document.xml") != std::string_view::npos &&
        contents.find("[Content_Types].xml") != std::string_view::npos;
    if (!pdf && !doc && !docx)
        co_return failure(k400BadRequest, "Choose a PDF, DOC, or DOCX document.");

    const auto rows = co_await repository.saveDocument(
        userId, id, kind, filename, extension, std::vector<char>(contents.begin(), contents.end()));
    if (rows.empty())
        co_return notFound();
    Json::Value body;
    body["filename"] = rows[0]["filename"].as<std::string>();
    body["size"] = rows[0]["size"].as<int>();
    body["uploaded_at"] = rows[0]["uploaded_at"].as<std::string>();
    co_return response(k200OK, body);
}

Json::Value interviewRecord(const orm::Row& row)
{
    Json::Value body;
    Json::Reader reader;
    if (!reader.parse(row["interview"].as<std::string>(), body))
        throw std::runtime_error("Invalid interview result.");
    return body;
}

Task<HttpResponsePtr> handleActivity(const Repository& repository, const std::string& userId,
                                     const HttpRequestPtr& request, const std::string& id,
                                     std::string_view resource, const std::string& itemId)
{
    if (resource == "export")
    {
        const auto rows = co_await repository.exportApplications(userId);
        auto download = HttpResponse::newHttpResponse();
        download->setContentTypeCode(CT_APPLICATION_JSON);
        download->addHeader("Cache-Control", "no-store");
        download->addHeader("Content-Disposition", "attachment; filename=careertrack-applications.json");
        download->setBody(rows[0]["export"].as<std::string>());
        co_return download;
    }
    if (resource == "analytics")
    {
        Json::Value parameters;
        parameters["as_of"] = request->getParameter("as_of");
        parameters["time_zone"] = request->getParameter("time_zone");
        const auto rows = co_await repository.analytics(userId, readDate(parameters, "as_of"),
            readText(parameters, "time_zone", 100).value_or("UTC"));
        Json::Value body;
        Json::Reader reader;
        if (rows.empty() || !reader.parse(rows[0]["analytics"].as<std::string>(), body))
            throw std::runtime_error("Invalid analytics result.");
        const auto& totals = body["totals"];
        const double submitted = totals["submitted"].asDouble();
        for (const auto key : {"responses", "interviews", "offers", "rejections"})
            body["rates"][key] = submitted == 0 ? Json::Value() :
                Json::Value(std::round(totals[key].asDouble() * 1000.0 / submitted) / 10.0);
        co_return response(k200OK, body);
    }
    if (resource == "dashboard")
    {
        Json::Value parameters;
        parameters["as_of"] = request->getParameter("as_of");
        const auto rows = co_await repository.dashboard(userId, readDate(parameters, "as_of"));
        Json::Value body;
        Json::Reader reader;
        if (rows.empty() || !reader.parse(rows[0]["dashboard"].as<std::string>(), body))
            throw std::runtime_error("Invalid dashboard result.");
        co_return response(k200OK, body);
    }
    if (resource == "schedule")
    {
        const auto rows = co_await repository.listInterviews(userId);
        Json::Value body(Json::arrayValue);
        for (const auto& row : rows)
            body.append(interviewRecord(row));
        co_return response(k200OK, body);
    }
    if (request->method() == Delete)
    {
        if (resource == "interview-item")
            co_return changed(co_await repository.deleteInterview(userId, id, itemId));
        co_return changed(co_await repository.deleteNote(userId, id, itemId));
    }

    const auto body = request->getJsonObject();
    if (!body || !body->isObject())
        co_return failure(k400BadRequest, "Send application data as JSON.");
    if (resource == "details")
        co_return changed(co_await repository.updateDetails(userId, id, readDetails(*body)));
    if (resource == "status")
        co_return changed(co_await repository.updateStatus(userId, id, readStatus(*body)));
    if (resource == "complete-follow-up")
    {
        const auto date = readDate(*body, "follow_up_on");
        if (!date)
            co_return failure(k400BadRequest, "Provide the follow-up date to complete.");
        const auto completed = co_await repository.completeFollowUp(userId, id, *date);
        if (!completed)
            co_return failure(k404NotFound, "Follow-up no longer available. Refresh the application and try again.");
        Json::Value result;
        result["follow_up_completed_at"] = *completed;
        co_return response(k200OK, result);
    }
    if (resource == "follow-up")
    {
        if (!body->isMember("follow_up_on"))
            co_return failure(k400BadRequest, "Provide a follow-up date or null to clear it.");
        co_return changed(co_await repository.updateFollowUp(userId, id, readDate(*body, "follow_up_on")));
    }
    if (resource == "interviews")
    {
        const auto rows = co_await repository.addInterview(userId, id, readInterview(*body));
        co_return rows.empty() ? notFound() : response(k201Created, interviewRecord(rows[0]));
    }
    if (resource == "interview-item")
    {
        const auto rows = co_await repository.updateInterview(userId, id, itemId, readInterview(*body));
        co_return rows.empty() ? notFound() : response(k200OK, interviewRecord(rows[0]));
    }

    if (resource == "interview-outcome")
    {
        if (!body->isMember("outcome"))
            co_return failure(k400BadRequest, "Provide an interview outcome or null to clear it.");
        co_return changed(co_await repository.updateInterviewOutcome(userId, id, itemId, readOutcome(*body)));
    }

    const auto note = readText(*body, "body", 10000);
    if (!note)
        co_return failure(k400BadRequest, "Enter a note before saving.");
    if (itemId.empty())
        co_return created(co_await repository.addNote(userId, id, *note));
    co_return changed(co_await repository.updateNote(userId, id, itemId, *note));
}

Task<HttpResponsePtr> handle(const orm::DbClientPtr& database, const std::string& origin,
                             const HttpRequestPtr& request, std::string id,
                             std::string_view resource = {}, std::string itemId = {})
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
        if ((!id.empty() && !std::regex_match(id, uuid)) ||
            ((resource == "notes" || resource == "interview-outcome" || resource == "interview-item") && !itemId.empty() && !std::regex_match(itemId, uuid)))
            co_return notFound();

        Repository repository(database);
        if (resource == "documents")
            co_return co_await handleDocument(repository, user->id, request, id, itemId);
        if (!resource.empty())
            co_return co_await handleActivity(repository, user->id, request, id, resource, itemId);
        if (method == Get)
        {
            if (id.empty())
            {
                const auto rows = co_await repository.listApplications(user->id, readApplicationQuery(request));
                Json::Value body(Json::arrayValue);
                for (const auto& row : rows)
                {
                    auto application = serialize(row, fields);
                    application["follow_up_completed_at"] = row["follow_up_completed_at"].isNull()
                        ? Json::Value() : Json::Value(row["follow_up_completed_at"].as<std::string>());
                    application["created_at"] = row["created_at"].as<std::string>();
                    application["updated_at"] = row["updated_at"].as<std::string>();
                    body.append(std::move(application));
                }
                co_return response(k200OK, body);
            }
            const auto rows = co_await repository.findApplication(user->id, id);
            if (rows.empty())
                co_return notFound();
            auto application = serializeDetails(rows[0]);
            application["follow_up_completed_at"] = rows[0]["follow_up_completed_at_iso"].isNull()
                ? Json::Value() : Json::Value(rows[0]["follow_up_completed_at_iso"].as<std::string>());
            application["created_at"] = rows[0]["created_at_iso"].as<std::string>();
            application["updated_at"] = rows[0]["updated_at"].isNull() ? application["created_at"]
                : Json::Value(rows[0]["updated_at"].as<std::string>());
            co_return response(k200OK, application);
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
            const auto applicationId = co_await repository.createApplication(user->id, std::move(application));
            co_return created(applicationId);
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
    for (const auto resource : {"details", "status", "follow-up", "notes", "interviews"})
    {
        const std::string path = std::string("/api/applications/{1}/") + resource;
        const auto method = std::string_view(resource) == "notes" || std::string_view(resource) == "interviews" ? Post : Put;
        app().registerHandler(path,
            [database, origin, resource](HttpRequestPtr request, std::string id) -> Task<HttpResponsePtr> {
                co_return co_await handle(database, origin, request, std::move(id), resource);
            }, {method});
    }
    app().registerHandler("/api/applications/{1}/follow-up/complete",
        [database, origin](HttpRequestPtr request, std::string id) -> Task<HttpResponsePtr> {
            co_return co_await handle(database, origin, request, std::move(id), "complete-follow-up");
        }, {Put});
    app().registerHandler("/api/applications/{1}/notes/{2}",
        [database, origin](HttpRequestPtr request, std::string id, std::string noteId) -> Task<HttpResponsePtr> {
            co_return co_await handle(database, origin, request, std::move(id), "notes", std::move(noteId));
        }, {Put, Delete});
    app().registerHandler("/api/applications/{1}/interviews/{2}",
        [database, origin](HttpRequestPtr request, std::string id, std::string interviewId) -> Task<HttpResponsePtr> {
            co_return co_await handle(database, origin, request, std::move(id), "interview-item", std::move(interviewId));
        }, {Put, Delete});
    app().registerHandler("/api/applications/{1}/interviews/{2}/outcome",
        [database, origin](HttpRequestPtr request, std::string id, std::string interviewId) -> Task<HttpResponsePtr> {
            co_return co_await handle(database, origin, request, std::move(id), "interview-outcome", std::move(interviewId));
        }, {Put});
    app().registerHandler("/api/applications/{1}/documents/{2}",
        [database, origin](HttpRequestPtr request, std::string id, std::string kind) -> Task<HttpResponsePtr> {
            co_return co_await handle(database, origin, request, std::move(id), "documents", std::move(kind));
        }, {Get, Put, Delete});
    app().registerHandler("/api/account/export",
        [database, origin](HttpRequestPtr request) -> Task<HttpResponsePtr> {
            co_return co_await handle(database, origin, request, {}, "export");
        }, {Get});
    app().registerHandler("/api/analytics",
        [database, origin](HttpRequestPtr request) -> Task<HttpResponsePtr> {
            co_return co_await handle(database, origin, request, {}, "analytics");
        }, {Get});
    app().registerHandler("/api/dashboard",
        [database, origin](HttpRequestPtr request) -> Task<HttpResponsePtr> {
            co_return co_await handle(database, origin, request, {}, "dashboard");
        }, {Get});
    app().registerHandler("/api/interviews",
        [database, origin](HttpRequestPtr request) -> Task<HttpResponsePtr> {
            co_return co_await handle(database, origin, request, {}, "schedule");
        }, {Get});
}
}  // namespace careertrack
