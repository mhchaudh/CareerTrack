#pragma once

#include <drogon/orm/DbClient.h>

#include <optional>
#include <string>

namespace careertrack
{
struct NewApplication
{
    std::string companyName;
    std::string roleTitle;
    std::string appliedOn;
    std::optional<std::string> companyWebsite;
    std::optional<std::string> jobUrl;
};

struct NewInterview
{
    std::string title;
    std::string startsAt;
    std::optional<std::string> endsAt;
    std::optional<std::string> location;
};

// Callers supply the user ID established by authentication, never one from request data.
class Repository
{
  public:
    explicit Repository(drogon::orm::DbClientPtr client);

    drogon::Task<drogon::orm::Result> findUser(std::string userId) const;
    drogon::Task<drogon::orm::Result> listSessions(std::string userId) const;
    drogon::Task<drogon::orm::Result> listApplications(std::string userId) const;
    drogon::Task<drogon::orm::Result> listStatusHistory(std::string userId, std::string applicationId) const;
    drogon::Task<drogon::orm::Result> listInterviews(std::string userId, std::string applicationId) const;
    drogon::Task<drogon::orm::Result> listNotes(std::string userId, std::string applicationId) const;

    drogon::Task<std::string> createApplication(std::string userId, NewApplication application) const;
    drogon::Task<bool> updateStatus(std::string userId, std::string applicationId, std::string status) const;
    drogon::Task<std::optional<std::string>> addInterview(
        std::string userId, std::string applicationId, NewInterview interview) const;
    drogon::Task<std::optional<std::string>> addNote(
        std::string userId, std::string applicationId, std::string body) const;

  private:
    drogon::Task<std::shared_ptr<drogon::orm::Transaction>> transactionFor(std::string userId) const;

    drogon::orm::DbClientPtr client_;
};
}  // namespace careertrack
