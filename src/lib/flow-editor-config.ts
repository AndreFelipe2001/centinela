const waitUntilEnum = ["domcontentloaded", "load", "networkidle"] as const
const onErrorEnum = ["partial", "skip", "fail"] as const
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
      wait: { type: "string", enum: [...waitUntilEnum] },
      timeout: { type: "number" },
    },
    additionalProperties: false,
  },
  {
    title: "wait-step",
    type: "object",
    required: ["wait"],
    properties: {
      wait: {
        oneOf: [{ type: "number" }, { type: "string", enum: [...waitUntilEnum] }],
      },
      timeout: { type: "number" },
    },
    additionalProperties: false,
  },
  {
    title: "select-step",
    type: "object",
    required: ["select", "value"],
    properties: {
      select: { type: "string" },
      value: { type: "string" },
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
      timeout: { type: "number" },
      clearFirst: { type: "boolean" },
      pressEnter: { type: "boolean" },
      delay: { type: "number" },
    },
    additionalProperties: false,
  },
  {
    title: "click-step",
    type: "object",
    required: ["click"],
    properties: {
      click: { type: "string" },
      wait: { type: "string", enum: [...waitUntilEnum] },
      timeout: { type: "number" },
      scrollIntoView: { type: "boolean" },
    },
    additionalProperties: false,
  },
  {
    title: "download-step",
    type: "object",
    required: ["download", "trigger", "file"],
    properties: {
      download: { type: "string", enum: ["pdf", "xlsx", "csv", "json"] },
      trigger: { type: "string" },
      file: { type: "string" },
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
      mode: { type: "string", enum: ["append", "replace", "single"] },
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
      as: { type: "string", enum: ["xlsx", "json", "csv"] },
      file: { type: "string" },
      out: { type: "string" },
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
