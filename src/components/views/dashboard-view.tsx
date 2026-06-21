"use client"

import { BadgeStatus } from "@/components/badge-status"
import { Panel } from "@/components/panel"
import { SectionHeader } from "@/components/section-header"
import { StatCard } from "@/components/stat-card"
import { useAsignaciones, useFlows, useGroups, useLogs, usePerfiles, useTasks } from "@/hooks/queries"
import { gruposConPermiso, tienePermisoGlobal } from "@/lib/permissions"
import { useStore } from "@/lib/store"

export function DashboardView() {
  const { currentUserId } = useStore()
  const { data: groups = [] } = useGroups()
  const { data: flows = [] } = useFlows()
  const { data: tasks = [] } = useTasks()
  const { data: logs = [] } = useLogs()
  const { data: asignaciones = [] } = useAsignaciones()
  const { data: perfiles = [] } = usePerfiles()

  const grupoIds = gruposConPermiso(groups, asignaciones, perfiles, currentUserId ?? "", "grupos.ver").map((group) => group.id)
  const gruposVisibles = grupoIds.length
  const flowsVisibles = flows.filter((flow) => grupoIds.includes(flow.groupId)).length
  const tasksVisibles = tasks.filter((task) => {
    const flow = flows.find((item) => item.id === task.flowId)
    return flow && grupoIds.includes(flow.groupId)
  }).length
  const logsVisibles = tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", "ejecuciones.ver") ? logs.length : 0

  const recentFlows = flows.filter((flow) => grupoIds.includes(flow.groupId)).slice(-5).reverse()
  const upcomingTasks = tasks
    .filter((task) => {
      const flow = flows.find((item) => item.id === task.flowId)
      return flow && grupoIds.includes(flow.groupId)
    })
    .slice(0, 5)
  const recentLogs = tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", "ejecuciones.ver")
    ? logs.slice().reverse().slice(0, 5)
    : []

  return (
    <>
      <div className="mb-3 grid grid-cols-4 gap-3 max-xl:grid-cols-2 max-sm:grid-cols-1">
        <StatCard label="Grupos" value={gruposVisibles} description="Areas o compartimentos" />
        <StatCard label="Flujos" value={flowsVisibles} description="Automatizaciones creadas" />
        <StatCard label="Tareas" value={tasksVisibles} description="Programaciones activas y pausadas" />
        <StatCard label="Ejecuciones" value={logsVisibles} description="Historial disponible" />
      </div>

      <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
        <Panel compact>
          <SectionHeader title="Flujos recientes" description="Ultimos registros creados o configurados." />
          <table className="w-full min-w-[400px] border-collapse text-sm">
            <thead>
              <tr className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-2.5 py-2.5 text-left">Flujo</th>
                <th className="px-2.5 py-2.5 text-left">Grupo</th>
                <th className="px-2.5 py-2.5 text-left">Tipo</th>
                <th className="px-2.5 py-2.5 text-left">Estado</th>
              </tr>
            </thead>
            <tbody>
              {recentFlows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-2.5 py-4 text-center text-muted-foreground">No hay flujos recientes.</td>
                </tr>
              ) : recentFlows.map((flow) => (
                <tr key={flow.id} className="border-b border-border transition-colors hover:bg-secondary/50">
                  <td className="px-2.5 py-2.5 font-extrabold text-foreground">{flow.name}</td>
                  <td className="px-2.5 py-2.5 text-muted-foreground">{flow.type}</td>
                  <td className="px-2.5 py-2.5 text-muted-foreground">{flow.type}</td>
                  <td className="px-2.5 py-2.5">
                    <BadgeStatus variant={flow.status === "Activo" ? "green" : flow.status === "Pausado" ? "orange" : "gray"}>{flow.status}</BadgeStatus>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel compact>
          <SectionHeader title="Proximas tareas" description="Vista rapida de la agenda operativa." />
          <table className="w-full min-w-[400px] border-collapse text-sm">
            <thead>
              <tr className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-2.5 py-2.5 text-left">Flujo</th>
                <th className="px-2.5 py-2.5 text-left">Programacion</th>
                <th className="px-2.5 py-2.5 text-left">Estado</th>
              </tr>
            </thead>
            <tbody>
              {upcomingTasks.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-2.5 py-4 text-center text-muted-foreground">No hay proximas tareas.</td>
                </tr>
              ) : upcomingTasks.map((task) => {
                const flow = flows.find((item) => item.id === task.flowId)

                return (
                  <tr key={task.id} className="border-b border-border transition-colors hover:bg-secondary/50">
                    <td className="px-2.5 py-2.5 font-extrabold text-foreground">{flow?.name ?? "Flujo eliminado"}</td>
                    <td className="px-2.5 py-2.5 text-muted-foreground">
                      <span className="block">{task.frequency}</span>
                      <code className="mt-1 inline-block rounded bg-muted px-2 py-1 text-xs text-foreground">{task.time}</code>
                    </td>
                    <td className="px-2.5 py-2.5">
                      <BadgeStatus variant={task.status === "Activa" ? "green" : "gray"}>{task.status}</BadgeStatus>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Panel>

        <Panel compact className="col-span-full">
          <SectionHeader title="Actividad reciente" description="Seguimiento de pruebas y ejecuciones realizadas." />
          <table className="w-full min-w-[620px] border-collapse text-sm">
            <thead>
              <tr className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-2.5 py-2.5 text-left">Flujo</th>
                <th className="px-2.5 py-2.5 text-left">Resultado</th>
                <th className="px-2.5 py-2.5 text-left">Modo</th>
                <th className="px-2.5 py-2.5 text-left">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {recentLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-2.5 py-4 text-center text-muted-foreground">No hay actividad reciente.</td>
                </tr>
              ) : recentLogs.map((log) => (
                <tr key={log.id} className="border-b border-border transition-colors hover:bg-secondary/50">
                  <td className="px-2.5 py-2.5">
                    <span className="font-extrabold text-foreground">{log.flowName}</span>
                    <span className="block text-xs text-muted-foreground">{log.message}</span>
                  </td>
                  <td className="px-2.5 py-2.5">
                    <BadgeStatus variant={log.result === "Exitoso" ? "green" : "red"}>{log.result}</BadgeStatus>
                  </td>
                  <td className="px-2.5 py-2.5 text-muted-foreground">{log.mode}</td>
                  <td className="px-2.5 py-2.5 text-muted-foreground">{log.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </>
  )
}
