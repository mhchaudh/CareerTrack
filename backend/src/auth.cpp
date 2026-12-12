#include "auth.h"

#include <drogon/drogon.h>
#include <sodium.h>

#include <array>
#include <chrono>
#include <cstdlib>
#include <mutex>
#include <semaphore>
#include <stdexcept>
#include <string_view>
#include <unordered_map>

namespace careertrack
{
namespace
{
using namespace drogon;
using Clock = std::chrono::steady_clock;
constexpr int sessionAge = 7 * 24 * 60 * 60;

std::string environment(const char* name)
{
    const auto* value = std::getenv(name);
    return value ? value : "";
}

bool development()
{
    return environment("CAREERTRACK_ENV") == "development";
}

const char* cookieName()
{
    return development() ? "careertrack_session" : "__Host-careertrack_session";
}

std::string hex(const unsigned char* bytes, std::size_t length)
{
    std::string result(length * 2 + 1, '\0');
    sodium_bin2hex(result.data(), result.size(), bytes, length);
    result.pop_back();
    return result;
}

std::string digest(std::string_view value)
{
    std::array<unsigned char, crypto_hash_sha256_BYTES> hash{};
    crypto_hash_sha256(hash.data(), reinterpret_cast<const unsigned char*>(value.data()), value.size());
    return hex(hash.data(), hash.size());
}

std::optional<std::string> sessionDigest(const HttpRequestPtr& request)
{
    const auto& token = request->getCookie(cookieName());
    if (token.size() != 64 || token.find_first_not_of("0123456789abcdef") != std::string::npos)
        return std::nullopt;
    return digest(token);
}

std::string passwordHash(const std::string& password)
{
    std::array<char, crypto_pwhash_STRBYTES> hash{};
    if (crypto_pwhash_str_alg(hash.data(), password.data(), password.size(),
            crypto_pwhash_OPSLIMIT_INTERACTIVE, crypto_pwhash_MEMLIMIT_INTERACTIVE,
            crypto_pwhash_ALG_ARGON2ID13) != 0)
        throw std::runtime_error("Password hashing failed.");
    return hash.data();
}

HttpResponsePtr json(HttpStatusCode status, const Json::Value& body)
{
    auto response = HttpResponse::newHttpJsonResponse(body);
    response->setStatusCode(status);
    response->addHeader("Cache-Control", "no-store");
    return response;
}

HttpResponsePtr failure(HttpStatusCode status)
{
    Json::Value body;
    body["error"] = "Authentication request failed.";
    return json(status, body);
}

HttpResponsePtr setSession(std::string token)
{
    Json::Value body;
    body["ok"] = true;
    auto response = json(k200OK, body);
    Cookie cookie(cookieName(), token);
    cookie.setPath("/");
    cookie.setHttpOnly(true);
    cookie.setSecure(!development());
    cookie.setSameSite(Cookie::SameSite::kLax);
    cookie.setMaxAge(token.empty() ? 0 : sessionAge);
    response->addCookie(cookie);
    return response;
}

std::string field(const Json::Value& body, const char* name)
{
    return body[name].isString() ? body[name].asString() : "";
}

std::string normalizedEmail(std::string email)
{
    for (char& character : email)
        if (character >= 'A' && character <= 'Z')
            character += 'a' - 'A';
    return email;
}

bool validEmail(const std::string& email)
{
    const auto at = email.find('@');
    return email.size() <= 254 && at > 0 && at < email.size() - 1 &&
        email.find('@', at + 1) == std::string::npos &&
        email.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789.!#$%&'*+-/=?^_`{|}~@") == std::string::npos;
}

bool validPassword(const std::string& password, std::size_t minimum = 1)
{
    return password.size() >= minimum && password.size() <= 128 &&
        password.find('\0') == std::string::npos;
}

bool validName(const std::string& name)
{
    return name.size() <= 120 && name.find_first_not_of(" \t\r\n") != std::string::npos &&
        name.find('\0') == std::string::npos;
}

class LoginLimit
{
  public:
    bool allow(const std::string& peer, const std::string& email)
    {
        std::scoped_lock lock(mutex_);
        const auto now = Clock::now();
        if (now >= reset_)
        {
            attempts_.clear();
            reset_ = now + std::chrono::minutes(5);
        }
        if (attempts_.size() >= 4096)
            return false;
        auto& address = attempts_["peer:" + peer];
        if (address >= 40)
            return false;
        ++address;
        auto& account = attempts_["email:" + email];
        if (account >= 8)
            return false;
        ++account;
        return true;
    }

