"use client"

import { useCallback, useEffect, useState } from "react"
import { useSystemSettings, useUpdateSystemSettings } from "@/hooks/queries"
import { Panel } from "@/components/panel"
import { SectionHeader } from "@/components/section-header"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import type { EmailConfig } from "@/lib/store"

const DEFAULTS: EmailConfig = {
  smtpHost: "",
  smtpPort: 587,
  smtpUser: "",
  smtpPass: "",
  fromEmail: "",
  fromName: "Centinela",
  secure: false,
}

export function AdminGeneralView() {
  const { data: settings, isLoading } = useSystemSettings()
  const updateSettings = useUpdateSystemSettings()
  const [form, setForm] = useState<EmailConfig>(DEFAULTS)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (settings) {
      setForm(settings)
    }
  }, [settings])

  const handleChange = useCallback((field: keyof EmailConfig, value: string | number | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    setSaved(false)
  }, [])

  const handleSave = useCallback(() => {
    updateSettings.mutate(form, {
      onSuccess: () => setSaved(true),
    })
  }, [form, updateSettings])

  if (isLoading) {
    return (
      <Panel>
        <p className="text-sm text-muted-foreground">Cargando configuracion...</p>
      </Panel>
    )
  }

  return (
    <Panel>
      <SectionHeader
        title="Configuracion general"
        description="Configuracion global del sistema."
      />

      <div className="mt-4 grid max-w-xl gap-5">
        <div className="grid gap-3">
          <h4 className="text-sm font-bold text-foreground">Correo saliente (SMTP)</h4>

          <div className="grid gap-1.5">
            <Label htmlFor="smtpHost">Servidor SMTP</Label>
            <Input
              id="smtpHost"
              value={form.smtpHost}
              onChange={(e) => handleChange("smtpHost", e.target.value)}
              placeholder="smtp.gmail.com"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="smtpPort">Puerto</Label>
            <Input
              id="smtpPort"
              type="number"
              value={form.smtpPort}
              onChange={(e) => handleChange("smtpPort", Number(e.target.value))}
              placeholder="587"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="smtpUser">Usuario</Label>
            <Input
              id="smtpUser"
              value={form.smtpUser}
              onChange={(e) => handleChange("smtpUser", e.target.value)}
              placeholder="tu-correo@gmail.com"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="smtpPass">Contrasena</Label>
            <Input
              id="smtpPass"
              type="password"
              value={form.smtpPass}
              onChange={(e) => handleChange("smtpPass", e.target.value)}
              placeholder="********"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="fromEmail">Correo remitente</Label>
            <Input
              id="fromEmail"
              value={form.fromEmail}
              onChange={(e) => handleChange("fromEmail", e.target.value)}
              placeholder="notificaciones@centinela.com"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="fromName">Nombre remitente</Label>
            <Input
              id="fromName"
              value={form.fromName}
              onChange={(e) => handleChange("fromName", e.target.value)}
              placeholder="Centinela"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-foreground">
            <input
              type="checkbox"
              checked={form.secure}
              onChange={(e) => handleChange("secure", e.target.checked)}
              className="size-[18px] accent-primary"
            />
            Usar SSL/TLS (puerto 465)
          </label>
        </div>

        <div className="flex items-center gap-3">
          <Button onClick={handleSave} disabled={updateSettings.isPending}>
            {updateSettings.isPending ? "Guardando..." : "Guardar configuracion"}
          </Button>
          {saved && <span className="text-sm text-green-600">Configuracion guardada.</span>}
        </div>
      </div>
    </Panel>
  )
}
