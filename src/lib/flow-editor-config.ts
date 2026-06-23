const waitUntilEnum = ["domcontentloaded", "load", "networkidle"] as const
const onErrorEnum = ["partial", "skip", "throw"] as const
const transformFunctionEnum = [
  "trim",
  "removeWhitespace",
  "normalizeSpaces",
  "removeHtml",
] as const

const compactFieldValueSchema = {
  oneOf: [
    { type: "string" },
    {
      type: "object",
      required: ["selector"],
      properties: {
        selector: { type: "string" },
        default: { type: "string" },
        pipe: {
          type: "array",
          items: { type: "string", enum: [...transformFunctionEnum] },
        },
      },
      additionalProperties: false,
    },
  ],
} as const

const compactStepSchemas = [
  {
    title: "open-step",
    type: "object",
    required: ["open"],
    properties: {
      open: { type: "string" },
      wait: { type: "string", enum: ["domcontentloaded", "load", "networkidle", "commit"] },
      timeout: { type: "number" },
    },
    additionalProperties: false,
  },
  {
    title: "wait-step",
    type: "object",
    required: ["wait"],
    properties: {
      wait: { type: "number" },
    },
    additionalProperties: false,
  },
  {
    title: "select-step",
    type: "object",
    required: ["select"],
    properties: {
      select: { type: "string" },
      value: { type: "string" },
      text: { type: "string" },
      index: { type: "number" },
      wait: { type: "string", enum: ["domcontentloaded", "load", "networkidle", "commit"] },
      frame: { type: "string" },
      timeout: { type: "number" },
    },
    additionalProperties: false,
  },
  {
    title: "type-step",
    type: "object",
    required: ["type", "value"],
    properties: {
      type: { type: "string" },
      value: { type: "string" },
      clear: { type: "boolean" },
      enter: { type: "boolean" },
      delay: { type: "number" },
      frame: { type: "string" },
      timeout: { type: "number" },
    },
    additionalProperties: false,
  },
  {
    title: "click-step",
    type: "object",
    required: ["click"],
    properties: {
      click: { type: "string" },
      wait: { type: "string", enum: ["domcontentloaded", "load", "networkidle", "commit"] },
      timeout: { type: "number" },
      scroll: { type: "boolean" },
      frame: { type: "string" },
    },
    additionalProperties: false,
  },
  {
    title: "download-step",
    type: "object",
    required: ["download"],
    properties: {
      download: { type: "string" },
      trigger: { type: "string" },
      file: { type: "string" },
      scroll: { type: "boolean" },
      frame: { type: "string" },
      actionTimeout: { type: "number" },
      timeout: { type: "number" },
    },
    additionalProperties: false,
  },
  {
    title: "make-step",
    type: "object",
    required: ["from"],
    properties: {
      make: { type: "string" },
      from: { type: "string", enum: ["template", "resource"] },
      template: { type: "string" },
      param: { type: "string" },
      values: {
        type: "array",
        items: { type: "string" },
      },
      resource: {
        type: "object",
        required: ["id"],
        properties: {
          id: { type: "string" },
        },
        additionalProperties: false,
      },
    },
    allOf: [
      {
        oneOf: [
          {
            required: ["make", "from", "template", "param", "values"],
            properties: {
              from: { const: "template" },
            },
          },
          {
            required: ["from", "resource"],
            properties: {
              from: { const: "resource" },
            },
          },
        ],
      },
    ],
    additionalProperties: false,
  },
  {
    title: "each-step",
    type: "object",
    required: ["each", "as", "do"],
    properties: {
      each: { type: "string" },
      as: { type: "string" },
      index: { type: "string" },
      do: {
        type: "array",
        minItems: 1,
        items: {
          oneOf: [],
        },
      },
    },
    additionalProperties: false,
  },
  {
    title: "extract-step",
    type: "object",
    required: ["extract", "fields"],
    properties: {
      extract: { type: "string" },
      mode: { type: "string", enum: ["append", "replace"] },
      onError: { type: "string", enum: [...onErrorEnum] },
      timeout: { type: "number" },
      fields: {
        type: "object",
        additionalProperties: compactFieldValueSchema,
      },
    },
    additionalProperties: false,
  },
  {
    title: "export-step",
    type: "object",
    required: ["export", "as", "file"],
    properties: {
      export: { type: "string" },
      as: { type: "string", enum: ["xlsx", "json"] },
      file: { type: "string" },
      out: { type: "string" },
      options: {
        type: "object",
        properties: {
          persist: {
            type: "object",
            properties: {
              enabled: { type: "boolean" },
              compareBy: {
                type: "array",
                items: { type: "string" },
              },
            },
            additionalProperties: false,
          },
          download: {
            type: "object",
            properties: {
              source: { type: "string", enum: ["file", "database"] },
            },
            additionalProperties: false,
          },
          cleanup: {
            type: "object",
            properties: {
              deleteFileAfterRun: {
                type: "string",
                enum: ["never", "when_persisted_or_emailed"],
              },
            },
            additionalProperties: false,
          },
          diff: {
            type: "object",
            properties: {
              enabled: { type: "boolean" },
              statusColumn: { type: "string" },
              highlightUpdatedCells: { type: "boolean" },
            },
            additionalProperties: false,
          },
        },
        additionalProperties: false,
      },
    },
    additionalProperties: false,
  },
  {
    title: "email-step",
    type: "object",
    required: ["email"],
    properties: {
      email: {
        type: "object",
        required: ["subject"],
        properties: {
          toResourceIds: {
            type: "array",
            items: { type: "string" },
          },
          to: {
            type: "array",
            items: { type: "string" },
          },
          cc: {
            type: "array",
            items: { type: "string" },
          },
          bcc: {
            type: "array",
            items: { type: "string" },
          },
          subject: { type: "string" },
          text: { type: "string" },
          html: { type: "string" },
          attachments: {
            type: "object",
            properties: {
              exports: { type: "string", enum: ["none", "last", "all"] },
              paths: {
                type: "array",
                items: { type: "string" },
              },
            },
            additionalProperties: false,
          },
          retryAttempts: { type: "number" },
          onError: { type: "string", enum: ["fail", "continue"] },
        },
        additionalProperties: false,
      },
    },
    additionalProperties: false,
  },
] as const

