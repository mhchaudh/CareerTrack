#pragma once

#include <drogon/orm/DbClient.h>

namespace careertrack
{
void runStartupMigrations();
drogon::orm::DbClientPtr connectDatabase();
void registerDatabaseReadiness(drogon::orm::DbClientPtr client);
}  // namespace careertrack