  private:
    std::mutex mutex_;
    Clock::time_point reset_{};
    std::unordered_map<std::string, unsigned> attempts_;
};

class Auth
{
  public:
    explicit Auth(orm::DbClientPtr database)
        : database_(std::move(database)), origin_(configuredOrigin()),
          invitation_(environment("CAREERTRACK_INVITATION_CODE")),
          dummy_(passwordHash("unused dummy password"))
    {
        if (!invitation_.empty() && (invitation_.size() < 24 || invitation_.size() > 128))
            throw std::runtime_error("CAREERTRACK_INVITATION_CODE must contain 24 to 128 bytes.");
        if (!origin_.empty() && !origin_.starts_with("https://") &&
            !(development() && origin_.starts_with("http://")))
            throw std::runtime_error("CAREERTRACK_ORIGIN must use HTTPS outside development.");
    }

    Task<HttpResponsePtr> handle(HttpRequestPtr request)
    {
        const auto& path = request->path();
        if (!database_)
            co_return failure(k503ServiceUnavailable);
        if (request->method() == Get)
        {
            if (origin_.empty())
                co_return failure(k503ServiceUnavailable);
            const auto account = co_await authenticatedUser(database_, request);
            Json::Value body;
            body["registrationEnabled"] = registrationEnabled();
            body["invitationRequired"] = !invitation_.empty();
            if (!account)
                co_return json(k401Unauthorized, body);
            body["user"]["email"] = account->email;
            body["user"]["displayName"] = account->displayName;
            co_return json(k200OK, body);
        }

        if (!validWriteOrigin(request, origin_))
            co_return failure(k403Forbidden);

        if (path == "/api/auth/logout")
        {
            const auto account = co_await authenticatedUser(database_, request);
            if (!account)
                co_return failure(k401Unauthorized);
            co_await database_->execSqlCoro("SELECT careertrack.revoke_session($1)", *sessionDigest(request));
            co_return setSession("");
        }

        const bool registering = path == "/api/auth/register";
        if (request->body().size() > 4096)
            co_return failure(k400BadRequest);
        const auto body = request->getJsonObject();
        if (!body || !body->isObject())
            co_return failure(k400BadRequest);

        if (path.starts_with("/api/auth/account/"))
            co_return co_await updateAccount(request, *body);

        const auto email = normalizedEmail(field(*body, "email"));
        const auto password = field(*body, "password");
        if (!validEmail(email) || !validPassword(password))
            co_return failure(k400BadRequest);
        if (!limit_.allow(request->peerAddr().toIp(), email))
            co_return failure(k429TooManyRequests);

        std::array<unsigned char, 32> random{};
        randombytes_buf(random.data(), random.size());
        const auto token = hex(random.data(), random.size());
        const auto tokenDigest = digest(token);

        if (registering)
        {
            if (!registrationEnabled())
                co_return failure(k403Forbidden);
            if (!invitation_.empty())
            {
                const auto provided = field(*body, "invitationCode");
                if (provided.size() != invitation_.size() ||
                    sodium_memcmp(provided.data(), invitation_.data(), invitation_.size()) != 0)
                    co_return failure(k403Forbidden);
            }
            const auto name = field(*body, "displayName");
            if (!validPassword(password, 12) || !validName(name))
                co_return failure(k400BadRequest);

            std::string hash;
            {
                if (!argon_.try_acquire())
                    co_return failure(k429TooManyRequests);
                const auto release = [](auto* semaphore) { semaphore->release(); };
                std::unique_ptr<std::counting_semaphore<2>, decltype(release)> guard(&argon_, release);
                hash = passwordHash(password);
            }
            const auto rows = co_await database_->execSqlCoro(
                "SELECT careertrack.register_account($1, $2, $3, $4, $5) AS id",
                email, name, hash, tokenDigest, sessionDigest(request));
            if (rows.empty() || rows[0]["id"].isNull())
                co_return failure(k400BadRequest);
        }
        else
        {
            const auto rows = co_await database_->execSqlCoro(
                "SELECT * FROM careertrack.password_account($1)", email);
            const auto hash = rows.empty() ? dummy_ : rows[0]["password_hash"].as<std::string>();
            {
                if (!argon_.try_acquire())
                    co_return failure(k429TooManyRequests);
                const auto release = [](auto* semaphore) { semaphore->release(); };
                std::unique_ptr<std::counting_semaphore<2>, decltype(release)> guard(&argon_, release);
                const auto valid = crypto_pwhash_str_verify(hash.c_str(), password.data(), password.size()) == 0;
                if (!valid || rows.empty())
                    co_return failure(k401Unauthorized);
            }

            const auto started = co_await database_->execSqlCoro(
                "SELECT careertrack.start_verified_session($1::uuid, $2, $3, $4) AS ok",
                rows[0]["id"].as<std::string>(), hash, tokenDigest, sessionDigest(request));
            if (!started[0]["ok"].as<bool>())
                co_return failure(k401Unauthorized);
        }
        co_return setSession(token);
    }