const compactNestedStepSchemas = compactStepSchemas.map((schema) =>
  schema.title === "each-step"
    ? {
        ...schema,
        properties: {
          ...schema.properties,
          do: {
            type: "array",
            minItems: 1,
            items: {
              oneOf: compactStepSchemas.filter((item) => item.title !== "each-step"),
            },
          },
        },
      }
    : schema
)

export const compactStepCatalog = [
  { type: "open", description: "Abre una URL y puede esperar un evento del navegador." },
  { type: "wait", description: "Espera milisegundos o un estado de carga." },
  { type: "select", description: "Selecciona un valor en un elemento tipo select." },
  { type: "type", description: "Escribe texto en un selector." },
  { type: "click", description: "Hace click y opcionalmente espera navegacion." },
  { type: "download", description: "Descarga un archivo disparando un trigger del DOM." },
  { type: "make", description: "Construye una lista de valores o URLs a partir de una plantilla." },
  { type: "resource", description: "Reutiliza un recurso template existente para cargar plantilla, parametro y valores." },
  { type: "each", description: "Itera una coleccion y ejecuta pasos anidados en `do`." },
  { type: "extract", description: "Extrae campos del DOM con `fields`, `pipe` y manejo de errores." },
  { type: "export", description: "Exporta una variable a archivo." },
  { type: "email", description: "Envia correos con SMTP global, recursos de destinatarios y adjuntos desde exports o rutas explicitas." },
] as const

