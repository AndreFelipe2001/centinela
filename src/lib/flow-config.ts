type FlowConfigSeed = {
  id: string
  name: string
  type: string
  status: string
}

export function createSampleFlowConfig(flow: FlowConfigSeed) {
  void flow

  return {
    vars: {},
    steps: [],
  }
}