  private:
    Task<HttpResponsePtr> updateAccount(const HttpRequestPtr& request, const Json::Value& body)
    {
        const auto account = co_await authenticatedUser(database_, request);
        if (!account)
            co_return failure(k401Unauthorized);
        const auto token = *sessionDigest(request);
        if (request->path() == "/api/auth/account/profile")
        {
            auto name = field(body, "displayName");
            if (!validName(name))
                co_return failure(k400BadRequest);
            name = name.substr(name.find_first_not_of(" \t\r\n"),
                name.find_last_not_of(" \t\r\n") - name.find_first_not_of(" \t\r\n") + 1);
            const auto result = co_await database_->execSqlCoro(
                "SELECT careertrack.rename_account($1, $2) AS ok", token, name);
            if (!result[0]["ok"].as<bool>())
                co_return failure(k401Unauthorized);
            Json::Value profile;
            profile["email"] = account->email;
            profile["displayName"] = name;
            co_return json(k200OK, profile);
        }

        const bool deleting = request->path() == "/api/auth/account/delete";
        const auto current = field(body, "currentPassword");
        const auto next = field(body, "newPassword");
        if (!validPassword(current) ||
            (deleting ? field(body, "confirmation") != "DELETE" : !validPassword(next, 12)))
            co_return failure(k400BadRequest);
        if (!limit_.allow(request->peerAddr().toIp(), account->email))
            co_return failure(k429TooManyRequests);
        const auto rows = co_await database_->execSqlCoro(
            "SELECT * FROM careertrack.password_account($1)", account->email);
        if (rows.empty() || rows[0]["id"].as<std::string>() != account->id)
            co_return failure(k401Unauthorized);
        const auto hash = rows[0]["password_hash"].as<std::string>();
        std::optional<std::string> replacement;
        {
            if (!argon_.try_acquire())
                co_return failure(k429TooManyRequests);
            const auto release = [](auto* semaphore) { semaphore->release(); };
            std::unique_ptr<std::counting_semaphore<2>, decltype(release)> guard(&argon_, release);
            if (crypto_pwhash_str_verify(hash.c_str(), current.data(), current.size()) != 0)
                co_return failure(k401Unauthorized);
            if (!deleting)
                replacement = passwordHash(next);
        }
        const auto result = co_await database_->execSqlCoro(
            "SELECT careertrack.update_account_credentials($1, $2, $3) AS ok", token, hash, replacement);
        if (!result[0]["ok"].as<bool>())
            co_return failure(k401Unauthorized);
        if (deleting)
            co_return setSession("");
        Json::Value success;
        success["ok"] = true;
        co_return json(k200OK, success);
    }

    bool registrationEnabled() const
    {
        return !origin_.empty() && (development() || !invitation_.empty());
    }

    orm::DbClientPtr database_;
    std::string origin_;
    std::string invitation_;
    std::string dummy_;
    LoginLimit limit_;
    std::counting_semaphore<2> argon_{2};
};
}

drogon::Task<std::optional<AuthenticatedUser>> authenticatedUser(
    drogon::orm::DbClientPtr database, drogon::HttpRequestPtr request)
{
    const auto token = sessionDigest(request);
    if (!database)
        co_return std::nullopt;
    const auto rows = co_await database->execSqlCoro("SELECT * FROM careertrack.session_account($1)", token);
    if (rows.empty())
        co_return std::nullopt;
    const auto row = rows[0];
    co_return AuthenticatedUser{
        row["id"].as<std::string>(), row["email"].as<std::string>(), row["display_name"].as<std::string>()};
}

std::string configuredOrigin()
{
    auto origin = environment("CAREERTRACK_ORIGIN");
    return origin.empty() ? environment("RENDER_EXTERNAL_URL") : origin;
}

bool validWriteOrigin(const drogon::HttpRequestPtr& request, std::string_view origin)
{
    return !origin.empty() && request->getHeader("origin") == origin &&
        request->getHeader("x-careertrack-csrf") == "1";
}

void registerAuth(drogon::orm::DbClientPtr database)
{
    if (sodium_init() < 0)
        throw std::runtime_error("Could not initialize libsodium.");
    const auto auth = std::make_shared<Auth>(std::move(database));
    auto handler = [auth](HttpRequestPtr request) -> Task<HttpResponsePtr> {
        try
        {
            auto response = co_await auth->handle(std::move(request));
            co_return response;
        }
        catch (...)
        {
            co_return failure(k503ServiceUnavailable);
        }
    };
    app().registerHandler("/api/auth/session", decltype(handler)(handler), {Get});
    for (const auto path : {"/api/auth/login", "/api/auth/register", "/api/auth/logout",
                            "/api/auth/account/profile", "/api/auth/account/password", "/api/auth/account/delete"})
        app().registerHandler(path, decltype(handler)(handler), {Post});
}
}