export const flowJsonSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  oneOf: [
    {
      title: "Compact workflow config",
      required: ["vars", "steps"],
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        out: { type: "string" },
        vars: {
          type: "object",
          additionalProperties: {
            oneOf: [{ type: "string" }, { type: "number" }, { type: "boolean" }],
          },
        },
        steps: {
          type: "array",
          minItems: 0,
          items: {
            oneOf: compactNestedStepSchemas,
          },
        },
      },
      additionalProperties: false,
    },
    {
      title: "Site scraping config",
      required: ["id", "name", "categoryUrl", "provider", "pipeline", "mapping"],
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        categoryUrl: { type: "string", format: "uri" },
        provider: {
          type: "object",
          required: ["type"],
          properties: {
            type: {
              type: "string",
              enum: ["algolia-category"],
            },
            applicationId: { type: "string" },
            apiKey: { type: "string" },
            indexName: { type: "string" },
            facetFilters: {
              type: "array",
              items: { type: "string" },
            },
            hitsPerPage: { type: "number" },
          },
          additionalProperties: true,
        },
        pipeline: {
          type: "object",
          required: ["steps", "output"],
          properties: {
            steps: {
              type: "array",
              items: { type: "string" },
            },
            output: {
              type: "object",
              properties: {
                directory: { type: "string" },
                format: { type: "string" },
                filenameTemplate: { type: "string" },
              },
              additionalProperties: true,
            },
          },
          additionalProperties: true,
        },
        mapping: {
          type: "object",
          additionalProperties: {
            oneOf: [
              { type: "string" },
              {
                type: "array",
                items: { type: "string" },
              },
            ],
          },
        },
        transforms: {
          type: "object",
          additionalProperties: true,
        },
      },
      additionalProperties: false,
    },
  ],
} as const

