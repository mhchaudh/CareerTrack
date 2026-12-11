#pragma once

#include <drogon/orm/DbClient.h>

namespace careertrack
{
void registerApplications(drogon::orm::DbClientPtr database);
}
