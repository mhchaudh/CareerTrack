#include "applications.h"
#include "auth.h"
#include "database.h"

#include <drogon/drogon.h>

#include <charconv>
#include <cstdint>
#include <cstdlib>
#include <exception>
#include <functional>
#include <iostream>
#include <optional>
#include <string_view>

namespace
{
std::optional<std::uint16_t> listenPort()
{
    const char* configuredPort = std::getenv("PORT");
    if (configuredPort == nullptr)
    {
        return 3000;
    }

    const std::string_view value(configuredPort);
    std::uint16_t port = 0;
    const auto [end, error] =
        std::from_chars(value.data(), value.data() + value.size(), port);

    if (error != std::errc{} || end != value.data() + value.size() || port == 0)
    {
        return std::nullopt;
    }
    return port;
}
}  // namespace

int main(int argc, char** argv)
{
    if (argc == 2 && std::string_view(argv[1]) == "--migrate")
    {
        try
        {
            careertrack::runStartupMigrations();
        }
        catch (const std::exception& error)
        {
            std::cerr << error.what() << '\n';
        }
        return EXIT_FAILURE;
    }

    const auto port = listenPort();
    if (!port)
    {
        std::cerr << "PORT must be an integer from 1 to 65535.\n";
        return EXIT_FAILURE;
    }

    try
    {
        const auto database = careertrack::connectDatabase();
        careertrack::registerDatabaseReadiness(database);
        careertrack::registerAuth(database);
        careertrack::registerApplications(database);
    }
    catch (const std::exception& error)
    {
        std::cerr << error.what() << '\n';
        return EXIT_FAILURE;
    }

    auto& app = drogon::app();
    app.registerHandler(
        "/api/health",
        [](const drogon::HttpRequestPtr&,
           std::function<void(const drogon::HttpResponsePtr&)>&& respond) {
            Json::Value health;
            health["status"] = "ok";

            auto response = drogon::HttpResponse::newHttpJsonResponse(health);
            response->addHeader("Cache-Control", "no-store");
            respond(response);
        },
        {drogon::Get});

    // Mirror the workspace routes, leaving API and asset paths to Drogon.
    app.registerHandlerViaRegex(
        R"(^/(?:overview|applications(?:/[0-9a-fA-F-]{36})?|board|interviews|analytics|settings|login|register|demo(?:/(?:overview|applications(?:/[0-9a-fA-F-]{36})?|board|interviews|analytics|settings))?)/?$)",
        [](const drogon::HttpRequestPtr& request,
           std::function<void(const drogon::HttpResponsePtr&)>&& respond) {
            auto path = request->path();
            if (path.ends_with('/'))
                path.pop_back();
            respond(drogon::HttpResponse::newRedirectionResponse("/#" + path, drogon::k302Found));
        },
        {drogon::Get});

    app.setClientMaxBodySize(2 * 1024 * 1024)
        .setDocumentRoot("./public")
        .setHomePage("index.html")
        .setFileTypes({"html", "css", "js", "woff2", "png", "txt"})
        .addListener("0.0.0.0", *port)
        .run();
}