export const flowJsonSnippets = [
  {
    label: "compact-workflow-template",
    insertText: `{
  "vars": {},
  "steps": []
}`,
    documentation: "Plantilla compacta base. Centinela asigna automaticamente id, name y out.",
    context: "root",
  },
  {
    label: "step-template",
    insertText: `{
  "$1": "$2"
}`,
    documentation: "Plantilla base de un step compacto.",
    context: "steps",
  },
  {
    label: "step-template",
    insertText: `{
  "$1": "$2"
}`,
    documentation: "Plantilla base de un step compacto para bloques \`do\`.",
    context: "do",
  },
  {
    label: "site-template",
    insertText: `{
  "id": "$1",
  "name": "$2",
  "categoryUrl": "$3",
  "provider": {
    "type": "algolia-category",
    "applicationId": "",
    "apiKey": "",
    "indexName": "",
    "facetFilters": [],
    "hitsPerPage": 100
  },
  "pipeline": {
    "steps": [],
    "output": {
      "directory": "artifacts",
      "format": "json",
      "filenameTemplate": "{id}-{date}.json"
    }
  },
  "mapping": {},
  "transforms": {}
}`,
    documentation: "Plantilla base para configuraciones de scraping por sitio.",
    context: "root",
  },
  {
    label: "step-open",
    insertText: `{
  "open": "$1",
  "wait": "domcontentloaded",
  "timeout": 30000
}`,
    documentation: "Paso para abrir una URL.",
    context: "steps",
  },
  {
    label: "step-wait",
    insertText: `{
  "wait": 1000
}`,
    documentation: "Paso de espera corta.",
    context: "steps",
  },
  {
    label: "step-select",
    insertText: `{
  "select": "$1",
  "value": "$2",
  "timeout": 20000
}`,
    documentation: "Paso para seleccionar un valor.",
    context: "steps",
  },
  {
    label: "step-type",
    insertText: `{
  "type": "$1",
  "value": "$2",
  "timeout": 20000
}`,
    documentation: "Paso para escribir en un selector.",
    context: "steps",
  },
  {
    label: "step-click",
    insertText: `{
  "click": "$1",
  "wait": "domcontentloaded"
}`,
    documentation: "Paso para hacer click con espera.",
    context: "steps",
  },
  {
    label: "step-download",
    insertText: `{
  "download": "pdf",
  "trigger": "$1",
  "file": "$2",
  "actionTimeout": 20000,
  "timeout": 30000
}`,
    documentation: "Paso para descargar un archivo.",
    context: "steps",
  },
  {
    label: "step-make",
    insertText: `{
  "make": "$1",
  "from": "template",
  "template": "$2",
  "param": "$3",
  "values": []
}`,
    documentation: "Construye una lista de valores o URLs desde una plantilla.",
    context: "steps",
  },
  {
    label: "step-resource",
    insertText: `{
  "make": "$1",
  "from": "resource",
  "resource": {
    "id": "$2"
  }
}`,
    documentation: "Carga plantilla, parametro y valores desde un recurso template reutilizable.",
    context: "steps",
  },
  {
    label: "resource-reference",
    insertText: `{
  "from": "resource",
  "resource": {
    "id": "$1"
  }
}`,
    documentation: "Referencia minima a un recurso para pegar dentro de un step.",
    context: "steps",
  },
  {
    label: "step-each",
    insertText: `{
  "each": "$1",
  "as": "$2",
  "index": "$3",
  "do": [
    {
      "open": "{{$2}}",
      "wait": "domcontentloaded"
    }
  ]
}`,
    documentation: "Itera una coleccion y ejecuta pasos anidados en `do`.",
    context: "steps",
  },
  {
    label: "step-extract",
    insertText: `{
  "extract": "$1",
  "mode": "append",
  "onError": "partial",
  "fields": {
    "$2": "$3"
  }
}`,
    documentation: "Extrae datos del DOM usando `fields`.",
    context: "steps",
  },
  {
    label: "step-export",
    insertText: `{
  "export": "$1",
  "as": "xlsx",
  "file": "$2",
  "out": "$3"
}`,
    documentation: "Exporta una variable a archivo.",
    context: "steps",
  },
  {
    label: "export-persisted",
    insertText: `{
  "export": "$1",
  "as": "xlsx",
  "file": "$2",
  "out": "$3",
  "options": {
    "persist": {
      "enabled": true,
      "compareBy": ["$4"]
    },
    "download": {
      "source": "database"
    }
  }
}`,
    documentation: "Persistencia en BD con descarga reconstruida desde database.",
    context: "steps",
  },
  {
    label: "export-persisted-diff",
    insertText: `{
  "export": "$1",
  "as": "xlsx",
  "file": "$2",
  "out": "$3",
  "options": {
    "persist": {
      "enabled": true,
      "compareBy": ["$4"]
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
}`,
    documentation: "Export avanzado con diff visual, descarga desde BD y limpieza del archivo fisico.",
    context: "steps",
  },
  {
    label: "export-options",
    insertText: `"options": {
  "persist": {
    "enabled": true,
    "compareBy": ["$1"]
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
}`,
    documentation: "Bloque completo de opciones avanzadas para el nodo export.",
    context: "export-options",
  },
  {
    label: "export-persist",
    insertText: `"persist": {
  "enabled": true,
  "compareBy": ["$1"]
}`,
    documentation: "Activa persistencia y define las columnas clave para diff.",
    context: "export-options",
  },
  {
    label: "export-download",
    insertText: `"download": {
  "source": "database"
}`,
    documentation: "Controla si la descarga sale del archivo o se reconstruye desde BD.",
    context: "export-options",
  },
  {
    label: "export-cleanup",
    insertText: `"cleanup": {
  "deleteFileAfterRun": "when_persisted_or_emailed"
}`,
    documentation: "Limpieza del archivo fisico al final del run.",
    context: "export-options",
  },
  {
    label: "export-diff",
    insertText: `"diff": {
  "enabled": true,
  "statusColumn": "Estado registro",
  "highlightUpdatedCells": true
}`,
    documentation: "Activa columna de estado y resaltado visual de celdas actualizadas.",
    context: "export-options",
  },
  {
    label: "persist-enabled",
    insertText: `"enabled": true`,
    documentation: "Activa persistencia de filas exportadas en la base de datos.",
    context: "export-persist",
  },
  {
    label: "persist-compare-by",
    insertText: `"compareBy": ["$1"]`,
    documentation: "Define la identidad logica del registro, por ejemplo `Radicado`.",
    context: "export-persist",
  },
  {
    label: "download-source-database",
    insertText: `"source": "database"`,
    documentation: "Descarga reconstruida desde la ultima version persistida.",
    context: "export-download",
  },
  {
    label: "download-source-file",
    insertText: `"source": "file"`,
    documentation: "Descarga tradicional desde el archivo fisico del run.",
    context: "export-download",
  },
  {
    label: "cleanup-never",
    insertText: `"deleteFileAfterRun": "never"`,
    documentation: "Nunca elimina el archivo fisico.",
    context: "export-cleanup",
  },
  {
    label: "cleanup-when-persisted-or-emailed",
    insertText: `"deleteFileAfterRun": "when_persisted_or_emailed"`,
    documentation: "Borra el archivo si fue persistido o adjuntado con exito.",
    context: "export-cleanup",
  },
  {
    label: "diff-enabled",
    insertText: `"enabled": true`,
    documentation: "Activa clasificacion Nuevo, Actualizado e Igual.",
    context: "export-diff",
  },
  {
    label: "diff-status-column",
    insertText: `"statusColumn": "Estado registro"`,
    documentation: "Nombre de la primera columna de estado para el Excel reconstruido.",
    context: "export-diff",
  },
  {
    label: "diff-highlight-updated-cells",
    insertText: `"highlightUpdatedCells": true`,
    documentation: "Resalta solo las celdas modificadas cuando una fila cambia.",
    context: "export-diff",
  },
  {
    label: "step-email-basic",
    insertText: `{
  "email": {
    "to": ["$1"],
    "subject": "$2",
    "text": "$3",
    "attachments": {
      "exports": "none",
      "paths": []
    },
    "retryAttempts": 0,
    "onError": "continue"
  }
}`,
    documentation: "Envia un correo simple usando la configuracion SMTP global.",
    context: "steps",
  },
  {
    label: "step-email-report",
    insertText: `{
  "email": {
    "subject": "Reporte {{__runId}}",
    "text": "El flujo finalizo correctamente.",
    "html": "<p>El flujo finalizo correctamente.</p>",
    "attachments": {
      "exports": "all",
      "paths": []
    },
    "retryAttempts": 2,
    "onError": "continue"
  }
}`,
    documentation: "Envia un reporte con todos los exports generados sin detener el flow si el correo falla.",
    context: "steps",
  },
  {
    label: "step-email-with-resource",
    insertText: `{
  "email": {
    "toResourceIds": ["$1"],
    "subject": "$2",
    "text": "$3",
    "attachments": {
      "exports": "last",
      "paths": []
    },
    "retryAttempts": 1,
    "onError": "continue"
  }
}`,
    documentation: "Usa un recurso tipo email para resolver destinatarios por grupo.",
    context: "steps",
  },
  {
    label: "email-node",
    insertText: `"email": {
  "toResourceIds": ["$1"],
  "subject": "$2",
  "text": "$3",
  "attachments": {
    "exports": "last",
    "paths": []
  },
  "retryAttempts": 1,
  "onError": "continue"
}`,
    documentation: "Nodo email listo para pegar dentro de un step.",
    context: "steps",
  },
  {
    label: "email-to-resource-ids",
    insertText: `"toResourceIds": ["$1"]`,
    documentation: "Lista de recursos tipo email autorizados para el grupo del flujo.",
    context: "email",
  },
  {
    label: "email-to",
    insertText: `"to": ["$1"]`,
    documentation: "Destinatarios manuales del correo.",
    context: "email",
  },
  {
    label: "email-cc",
    insertText: `"cc": ["$1"]`,
    documentation: "Destinatarios en copia.",
    context: "email",
  },
  {
    label: "email-bcc",
    insertText: `"bcc": ["$1"]`,
    documentation: "Destinatarios en copia oculta.",
    context: "email",
  },
  {
    label: "email-subject",
    insertText: `"subject": "Reporte {{__runId}}"`,
    documentation: "Asunto del correo con soporte de interpolacion.",
    context: "email",
  },
  {
    label: "email-text",
    insertText: `"text": "El proceso finalizo correctamente."`,
    documentation: "Cuerpo en texto plano.",
    context: "email",
  },
  {
    label: "email-html",
    insertText: `"html": "<p>El proceso finalizo correctamente.</p>"`,
    documentation: "Cuerpo HTML del correo.",
    context: "email",
  },
  {
    label: "email-attachments",
    insertText: `"attachments": {
  "exports": "last",
  "paths": []
}`,
    documentation: "Configura adjuntos automáticos y rutas explicitas.",
    context: "email",
  },
  {
    label: "email-retry-attempts",
    insertText: `"retryAttempts": $1`,
    documentation: "Cantidad de reintentos automáticos antes de fallar.",
    context: "email",
  },
  {
    label: "email-on-error-fail",
    insertText: `"onError": "fail"`,
    documentation: "Falla el flow si el correo no se logra enviar.",
    context: "email",
  },
  {
    label: "email-on-error-continue",
    insertText: `"onError": "continue"`,
    documentation: "Continua el flow aunque el correo falle.",
    context: "email",
  },
  {
    label: "email-attachments-last",
    insertText: `"exports": "last"`,
    documentation: "Adjunta solo el ultimo export generado.",
    context: "email-attachments",
  },
  {
    label: "email-attachments-all",
    insertText: `"exports": "all"`,
    documentation: "Adjunta todos los exports generados.",
    context: "email-attachments",
  },
  {
    label: "email-attachments-none",
    insertText: `"exports": "none"`,
    documentation: "No adjunta exports automaticamente.",
    context: "email-attachments",
  },
  {
    label: "email-attachments-paths",
    insertText: `"paths": ["$1"]`,
    documentation: "Adjuntos explicitos usando variables o rutas permitidas.",
    context: "email-attachments",
  },
  {
    label: "do-open",
    insertText: `{
  "open": "$1",
  "wait": "domcontentloaded",
  "timeout": 30000
}`,
    documentation: "Paso anidado para `do`.",
    context: "do",
  },
  {
    label: "do-extract",
    insertText: `{
  "extract": "$1",
  "mode": "append",
  "onError": "partial",
  "fields": {
    "$2": "$3"
  }
}`,
    documentation: "Extraccion anidada dentro de `do`.",
    context: "do",
  },
  {
    label: "do-click",
    insertText: `{
  "click": "$1",
  "wait": "domcontentloaded"
}`,
    documentation: "Click anidado dentro de `do`.",
    context: "do",
  },
  {
    label: "do-email",
    insertText: `{
  "email": {
    "toResourceIds": ["$1"],
    "subject": "Reporte {{__runId}}",
    "text": "$2",
    "attachments": {
      "exports": "last",
      "paths": []
    },
    "retryAttempts": 1,
    "onError": "continue"
  }
}`,
    documentation: "Correo anidado para loops o notificaciones por item.",
    context: "do",
  },
  {
    label: "field-selector",
    insertText: `"\${1:nombreCampo}": "$2"`,
    documentation: "Campo simple: nombre -> selector CSS.",
    context: "fields",
  },
  {
    label: "field-object",
    insertText: `"\${1:nombreCampo}": {
  "selector": "$2",
  "default": "$3",
  "pipe": ["trim"]
}`,
    documentation: "Campo avanzado con selector, default y pipe.",
    context: "fields",
  },
  {
    label: "pipe-trim",
    insertText: `"trim"`,
    documentation: "Transformacion trim.",
    context: "pipe",
  },
  {
    label: "pipe-removeWhitespace",
    insertText: `"removeWhitespace"`,
    documentation: "Transformacion removeWhitespace.",
    context: "pipe",
  },
  {
    label: "pipe-normalizeSpaces",
    insertText: `"normalizeSpaces"`,
    documentation: "Transformacion normalizeSpaces.",
    context: "pipe",
  },
  {
    label: "pipe-removeHtml",
    insertText: `"removeHtml"`,
    documentation: "Transformacion removeHtml.",
    context: "pipe",
  },
] as const
