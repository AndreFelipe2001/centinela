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

## Base de datos

Prisma es la unica fuente de verdad para esquema, migraciones y seed.

No uses archivos SQL manuales por fuera de `prisma/schema.prisma`, `prisma/migrations/` y `prisma/seed.ts`.

Para limpiar y reconstruir completamente la base desde Prisma:

```bash
pnpm db:rebuild
```
