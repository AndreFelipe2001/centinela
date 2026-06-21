type FlowConfigSeed = {
  id: string
  name: string
  type: string
  status: string
}

export function createSampleFlowConfig(flow: FlowConfigSeed) {
  return {
    flow: {
      id: flow.id,
      name: flow.name,
      type: flow.type,
      group: "",
      enabled: flow.status === "Activo",
    },
    input: {
      source: "api|database|file|manual",
      connection: {
        type: "oracle|postgres|mysql|mssql|rest",
        host: "",
        port: "",
        database: "",
        schema: "",
      },
    },
    steps: [
      { name: "validar_entrada", action: "validate", rules: [] },
      { name: "transformar_datos", action: "transform", mapping: {} },
      { name: "publicar_resultado", action: "output", target: "log" },
    ],
    retryPolicy: { attempts: 3, delaySeconds: 30 },
    notifications: { onSuccess: false, onError: true, recipients: [] },
  }
}
