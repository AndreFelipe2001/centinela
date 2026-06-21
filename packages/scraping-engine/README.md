# Advanced Scraping Platform

Base platform for high-scale scraping and browser automation with a modular control plane and separated workers.

## Included in this scaffold

- Typed contracts for sources, jobs, schedules, runs, tasks, artifacts, proxies, and workflows
- Fastify control plane API with in-memory repositories for local development
- Scheduler and dispatcher services with persistent schedule state
- Worker runtime with executor registry, leasing, retry handling, and proxy selection
- End-to-end test covering manual dispatch through execution and result persistence
- `docker-compose.yml` for PostgreSQL, RabbitMQ, and MinIO
- Configurable infrastructure adapters for `memory` or `postgres+rabbitmq+s3`

## Run locally

```bash
npm install
npm run dev:platform
```

To run with external infrastructure:

```bash
docker compose up -d
$env:PLATFORM_MODE="postgres"
npm run dev:platform
```

To enable real scraping runtimes:

```bash
$env:EXECUTION_MODE="real"
npm run dev:platform
```

## Run a config-driven scraper

This project can now execute a full scraper from a declarative config file.

```bash
npm run scrape:config -- configs/sites/ktronix-portatiles.json
```

It also supports a shorter compact syntax for catalog/API scrapers:

```bash
npm run scrape:config -- configs/sites/ktronix-portatiles-compact.json
```

That command will:

- read the site config
- fetch every record for the configured category
- normalize the fields using the declared mapping
- write the final dataset to `artifacts/`

Compact scraper example:

- [configs/sites/ktronix-portatiles-compact.json](C:/Users/user/Documents/Developer/own/scraping/configs/sites/ktronix-portatiles-compact.json)

## Run a workflow graph

This project also supports browser workflows driven by node graphs.

```bash
npm run workflow:run -- configs/workflows/local-samai-demo.json
```

For large iterable workflows, you can now run flat batch mode:

```bash
npm run workflow:run -- configs/workflows/samai-real-template.json --flat --concurrency 3 --profile safe
```

That command will:

- resolve variables and templates
- loop over generated URLs
- open pages in Playwright
- extract DOM values
- type concatenated captcha text
- submit and extract results
- export the final dataset to `xlsx`

Flat mode will:

- expand iterable workflows into one isolated run per item
- reuse browser infrastructure through a controlled pool
- keep failures isolated per item
- write one aggregated final output

There are now two ways to write workflows:

- Verbose graph: [configs/workflows/samai-real-template.json](C:/Users/user/Documents/Developer/own/scraping/configs/workflows/samai-real-template.json)
- Compact DSL: [configs/workflows/samai-compact-template.json](C:/Users/user/Documents/Developer/own/scraping/configs/workflows/samai-compact-template.json)

The compact format removes most of the user-facing noise:

- no manual `id` per step
- no `label`
- no `position`
- no explicit `edges`
- no nested `config.config`
- shorter field extraction syntax
- append/export expressed directly in the step

It now also supports richer browser flows with a compact syntax:

- automatic page-vs-frame detection for browser actions
- `select` for dropdowns
- `download` for file artifacts
- numeric `wait` on `click` for post-action delays

Example compact workflows:

- [configs/workflows/samai-compact-template.json](C:/Users/user/Documents/Developer/own/scraping/configs/workflows/samai-compact-template.json)
- [configs/workflows/contraloria-compact-template.json](C:/Users/user/Documents/Developer/own/scraping/configs/workflows/contraloria-compact-template.json)

Then open `http://localhost:3000/docs` once a docs route is added, or use the JSON API endpoints directly:

- `POST /sources`
- `POST /jobs`
- `POST /schedules`
- `POST /runs/manual`
- `POST /scheduler/tick`
- `GET /runs`
- `GET /tasks`
- `GET /artifacts`

## Notes

- This implementation uses in-memory adapters by default so the platform works immediately.
- Set `PLATFORM_MODE=postgres` to use PostgreSQL + RabbitMQ + S3-compatible storage.
- Set `EXECUTION_MODE=real` to use the real `Crawlee` and `Playwright` executors.
- Apply the bootstrap schema from [infra/sql/bootstrap.sql](C:/Users/user/Documents/Developer/own/scraping/infra/sql/bootstrap.sql) before starting against PostgreSQL.
- Real browser execution depends on a local Playwright browser install. If Chromium is unavailable, the browser-flow executor returns a clear error instead of silently simulating.
- The Ktronix example config lives at [configs/sites/ktronix-portatiles.json](C:/Users/user/Documents/Developer/own/scraping/configs/sites/ktronix-portatiles.json).
- The workflow graph example lives at [configs/workflows/local-samai-demo.json](C:/Users/user/Documents/Developer/own/scraping/configs/workflows/local-samai-demo.json).
- The compact workflow example lives at [configs/workflows/samai-compact-template.json](C:/Users/user/Documents/Developer/own/scraping/configs/workflows/samai-compact-template.json).
