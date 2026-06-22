# Centinela

Aplicacion Next.js con PostgreSQL, Auth.js y Prisma ORM.

## Desarrollo

Levanta PostgreSQL:

```bash
docker compose up -d
```

Aplica migraciones y seed con Prisma:

```bash
pnpm prisma migrate dev
pnpm prisma db seed
```

Variables requeridas en `.env.local`:

```bash
ADMIN_EMAIL=admin@centinela.local
ADMIN_PASSWORD=admin123456
```

Inicia la app:

```bash
pnpm dev
```

Abre `http://localhost:3000`.

## Motor de scraping

El codigo de `scraping-engine` vive dentro de `packages/scraping-engine/`, pero no se instala ni se ejecuta como paquete aparte.

La configuracion tecnica del motor vive ahora en la raiz:
- `tsconfig.scraping-engine.json`
- `vitest.scraping.config.ts`

Todo se corre desde la raiz del proyecto:

```bash
pnpm scraping:workflow:run -- configs/workflows/samai-real-template.json --flat --concurrency 20 --profile balanced
pnpm scraping:scrape:config -- configs/sites/ktronix-portatiles.json
pnpm test:scraping
```

No uses `pnpm install` dentro de `packages/scraping-engine/`. La unica raiz de dependencias soportada es el `package.json` principal de `centinela`.

El runtime temporal de Crawlee se redirige a `artifacts/scraping-storage/`, no dentro de `packages/scraping-engine/`.

## Base de datos

Prisma es la unica fuente de verdad para esquema, migraciones y seed.

No uses archivos SQL manuales por fuera de `prisma/schema.prisma`, `prisma/migrations/` y `prisma/seed.ts`.

Para limpiar y reconstruir completamente la base desde Prisma:

```bash
pnpm db:rebuild
```
