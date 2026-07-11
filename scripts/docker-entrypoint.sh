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

start_virtual_display() {
  if [ "${ENABLE_XVFB:-0}" != "1" ]; then
    return
  fi

  export DISPLAY="${DISPLAY:-:99}"

  echo "==> Starting virtual display on ${DISPLAY}..."
  Xvfb "$DISPLAY" -screen 0 "${XVFB_WHD:-1600x900x24}" -ac +extension RANDR >/tmp/xvfb.log 2>&1 &

  sleep 1

  echo "==> Starting window manager..."
  fluxbox >/tmp/fluxbox.log 2>&1 &

  if [ "${ENABLE_VNC:-0}" = "1" ]; then
    echo "==> Exposing VNC on port ${VNC_PORT:-5900}..."
    x11vnc \
      -display "$DISPLAY" \
      -forever \
      -shared \
      -rfbport "${VNC_PORT:-5900}" \
      -nopw \
      >/tmp/x11vnc.log 2>&1 &
  fi

  if [ "${ENABLE_NOVNC:-0}" = "1" ]; then
    echo "==> Exposing noVNC on port ${NOVNC_PORT:-6080}..."
    websockify \
      --web=/usr/share/novnc/ \
      "${NOVNC_PORT:-6080}" \
      "127.0.0.1:${VNC_PORT:-5900}" \
      >/tmp/novnc.log 2>&1 &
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
    start_virtual_display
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
