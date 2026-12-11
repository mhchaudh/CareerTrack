#pragma once
#include <drogon/HttpRequest.h>
#include <drogon/orm/DbClient.h>
#include <optional>
#include <string>

namespace careertrack
{
struct AuthenticatedUser
{
    std::string id;
    std::string email;
    std::string displayName;
};

drogon::Task<std::optional<AuthenticatedUser>> authenticatedUser(
    drogon::orm::DbClientPtr database, drogon::HttpRequestPtr request);
void registerAuth(drogon::orm::DbClientPtr database);
}
