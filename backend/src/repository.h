#pragma once

#include <drogon/orm/DbClient.h>

#include <optional>
#include <string>
#include <vector>

namespace careertrack
{
struct NewApplication
{
    std::string companyName;
    std::string roleTitle;
    std::optional<std::string> appliedOn;
    std::optional<std::string> companyWebsite;
    std::optional<std::string> jobUrl;
    std::string status = "applied";
    std::optional<std::string> location;
    std::optional<std::string> employmentType;
    std::optional<std::string> deadline;
    std::optional<std::string> salaryMin;
    std::optional<std::string> salaryMax;
    std::optional<std::string> currency;
    std::optional<std::string> source;
    std::optional<std::string> followUpOn;
    std::optional<std::string> notes;
};

enum class ApplicationOrder { Newest, Oldest, Company, JobTitle, LastUpdated };

struct ApplicationQuery
{
    std::optional<std::string> search;
    std::optional<std::string> status;
    std::optional<std::string> employmentType;
    std::optional<std::string> appliedFrom;
    std::optional<std::string> appliedTo;
    std::optional<std::string> source;
    std::optional<std::string> followUp;
    std::optional<std::string> asOf;
    ApplicationOrder order = ApplicationOrder::Newest;
};

struct ApplicationDetails
{
    std::optional<std::string> jobDescription;
    std::optional<std::string> recruiterName;
    std::optional<std::string> recruiterEmail;
};

struct NewInterview
{
    std::string title;
    std::string startsAt;
    std::optional<std::string> endsAt;
    std::optional<std::string> location;
    std::optional<std::string> type;
    std::optional<std::string> interviewerName;
    std::optional<std::string> preparationNotes;
    std::optional<std::string> outcome;
};

// Callers supply the user ID established by authentication, never one from request data.
class Repository
{
  public:
    explicit Repository(drogon::orm::DbClientPtr client);

    drogon::Task<drogon::orm::Result> findUser(std::string userId) const;
    drogon::Task<drogon::orm::Result> listSessions(std::string userId) const;
    drogon::Task<drogon::orm::Result> analytics(std::string userId, std::optional<std::string> asOf, std::string timeZone) const;
    drogon::Task<drogon::orm::Result> exportApplications(std::string userId) const;
    drogon::Task<drogon::orm::Result> dashboard(std::string userId, std::optional<std::string> asOf) const;
    drogon::Task<drogon::orm::Result> listApplications(std::string userId, ApplicationQuery query = {}) const;
    drogon::Task<drogon::orm::Result> findApplication(std::string userId, std::string applicationId) const;
    drogon::Task<bool> updateApplication(std::string userId, std::string applicationId, NewApplication application) const;
    drogon::Task<bool> deleteApplication(std::string userId, std::string applicationId) const;
    drogon::Task<drogon::orm::Result> listStatusHistory(std::string userId, std::string applicationId) const;
    drogon::Task<drogon::orm::Result> listInterviews(std::string userId, std::optional<std::string> applicationId = std::nullopt) const;
    drogon::Task<drogon::orm::Result> listNotes(std::string userId, std::string applicationId) const;

    drogon::Task<std::string> createApplication(std::string userId, NewApplication application) const;
    drogon::Task<drogon::orm::Result> findDocument(std::string userId, std::string applicationId, std::string kind) const;
    drogon::Task<drogon::orm::Result> saveDocument(std::string userId, std::string applicationId, std::string kind,
        std::string filename, std::string extension, std::vector<char> content) const;
    drogon::Task<bool> deleteDocument(std::string userId, std::string applicationId, std::string kind) const;
    drogon::Task<bool> updateDetails(std::string userId, std::string applicationId, ApplicationDetails details) const;
    drogon::Task<std::optional<std::string>> completeFollowUp(
        std::string userId, std::string applicationId, std::string date) const;
    drogon::Task<bool> updateFollowUp(
        std::string userId, std::string applicationId, std::optional<std::string> date) const;
    drogon::Task<bool> updateNote(std::string userId, std::string applicationId, std::string noteId, std::string body) const;
    drogon::Task<bool> deleteNote(std::string userId, std::string applicationId, std::string noteId) const;
    drogon::Task<bool> updateStatus(std::string userId, std::string applicationId, std::string status) const;
    drogon::Task<bool> updateInterviewOutcome(std::string userId, std::string applicationId,
        std::string interviewId, std::optional<std::string> outcome) const;
    drogon::Task<drogon::orm::Result> addInterview(
        std::string userId, std::string applicationId, NewInterview interview) const;
    drogon::Task<drogon::orm::Result> updateInterview(
        std::string userId, std::string applicationId, std::string interviewId, NewInterview interview) const;
    drogon::Task<bool> deleteInterview(std::string userId, std::string applicationId, std::string interviewId) const;
    drogon::Task<std::optional<std::string>> addNote(
        std::string userId, std::string applicationId, std::string body) const;

  private:
    drogon::Task<std::shared_ptr<drogon::orm::Transaction>> transactionFor(std::string userId) const;

    drogon::orm::DbClientPtr client_;
};
}  // namespace careertrack
