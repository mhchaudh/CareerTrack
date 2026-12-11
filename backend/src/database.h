#pragma once

#include <drogon/orm/DbClient.h>

namespace careertrack
{
drogon::orm::DbClientPtr connectDatabase();
void registerDatabaseReadiness(drogon::orm::DbClientPtr client);
}  // namespace careertrack
