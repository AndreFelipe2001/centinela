export type ResourceTypeDef = {
  id: string
  label: string
  hasTemplateUrl: boolean
  hasParam: boolean
  valuePlaceholder: string
}

export const RESOURCE_TYPES: ResourceTypeDef[] = [
  {
    id: "email",
    label: "Correo electronico",
    hasTemplateUrl: false,
    hasParam: false,
    valuePlaceholder: "Ingresa un correo por linea",
  },
  {
    id: "template",
    label: "Plantilla URL",
    hasTemplateUrl: true,
    hasParam: true,
    valuePlaceholder: "Ingresa un valor por linea",
  },
]

export function getResourceType(id: string): ResourceTypeDef | undefined {
  return RESOURCE_TYPES.find((t) => t.id === id)
}
