"use client"

import { useCallback, useRef, useState } from "react"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { DataTable } from "@/components/data-table"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { PaginationBar } from "@/components/pagination-bar"
import { Panel } from "@/components/panel"
import { SearchInput } from "@/components/search-input"
import { SectionHeader } from "@/components/section-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useAsignaciones, useCreateResource, useDeleteResource, useGroups, usePerfiles, useResourcesPaginated, useUpdateResource } from "@/hooks/queries"
import { tienePermisoGlobal } from "@/lib/permissions"
import { RESOURCE_TYPES, getResourceType } from "@/lib/resource-types"
import { useStore } from "@/lib/store"
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination"
import type { Resource } from "@/lib/store"

export function ResourcesView() {
  const { currentUserId } = useStore()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [search, setSearch] = useState("")
  const { data: paginated, isLoading } = useResourcesPaginated(page, pageSize, search)
  const { data: asignaciones = [] } = useAsignaciones()
  const { data: perfiles = [] } = usePerfiles()
  const { data: groups = [] } = useGroups()
  const createResource = useCreateResource()
  const updateResource = useUpdateResource()
  const deleteResource = useDeleteResource()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const resources = paginated?.data ?? []
  const total = paginated?.total ?? 0
  const totalPages = paginated?.totalPages ?? 0

  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [resourceToDelete, setResourceToDelete] = useState<Resource | null>(null)

  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [type, setType] = useState("email")
  const [templateUrl, setTemplateUrl] = useState("")
  const [param, setParam] = useState("")
  const [values, setValues] = useState<string[]>([])
  const [valuesPreview, setValuesPreview] = useState<string[]>([])
  const [manualText, setManualText] = useState("")
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([])

  const selectedType = getResourceType(type)
  const canManage = tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", "recursos.editar")

  const openCreate = useCallback(() => {
    setEditId(null)
    setName("")
    setDescription("")
    setType("email")
    setTemplateUrl("")
    setParam("")
    setValues([])
    setValuesPreview([])
    setManualText("")
    setSelectedGroupIds([])
    setModalOpen(true)
  }, [])

  const openEdit = useCallback((r: Resource) => {
    setEditId(r.id)
    setName(r.name)
    setDescription(r.description)
    setType(r.type)
    setTemplateUrl(r.templateUrl ?? "")
    setParam(r.param ?? "")
    setValues(r.values)
    setValuesPreview(r.values.slice(0, 20))
    setManualText(r.values.join("\n"))
    setSelectedGroupIds(r.groupIds ?? [])
    setModalOpen(true)
  }, [])

  const parseFile = useCallback(async (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase()

    let parsed: string[] = []

    if (ext === "csv") {
      const text = await file.text()
      const lines = text.split(/\r?\n/).filter(Boolean)
      parsed = lines.map((line) => line.split(",")[0].trim()).filter(Boolean)
    } else if (ext === "xlsx" || ext === "xls") {
      const XLSX = await import("xlsx")
      const buffer = await file.arrayBuffer()
      const workbook = XLSX.read(buffer, { type: "array" })
      const sheet = workbook.Sheets[workbook.SheetNames[0]]
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { header: 1 })
      parsed = rows
        .map((row) => {
          const first = Object.values(row)[0]
          return first != null ? String(first).trim() : ""
        })
        .filter(Boolean)
    }

    setValues(parsed)
    setValuesPreview(parsed.slice(0, 20))
    setManualText(parsed.join("\n"))
  }, [])

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (file) parseFile(file)
      if (fileInputRef.current) fileInputRef.current.value = ""
    },
    [parseFile],
  )

  const toggleGroup = useCallback((groupId: string) => {
    setSelectedGroupIds((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId],
    )
  }, [])

  const saveResource = useCallback(() => {
    if (!name.trim()) return
    if (!canManage) return

    const payload = {
      name: name.trim(),
      description: description.trim(),
      type,
      templateUrl: type === "template" ? templateUrl : undefined,
      param: type === "template" ? param : undefined,
      values,
      groupIds: selectedGroupIds,
    }

    if (editId) {
      updateResource.mutate({ id: editId, ...payload })
    } else {
      createResource.mutate(payload)
    }

    setModalOpen(false)
  }, [name, description, type, templateUrl, param, values, selectedGroupIds, editId, canManage, createResource, updateResource])

  const deleteResourceAction = useCallback(() => {
    if (!canManage || !resourceToDelete) return
    deleteResource.mutate(resourceToDelete.id)
    setResourceToDelete(null)
  }, [canManage, deleteResource, resourceToDelete])

  const handleSearch = useCallback((value: string) => {
    setSearch(value)
    setPage(1)
  }, [])

  return (
    <Panel>
      <SectionHeader
        title="Recursos"
        description="Listas de valores reutilizables (correos, plantillas URL, etc.)."
        action={canManage && <Button size="sm" onClick={openCreate}>Nuevo recurso</Button>}
      />

      <div className="mb-3">
        <SearchInput value={search} onChange={handleSearch} placeholder="Buscar por nombre, tipo..." />
      </div>

      <DataTable
        columns={[
          {
            key: "name",
            header: "Nombre",
            cell: (r: Resource) => <span className="font-bold text-foreground">{r.name}</span>,
          },
          {
            key: "type",
            header: "Tipo",
            cell: (r: Resource) => {
              const t = getResourceType(r.type)
              return t?.label ?? r.type
            },
          },
          {
            key: "groups",
            header: "Grupos",
            cell: (r: Resource) => {
              const names = (r.groupIds ?? [])
                .map((gid) => groups.find((g) => g.id === gid)?.name)
                .filter(Boolean)
              return names.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {names.map((n) => (
                    <span key={n} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                      {n}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">Sin grupo</span>
              )
            },
          },
          {
            key: "count",
            header: "Valores",
            cell: (r: Resource) => `${r.values.length} valor(es)`,
          },
          {
            key: "createdAt",
            header: "Creado",
            cell: (r: Resource) => new Date(r.createdAt).toLocaleDateString(),
          },
          {
            key: "actions",
            header: "Acciones",
            className: "w-1",
            cell: (r: Resource) =>
              canManage ? (
                <div className="flex gap-2">
                  <Button variant="outline" size="xs" onClick={() => openEdit(r)}>Editar</Button>
                  <Button
                    variant="outline"
                    size="xs"
                    className="border-destructive/30 text-destructive hover:bg-destructive/10"
                    onClick={() => setResourceToDelete(r)}
                  >
                    Eliminar
                  </Button>
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">Sin acceso</span>
              ),
          },
        ]}
        data={resources}
        emptyMessage={isLoading ? "Cargando..." : "No hay recursos registrados."}
        minWidth="720px"
      />

      <PaginationBar
        page={page}
        totalPages={totalPages}
        total={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(s) => { setPageSize(s); setPage(1) }}
      />

      <ModalWrapper
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editId ? "Editar recurso" : "Nuevo recurso"}
        size="default"
      >
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="res-name">Nombre</Label>
            <Input id="res-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Correos contraloria" />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="res-desc">Descripcion</Label>
            <Input id="res-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Opcional" />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="res-type">Tipo</Label>
            <select
              id="res-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="h-8 rounded-2xl border border-transparent bg-input/50 px-2.5 text-sm transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              {RESOURCE_TYPES.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>

          {selectedType?.hasTemplateUrl && (
            <div className="grid gap-1.5">
              <Label htmlFor="res-tpl">URL plantilla</Label>
              <Input
                id="res-tpl"
                value={templateUrl}
                onChange={(e) => setTemplateUrl(e.target.value)}
                placeholder="https://ejemplo.com/?q={{param}}"
              />
            </div>
          )}
          {selectedType?.hasParam && (
            <div className="grid gap-1.5">
              <Label htmlFor="res-param">Nombre del parametro</Label>
              <Input id="res-param" value={param} onChange={(e) => setParam(e.target.value)} placeholder="guid" />
            </div>
          )}

          <div className="grid gap-1.5">
            <Label>Grupos asignados</Label>
            <div className="max-h-40 overflow-y-auto rounded-xl border border-border bg-muted/30 p-2">
              {groups.length === 0 ? (
                <p className="p-2 text-sm text-muted-foreground">No hay grupos disponibles</p>
              ) : (
                groups.map((g) => {
                  const checked = selectedGroupIds.includes(g.id)
                  return (
                    <label
                      key={g.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleGroup(g.id)}
                        className="size-4 accent-primary"
                      />
                      <span>{g.name}</span>
                    </label>
                  )
                })
              )}
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label>Valores</Label>
            <Textarea
              value={manualText}
              onChange={(e) => {
                const lines = e.target.value.split("\n").map((l) => l.trim()).filter(Boolean)
                setManualText(e.target.value)
                setValues(lines)
                setValuesPreview(lines.slice(0, 20))
              }}
              placeholder={selectedType?.valuePlaceholder ?? "Ingresa un valor por linea"}
              className="min-h-24"
            />
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">O carga un archivo CSV o Excel (primera columna):</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileChange}
                className="text-xs file:mr-2 file:cursor-pointer file:rounded-xl file:border-0 file:bg-primary/10 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-primary hover:file:bg-primary/20"
              />
            </div>
          </div>

          {valuesPreview.length > 0 && (
            <div className="rounded-xl border border-border bg-muted p-3">
              <strong className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Vista previa ({values.length} valor(es))
              </strong>
              <div className="max-h-32 overflow-y-auto">
                {valuesPreview.map((v, i) => (
                  <div key={i} className="truncate py-0.5 text-sm font-mono text-foreground">
                    {v}
                  </div>
                ))}
                {values.length > 20 && (
                  <div className="pt-1 text-xs text-muted-foreground">... y {values.length - 20} mas</div>
                )}
              </div>
            </div>
          )}

          <Button className="w-full" onClick={saveResource} disabled={!name.trim() || values.length === 0}>
            {editId ? "Guardar cambios" : "Crear recurso"}
          </Button>
        </div>
      </ModalWrapper>

      <ConfirmActionDialog
        open={resourceToDelete !== null}
        title="Eliminar recurso"
        description={
          resourceToDelete
            ? `Se eliminara el recurso "${resourceToDelete.name}" con sus ${resourceToDelete.values.length} valores. Esta accion no se puede deshacer.`
            : "Esta accion no se puede deshacer."
        }
        confirmLabel="Eliminar"
        onOpenChange={(open) => { if (!open) setResourceToDelete(null) }}
        onConfirm={deleteResourceAction}
      />
    </Panel>
  )
}
