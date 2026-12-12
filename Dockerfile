FROM debian:bookworm-slim AS backend-build

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential ca-certificates cmake git libjsoncpp-dev libpq-dev libssl-dev uuid-dev zlib1g-dev \
    && rm -rf /var/lib/apt/lists/* \
    && git clone --branch v1.9.11 --depth 1 --recurse-submodules --shallow-submodules \
    https://github.com/drogonframework/drogon.git /tmp/drogon \
    && cmake -S /tmp/drogon -B /tmp/drogon/build \
        -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=OFF -DBUILD_CTL=OFF -DBUILD_EXAMPLES=OFF \
        -DBUILD_BROTLI=OFF -DBUILD_YAML_CONFIG=OFF -DBUILD_POSTGRESQL=ON \
        -DBUILD_MYSQL=OFF -DBUILD_SQLITE=OFF -DBUILD_REDIS=OFF \
    && cmake --build /tmp/drogon/build --parallel 2 \
    && cmake --install /tmp/drogon/build \
    && rm -rf /tmp/drogon

RUN apt-get update && apt-get install -y --no-install-recommends libsodium-dev \
    && rm -rf /var/lib/apt/lists/*

ARG BUILD_TESTING=OFF
RUN --mount=type=bind,target=/src \
    cmake -S /src -B /build -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=${BUILD_TESTING} \
    && cmake --build /build --parallel 2

FROM node:22-bookworm-slim AS frontend-build

WORKDIR /build
COPY frontend/ .
RUN npm ci && npm run build && rm -rf node_modules

FROM debian:bookworm-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libjsoncpp25 libpq5 libsodium23 libssl3 libstdc++6 libuuid1 postgresql-client-15 zlib1g \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=backend-build /build/careertrack ./careertrack
COPY --from=frontend-build /build/dist ./public
COPY db/migrate.sh db/runtime-grants.sql db/startup-migrate.sh db/start-container.sh ./db/
COPY db/migrations/ ./db/migrations/
RUN chmod 0555 ./db/*.sh \
    && mkdir -p /app/uploads/tmp && chown -R 10001:10001 /app/uploads

ENV PORT=3000
EXPOSE 3000
USER 10001:10001

CMD ["./db/start-container.sh"]
