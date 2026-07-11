"use client"

import { Copy, Pencil, Plus, Trash2, Upload } from "lucide-react"
import { useCallback, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { DataTable } from "@/components/data-table"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { PaginationBar } from "@/components/pagination-bar"
import { SearchInput } from "@/components/search-input"
import { SectionHeader } from "@/components/section-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useAsignaciones, useCreateResource, useDeleteResource, useGroups, usePerfiles, useResourcesPaginated, useUpdateResource } from "@/hooks/queries"
import { tienePermisoEnGrupo } from "@/lib/permissions"
import { RESOURCE_TYPES, getResourceType } from "@/lib/resource-types"
import { useStore } from "@/lib/store"
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination"
import type { Resource } from "@/lib/store"

function normalizeValue(input: string) {
  return input.trim().replace(/,+$/, "").trim()
}

function parseBulkValues(input: string) {
  return input
    .split(/[\r\n,;]+/)
    .map(normalizeValue)
    .filter(Boolean)
}

export function ResourcesView() {
  const { currentUserId, currentUserIsAdmin } = useStore()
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
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([])
  const [valueSearch, setValueSearch] = useState("")
  const [newValueText, setNewValueText] = useState("")
  const [bulkValueText, setBulkValueText] = useState("")
  const [editingValueIdx, setEditingValueIdx] = useState<number | null>(null)
  const [editingValueText, setEditingValueText] = useState("")

  const selectedType = getResourceType(type)
  const creatableGroups = groups.filter((group) =>
    tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", group.id, "recursos.crear", currentUserIsAdmin)
  )
  const editableGroups = groups.filter((group) =>
    tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", group.id, "recursos.editar", currentUserIsAdmin)
  )
  const canCreate = currentUserIsAdmin || creatableGroups.length > 0

  const canViewResource = useCallback((resource: Resource) => (
    currentUserIsAdmin || resource.groupIds.some((groupId) =>
      tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", groupId, "recursos.ver", currentUserIsAdmin)
    )
  ), [asignaciones, perfiles, currentUserId, currentUserIsAdmin])

  const canCopyResource = useCallback((resource: Resource) => (
    currentUserIsAdmin || resource.groupIds.some((groupId) =>
      tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", groupId, "recursos.copiar_snippet", currentUserIsAdmin)
    )
  ), [asignaciones, perfiles, currentUserId, currentUserIsAdmin])

  const canEditResource = useCallback((resource: Resource) => (
    currentUserIsAdmin || (resource.groupIds.length > 0 && resource.groupIds.every((groupId) =>
      tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", groupId, "recursos.editar", currentUserIsAdmin)
    ))
  ), [asignaciones, perfiles, currentUserId, currentUserIsAdmin])

  const canDeleteResource = useCallback((resource: Resource) => (
    currentUserIsAdmin || (resource.groupIds.length > 0 && resource.groupIds.every((groupId) =>
      tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", groupId, "recursos.eliminar", currentUserIsAdmin)
    ))
  ), [asignaciones, perfiles, currentUserId, currentUserIsAdmin])

  const openCreate = useCallback(() => {
    setEditId(null)
    setName("")
    setDescription("")
    setType("email")
    setTemplateUrl("")
    setParam("")
    setValues([])
    setSelectedGroupIds([])
    setValueSearch("")
    setNewValueText("")
    setBulkValueText("")
    setEditingValueIdx(null)
    setEditingValueText("")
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
    setSelectedGroupIds(r.groupIds ?? [])
    setValueSearch("")
    setNewValueText("")
    setBulkValueText("")
    setEditingValueIdx(null)
    setEditingValueText("")
    setModalOpen(true)
  }, [])

  const filteredValues = useMemo(() => {
    if (!valueSearch.trim()) return values
    const q = valueSearch.toLowerCase()
    return values.filter((v) => v.toLowerCase().includes(q))
  }, [values, valueSearch])

  const addValue = useCallback(() => {
    const trimmed = normalizeValue(newValueText)
    if (!trimmed) return
    setValues((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]))
    setNewValueText("")
  }, [newValueText])

  const addBulkValues = useCallback(() => {
    const parsed = parseBulkValues(bulkValueText)
    if (parsed.length === 0) return

    setValues((prev) => {
      const next = [...prev]
      const seen = new Set(prev.map((value) => value.toLowerCase()))

      for (const value of parsed) {
        const key = value.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        next.push(value)
      }

      return next
    })

    setBulkValueText("")
  }, [bulkValueText])

  const startEditValue = useCallback((idx: number) => {
    setEditingValueIdx(idx)
    setEditingValueText(values[idx])
  }, [values])

  const saveEditValue = useCallback(() => {
    if (editingValueIdx === null) return
    const trimmed = normalizeValue(editingValueText)
    if (!trimmed) {
      cancelEditValue()
      return
    }
    setValues((prev) => {
      const next = [...prev]
      next[editingValueIdx!] = trimmed
      return next
    })
    setEditingValueIdx(null)
    setEditingValueText("")
  }, [editingValueIdx, editingValueText])

  const cancelEditValue = useCallback(() => {
    setEditingValueIdx(null)
    setEditingValueText("")
  }, [])

  const deleteValue = useCallback((idx: number) => {
    setValues((prev) => prev.filter((_, i) => i !== idx))
    if (editingValueIdx === idx) cancelEditValue()
  }, [editingValueIdx, cancelEditValue])

  const handleImportFile = useCallback(async (file: File) => {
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
          return first != null ? normalizeValue(String(first)) : ""
        })
        .filter(Boolean)
    }

    setValues((prev) => {
      const next = [...prev]
      const seen = new Set(prev.map((value) => value.toLowerCase()))

      for (const value of parsed) {
        const key = value.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        next.push(value)
      }

      return next
    })
  }, [])

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (file) handleImportFile(file)
      if (fileInputRef.current) fileInputRef.current.value = ""
    },
    [handleImportFile],
  )

  const toggleGroup = useCallback((groupId: string) => {
    setSelectedGroupIds((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId],
    )
  }, [])

  const copyResourceSnippet = useCallback(async (resource: Resource) => {
    const snippet =
      resource.type === "email"
        ? JSON.stringify(
            {
              toResourceIds: [resource.id],
            },
            null,
            2
          )
        : JSON.stringify(
            {
              from: "resource",
              resource: {
                id: resource.id,
              },
            },
            null,
            2
          )

    try {
      await navigator.clipboard.writeText(snippet)
      toast.success("Snippet copiado", {
        description:
          resource.type === "email"
            ? `Los destinatarios del recurso "${resource.name}" ya estan listos para pegarse en tu nodo email.`
            : `La referencia del recurso "${resource.name}" ya esta lista para pegarse en tu flow.`,
      })
    } catch {
      toast.error("No fue posible copiar el snippet", {
        description: "Intenta nuevamente o copia la referencia manualmente.",
      })
    }
  }, [])

  const saveResource = useCallback(() => {
    if (!name.trim()) return
    if (!editId && !canCreate) return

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
  }, [name, description, type, templateUrl, param, values, selectedGroupIds, editId, canCreate, createResource, updateResource])

  const deleteResourceAction = useCallback(() => {
    if (!resourceToDelete || !canDeleteResource(resourceToDelete)) return
    deleteResource.mutate(resourceToDelete.id)
    setResourceToDelete(null)
  }, [canDeleteResource, deleteResource, resourceToDelete])

  const handleSearch = useCallback((value: string) => {
    setSearch(value)
    setPage(1)
  }, [])

  return (<>

      <SectionHeader
        title="Recursos"
        description="Listas de valores reutilizables (correos, plantillas URL, etc.)."
        action={canCreate && <Button size="sm" onClick={openCreate}>Nuevo recurso</Button>}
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
            cell: (r: Resource) => {
              const canCopy = (r.type === "template" || r.type === "email") && canCopyResource(r)
              const canEdit = canEditResource(r)
              const canDelete = canDeleteResource(r)

              if (!canCopy && !canEdit && !canDelete) {
                return <span className="text-xs text-muted-foreground">Sin acceso</span>
              }

              return (
                <div className="flex gap-2">
                  {canCopy ? (
                    <Button
                      variant="outline"
                      size="icon-xs"
                      onClick={() => copyResourceSnippet(r)}
                      title="Copiar para flow"
                      aria-label="Copiar para flow"
                    >
                      <Copy className="size-3.5" />
                    </Button>
                  ) : null}
                  {canEdit || canDelete ? (
                    <>
                      {canEdit ? (
                        <Button
                          variant="outline"
                          size="icon-xs"
                          onClick={() => openEdit(r)}
                          title="Editar recurso"
                          aria-label="Editar recurso"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                      ) : null}
                      {canDelete ? (
                        <Button
                          variant="outline"
                          size="icon-xs"
                          className="border-destructive/30 text-destructive hover:bg-destructive/10"
                          onClick={() => setResourceToDelete(r)}
                          title="Eliminar recurso"
                          aria-label="Eliminar recurso"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              )
            },
          },
        ]}
        data={resources.filter(canViewResource)}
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
                (editId ? editableGroups : creatableGroups).map((g) => {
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
            <div className="flex items-center justify-between">
              <Label>Valores ({values.length})</Label>
              <label className="flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <Upload className="size-3" />
                Importar CSV/Excel
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid gap-2 rounded-xl border border-border bg-muted/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">Pegado masivo</p>
                  <p className="text-xs text-muted-foreground">
                    Pega multiples valores separados por linea, coma o punto y coma.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={addBulkValues}
                  disabled={parseBulkValues(bulkValueText).length === 0}
                >
                  Cargar lote
                </Button>
              </div>
              <Textarea
                value={bulkValueText}
                onChange={(e) => setBulkValueText(e.target.value)}
                placeholder={"110013343066202500125001100133,\n110013343058202500135001100133,\n110013343066202500117001100133"}
                className="min-h-28 font-mono text-sm"
              />
            </div>

            <div className="flex gap-2">
              <Input
                value={newValueText}
                onChange={(e) => setNewValueText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") addValue() }}
                placeholder={selectedType?.valuePlaceholder ?? "Nuevo valor..."}
                className="h-8 text-sm"
              />
              <Button size="sm" variant="outline" onClick={addValue} disabled={!newValueText.trim()}>
                <Plus className="size-3.5" />
              </Button>
            </div>

            {values.length > 1 && (
              <div className="relative">
                <SearchInput value={valueSearch} onChange={(v) => setValueSearch(v)} placeholder="Filtrar valores..." />
              </div>
            )}

            <div className="max-h-48 overflow-y-auto rounded-xl border border-border bg-muted/30">
              {filteredValues.length === 0 ? (
                <p className="p-3 text-center text-sm text-muted-foreground">
                  {valueSearch ? "Sin resultados" : "Agrega el primer valor"}
                </p>
              ) : (
                filteredValues.map((v, i) => {
                  const realIdx = values.indexOf(v)
                  const isEditing = editingValueIdx === realIdx
                  return (
                    <div
                      key={`${realIdx}-${v}`}
                      className="group flex items-center gap-2 border-b border-border/50 px-3 py-1.5 text-sm last:border-0 hover:bg-muted/50"
                    >
                      {isEditing ? (
                        <Input
                          value={editingValueText}
                          onChange={(e) => setEditingValueText(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") saveEditValue(); if (e.key === "Escape") cancelEditValue() }}
                          className="h-7 text-sm"
                          autoFocus
                        />
                      ) : (
                        <span className="min-w-0 flex-1 truncate font-mono text-foreground">{v}</span>
                      )}
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100">
                        {isEditing ? (
                          <>
                            <Button size="icon-xs" variant="ghost" onClick={saveEditValue} aria-label="Guardar">
                              <svg className="size-3.5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                            </Button>
                            <Button size="icon-xs" variant="ghost" onClick={cancelEditValue} aria-label="Cancelar">
                              <svg className="size-3.5 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button size="icon-xs" variant="ghost" onClick={() => startEditValue(realIdx)} aria-label="Editar valor">
                              <Pencil className="size-3 text-muted-foreground" />
                            </Button>
                            <Button size="icon-xs" variant="ghost" onClick={() => deleteValue(realIdx)} aria-label="Eliminar valor">
                              <Trash2 className="size-3 text-destructive" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>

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
    
  </>)
}
