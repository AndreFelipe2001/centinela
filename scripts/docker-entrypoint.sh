#!/bin/sh
set -e

echo "==> Waiting for database..."
node -e "
  const { Client } = require('pg');
  async function wait() {
    const url = process.env.DATABASE_URL;
    if (!url) { console.log('DATABASE_URL not set, skipping wait'); return; }
    for (let i = 0; i < 30; i++) {
      try {
        const c = new Client({ connectionString: url, connectionTimeoutMillis: 2000 });
        await c.connect();
        await c.end();
        console.log('Database ready');
        return;
      } catch {
        console.log('Waiting for database...');
        await new Promise(r => setTimeout(r, 2000));
      }
    }
    console.log('Database not available after 60s, continuing anyway...');
  }
  wait().then(() => process.exit(0));
"

echo "==> Running Prisma migrations..."
npx prisma migrate deploy

echo "==> Starting Centinela..."
exec npx concurrently \
  --names web,scraping,scheduler \
  --prefix-colors blue,green,yellow \
  "node server.js" \
  "npx tsx src/workers/scraping-worker.ts" \
  "npx tsx src/workers/task-scheduler-worker.ts"
