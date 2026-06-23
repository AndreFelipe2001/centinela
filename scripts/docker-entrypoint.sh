#!/bin/sh
set -eu

mode="${1:-web}"

configure_prisma_engines() {
  if [ -z "${PRISMA_SCHEMA_ENGINE_BINARY:-}" ]; then
    schema_engine="$(find /app/node_modules -type f \( -name 'schema-engine-debian-openssl-3.0.x' -o -name 'schema-engine' \) 2>/dev/null | head -n 1 || true)"
    if [ -n "$schema_engine" ]; then
      export PRISMA_SCHEMA_ENGINE_BINARY="$schema_engine"
    fi
  fi

  if [ -z "${PRISMA_QUERY_ENGINE_LIBRARY:-}" ]; then
    query_engine="$(find /app/node_modules -type f -name 'libquery_engine-debian-openssl-3.0.x.so.node' 2>/dev/null | head -n 1 || true)"
    if [ -n "$query_engine" ]; then
      export PRISMA_QUERY_ENGINE_LIBRARY="$query_engine"
    fi
  fi
}

wait_for_database() {
  echo "==> Waiting for database..."
  node -e '
    const { Client } = require("pg");

    async function main() {
      const url = process.env.DATABASE_URL;
      if (!url) {
        console.log("DATABASE_URL not set, skipping database wait");
        return;
      }

      for (let attempt = 1; attempt <= 60; attempt += 1) {
        try {
          const client = new Client({
            connectionString: url,
            connectionTimeoutMillis: 2000,
          });
          await client.connect();
          await client.end();
          console.log("Database ready");
          return;
        } catch (error) {
          console.log(`Database not ready yet (${attempt}/60)`);
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }

      console.error("Database not available after 120 seconds");
      process.exit(1);
    }

    main().catch((error) => {
      console.error(error);
      process.exit(1);
    });
  '
}

run_migrations() {
  echo "==> Running Prisma migrations..."
  /app/node_modules/.bin/prisma migrate deploy
}

case "$mode" in
  migrate)
    wait_for_database
    configure_prisma_engines
    run_migrations
    ;;
  web)
    wait_for_database
    configure_prisma_engines
    exec node server.js
    ;;
  scraping-worker)
    wait_for_database
    configure_prisma_engines
    exec /app/node_modules/.bin/tsx src/workers/scraping-worker.ts
    ;;
  scheduler)
    wait_for_database
    configure_prisma_engines
    exec /app/node_modules/.bin/tsx src/workers/task-scheduler-worker.ts
    ;;
  *)
    exec "$@"
    ;;
esac
