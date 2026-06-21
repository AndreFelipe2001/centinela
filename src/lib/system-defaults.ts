export type Permiso = {
  id: string
  label: string
  desc: string
}

export const ALL_PERMISOS: Permiso[] = [
  { id: "grupos.ver", label: "Ver grupo", desc: "Visualizar el grupo en listados" },
  { id: "grupos.editar", label: "Editar grupo", desc: "Modificar nombre y descripcion del grupo" },
  { id: "flujos.ver", label: "Ver flujos", desc: "Visualizar flujos del grupo" },
  { id: "flujos.crear", label: "Crear flujos", desc: "Crear nuevos flujos en el grupo" },
  { id: "flujos.editar", label: "Editar flujos", desc: "Modificar configuracion de flujos" },
  { id: "flujos.eliminar", label: "Eliminar flujos", desc: "Eliminar flujos del grupo" },
  { id: "flujos.ejecutar", label: "Ejecutar flujos", desc: "Ejecutar pruebas y ejecuciones" },
  { id: "tareas.ver", label: "Ver tareas", desc: "Visualizar tareas del grupo" },
  { id: "tareas.crear", label: "Crear tareas", desc: "Programar nuevas tareas" },
  { id: "tareas.editar", label: "Editar tareas", desc: "Modificar tareas existentes" },
  { id: "tareas.eliminar", label: "Eliminar tareas", desc: "Eliminar tareas programadas" },
  { id: "ejecuciones.ver", label: "Ver ejecuciones", desc: "Consultar historial de ejecuciones" },
  { id: "ejecuciones.limpiar", label: "Limpiar ejecuciones", desc: "Borrar historial de ejecuciones" },
  { id: "recursos.ver", label: "Ver recursos", desc: "Visualizar listas de recursos" },
  { id: "recursos.editar", label: "Editar recursos", desc: "Crear, modificar y eliminar recursos" },

  { id: "sistema.usuarios", label: "Administrar usuarios", desc: "Crear, editar y eliminar usuarios" },
  { id: "sistema.perfiles", label: "Administrar perfiles", desc: "Crear, editar y eliminar perfiles" },
  { id: "sistema.asignaciones", label: "Administrar asignaciones", desc: "Asignar usuarios a grupos con perfiles" },

  { id: "admin.settings", label: "Configuracion general", desc: "Modificar configuracion global del sistema" },
]

export const DEFAULT_IDS = {
  adminPerfil: "00000000-0000-0000-0000-000000000001",
  operadorPerfil: "00000000-0000-0000-0000-000000000002",
  consultorPerfil: "00000000-0000-0000-0000-000000000003",
  adminUser: "10000000-0000-0000-0000-000000000001",
  sistemasGroup: "20000000-0000-0000-0000-000000000001",
  basesDatosGroup: "20000000-0000-0000-0000-000000000002",
} as const

export const DEFAULT_PROFILES = [
  {
    id: DEFAULT_IDS.adminPerfil,
    nombre: "Administrador",
    permisos: ALL_PERMISOS.map((permiso) => permiso.id),
  },
  {
    id: DEFAULT_IDS.operadorPerfil,
    nombre: "Operador",
    permisos: [
      "grupos.ver",
      "flujos.ver",
      "flujos.crear",
      "flujos.ejecutar",
      "tareas.ver",
      "tareas.crear",
      "tareas.editar",
      "ejecuciones.ver",
    ],
  },
  {
    id: DEFAULT_IDS.consultorPerfil,
    nombre: "Consultor",
    permisos: ["grupos.ver", "flujos.ver", "ejecuciones.ver"],
  },
] as const

export const DEFAULT_GROUPS = [
  {
    id: DEFAULT_IDS.sistemasGroup,
    name: "Sistemas de Informacion",
    description: "Flujos asociados a aplicativos institucionales.",
  },
  {
    id: DEFAULT_IDS.basesDatosGroup,
    name: "Bases de Datos",
    description: "Procesos de validacion, respaldo y sincronizacion.",
  },
] as const
