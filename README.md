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

## Export con persistencia en BD

El nodo `export` soporta persistencia de filas en base de datos, reconstrucción de descargas desde la última versión y diff visual en Excel.

### Configuración rápida

Agrega `options` al paso `export` en la sintaxis compacta del workflow:

```json
{
  "export": "datosRadicados",
  "as": "xlsx",
  "file": "Procesos_Optimizado_{{__runId}}",
  "out": "archivoSalida",
  "options": {
    "persist": {
      "enabled": true,
      "compareBy": ["Radicado"]
    },
    "download": {
      "source": "database"
    }
  }
}
```

### Opciones

| Opción | Descripción |
|--------|-------------|
| `persist.enabled` | Guarda cada fila como registro en BD. Requiere `compareBy`. |
| `persist.compareBy` | Columna(s) que definen la identidad lógica del registro (ej. `Radicado`, `NIT`). |
| `download.source` | `"file"` (default) sirve el archivo físico; `"database"` reconstruye el archivo desde la última versión persistida. |
| `cleanup.deleteFileAfterRun` | `"never"` (default) o `"when_persisted_or_emailed"` elimina el archivo físico. |
| `diff.enabled` | Agrega columna de estado (`Nuevo` / `Actualizado` / `Igual`) en Excel. |
| `diff.statusColumn` | Nombre de la columna de estado (default `"Estado registro"`). |
| `diff.highlightUpdatedCells` | Resalta filas nuevas en verde y celdas modificadas en amarillo. |

### Ejemplos

**Export básico con persistencia y descarga desde BD:**

```json
{
  "export": "datosRadicados",
  "as": "xlsx",
  "file": "Procesos_Optimizado_{{__runId}}",
  "out": "archivoSalida",
  "options": {
    "persist": {
      "enabled": true,
      "compareBy": ["Radicado"]
    },
    "download": {
      "source": "database"
    }
  }
}
```

**Export con diff visual y limpieza automática:**

```json
{
  "export": "datosRadicados",
  "as": "xlsx",
  "file": "Procesos_Optimizado_{{__runId}}",
  "out": "archivoSalida",
  "options": {
    "persist": {
      "enabled": true,
      "compareBy": ["Radicado"]
    },
    "download": {
      "source": "database"
    },
    "cleanup": {
      "deleteFileAfterRun": "when_persisted_or_emailed"
    },
    "diff": {
      "enabled": true,
      "statusColumn": "Estado registro",
      "highlightUpdatedCells": true
    }
  }
}
```

**Export a JSON con persistencia:**

```json
{
  "export": "datosRadicados",
  "as": "json",
  "file": "radicados_{{__runId}}",
  "out": "archivoSalida",
  "options": {
    "persist": {
      "enabled": true,
      "compareBy": ["Radicado"]
    },
    "download": {
      "source": "database"
    }
  }
}
```

**Export sin persistencia (comportamiento original):**

```json
{
  "export": "datosRadicados",
  "as": "xlsx",
  "file": "Radicados_{{__runId}}",
  "out": "archivoSalida"
}
```

### Notas

- `compareBy` es obligatorio cuando `persist.enabled: true`. Las columnas clave deben existir en los datos.
- Cada vez que se ejecuta el export se crea una nueva versión del dataset en BD. La descarga desde `"database"` siempre reconstruye el archivo con la última versión.
- El diff visual solo aplica a formato `xlsx`. En JSON se devuelven solo los datos planos.
- Los snippets `export-persisted` y `export-persisted-diff` están disponibles en el editor Monaco del flujo.
