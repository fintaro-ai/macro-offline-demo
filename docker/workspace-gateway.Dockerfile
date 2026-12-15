FROM oven/bun:1
WORKDIR /app

ARG GITHUB_PACKAGES_TOKEN
RUN echo '[install.scopes]\nmacro-inc = { token = "'${GITHUB_PACKAGES_TOKEN}'", url = "https://npm.pkg.github.com" }' > /root/.bunfig.toml

COPY . .
RUN bun install --frozen-lockfile

# The gateway imports pure modules of the web app's workspace shell by
# relative path (apps/web/src/features/workspace-shell), so it runs from the
# full checkout. The SQLite store needs a durable volume at DATABASE_PATH.
WORKDIR /app/services/workspace-gateway

ENV PORT=8080
EXPOSE 8080

CMD ["bun", "src/server.ts"]
