#pragma once
#include <drogon/HttpRequest.h>
#include <drogon/orm/DbClient.h>
#include <optional>
#include <string>
#include <string_view>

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
std::string configuredOrigin();
bool validWriteOrigin(const drogon::HttpRequestPtr& request, std::string_view origin);
void registerAuth(drogon::orm::DbClientPtr database);
}
