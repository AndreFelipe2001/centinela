import { existsSync } from "node:fs"
import { basename, resolve } from "node:path"
import nodemailer from "nodemailer"
import { z } from "zod"
import type { Flow, Resource } from "@prisma/client"
import type { ExecutionContext, WorkflowEmailMessage } from "@centinela/scraping-engine/src/workflow-engine"
import { prisma } from "@/lib/prisma"
import { buildEmailAttachmentOverrides } from "@/services/flow-export-service"

const EMAIL_SETTING_KEY = "email"
const DEFAULT_SCRAPING_OUTPUT_ROOT = process.env.SCRAPING_OUTPUT_ROOT?.trim() || "artifacts"

const emailConfigSchema = z.object({
  smtpHost: z.string().trim().min(1, "Debes configurar el servidor SMTP."),
  smtpPort: z.number().int().positive().default(587),
  smtpUser: z.string().trim().optional().default(""),
  smtpPass: z.string().optional().default(""),
  fromEmail: z.string().trim().email("Debes configurar un correo remitente valido."),
  fromName: z.string().trim().default("Centinela"),
  secure: z.boolean().default(false),
})

const emailAddressSchema = z.string().trim().email()

type ResourceWithGroups = Resource & {
  groups: { id: string }[]
}

type ResolvedRecipientBuckets = {
  to: string[]
  cc: string[]
  bcc: string[]
}

type ResolvedEmailDelivery = {
  to: string[]
  cc: string[]
  bcc: string[]
  subject: string
  text?: string
  html?: string
  attachments: Array<{
    filename: string
    path?: string
    content?: Buffer
    contentType?: string
  }>
}

function isWithinArtifactsRoot(filePath: string) {
  const normalizedRoot = resolve(DEFAULT_SCRAPING_OUTPUT_ROOT).toLowerCase()
  const normalizedPath = resolve(filePath).toLowerCase()
  return (
    normalizedPath === normalizedRoot ||
    normalizedPath.startsWith(`${normalizedRoot}\\`) ||
    normalizedPath.startsWith(`${normalizedRoot}/`)
  )
}

function normalizeUniqueEmails(values: string[]) {
  const normalized: string[] = []
  const seen = new Set<string>()

  for (const value of values) {
    const parsed = emailAddressSchema.safeParse(value)
    if (!parsed.success) {
      continue
    }

    const email = parsed.data.toLowerCase()
    if (seen.has(email)) {
      continue
    }

    seen.add(email)
    normalized.push(email)
  }

  return normalized
}

function dedupeRecipientBuckets(buckets: ResolvedRecipientBuckets): ResolvedRecipientBuckets {
  const seen = new Set<string>()

  const consume = (values: string[]) =>
    values.filter((value) => {
      const key = value.toLowerCase()
      if (seen.has(key)) {
        return false
      }

      seen.add(key)
      return true
    })

  return {
    to: consume(buckets.to),
    cc: consume(buckets.cc),
    bcc: consume(buckets.bcc),
  }
}

async function loadGlobalEmailConfig() {
  const setting = await prisma.systemSetting.findUnique({
    where: { key: EMAIL_SETTING_KEY },
  })

  if (!setting) {
    throw new Error("La configuracion global de correo no esta definida.")
  }

  let parsedValue: unknown

  try {
    parsedValue = JSON.parse(setting.value)
  } catch {
    throw new Error("La configuracion global de correo no es valida.")
  }

  const parsed = emailConfigSchema.safeParse(parsedValue)
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "La configuracion global de correo no es valida."
    throw new Error(message)
  }

  return parsed.data
}

async function getAuthorizedEmailResource(flow: Flow, resourceId: string) {
  const normalizedResourceId = resourceId.trim()
  if (!normalizedResourceId) {
    throw new Error("La referencia a recurso de correo no es valida.")
  }

  const resource = await prisma.resource.findUnique({
    where: { id: normalizedResourceId },
    include: {
      groups: {
        select: { id: true },
      },
    },
  })

  if (!resource) {
    throw new Error("El recurso de correo configurado no existe.")
  }

  if (!flow.groupId || !resource.groups.some((group) => group.id === flow.groupId)) {
    throw new Error("El recurso de correo configurado no pertenece al grupo del flujo.")
  }

  if (resource.type !== "email") {
    throw new Error(`El recurso "${resource.name}" no es de tipo email.`)
  }

  return resource
}

async function resolveResourceEmails(flow: Flow, resourceId: string) {
  const resource = await getAuthorizedEmailResource(flow, resourceId)
  const emails = normalizeUniqueEmails(resource.values)

  if (emails.length === 0) {
    throw new Error(`El recurso "${resource.name}" no tiene correos validos para enviar.`)
  }

  return emails
}

async function resolveRecipients(flow: Flow, message: WorkflowEmailMessage): Promise<ResolvedRecipientBuckets> {
  const resourceRecipients = (
    await Promise.all(message.config.toResourceIds.map((resourceId) => resolveResourceEmails(flow, resourceId)))
  ).flat()

  const buckets = dedupeRecipientBuckets({
    to: normalizeUniqueEmails([...resourceRecipients, ...message.config.to]),
    cc: normalizeUniqueEmails(message.config.cc),
    bcc: normalizeUniqueEmails(message.config.bcc),
  })

  if (buckets.to.length === 0 && buckets.cc.length === 0 && buckets.bcc.length === 0) {
    throw new Error("El nodo de email no tiene destinatarios validos.")
  }

  return buckets
}

function resolveAttachmentPath(context: ExecutionContext, filePath: string) {
  const trimmed = filePath.trim()
  if (!trimmed) {
    throw new Error("El nodo de email tiene un adjunto vacio.")
  }

  const absolutePath = resolve(context.outputDirectory, trimmed)
  if (!isWithinArtifactsRoot(absolutePath)) {
    throw new Error("Uno de los adjuntos esta fuera del directorio permitido.")
  }

  if (!existsSync(absolutePath)) {
    throw new Error(`No existe el adjunto "${basename(absolutePath)}" para enviar por correo.`)
  }

  return absolutePath
}

async function resolveAttachments(flow: Flow, context: ExecutionContext, message: WorkflowEmailMessage) {
  const paths = [...new Set(message.resolved.attachmentPaths.map((filePath) => resolveAttachmentPath(context, filePath)))]
  const attachmentOverrides = await buildEmailAttachmentOverrides({
    flow,
    exportedOutputs: context.outputs.exports,
    attachmentPaths: paths,
  })

  return paths.map((filePath) => {
    const override = attachmentOverrides.get(resolve(filePath))
    if (override) {
      return {
        filename: override.filename,
        content: override.content,
        contentType: override.contentType,
      }
    }

    return {
      filename: basename(filePath),
      path: filePath,
    }
  })
}

export async function sendWorkflowEmail(options: {
  flow: Flow
  context: ExecutionContext
  message: WorkflowEmailMessage
}) {
  const [config, recipients] = await Promise.all([
    loadGlobalEmailConfig(),
    resolveRecipients(options.flow, options.message),
  ])

  const attachments = await resolveAttachments(options.flow, options.context, options.message)
  const delivery: ResolvedEmailDelivery = {
    to: recipients.to,
    cc: recipients.cc,
    bcc: recipients.bcc,
    subject: options.message.resolved.subject,
    text: options.message.resolved.text,
    html: options.message.resolved.html,
    attachments,
  }

  try {
    return await sendResolvedWorkflowEmail(delivery, config)
  } catch (error) {
    const message = error instanceof Error ? error.message : "No fue posible enviar el correo."
    throw Object.assign(new Error(message), {
      recipients: {
        to: recipients.to,
        cc: recipients.cc,
        bcc: recipients.bcc,
      },
      attachments: attachments.map((item) => item.path),
      subject: delivery.subject,
      text: delivery.text,
      html: delivery.html,
    })
  }
}

export async function sendResolvedWorkflowEmail(
  delivery: ResolvedEmailDelivery,
  configInput?: z.infer<typeof emailConfigSchema>
) {
  const config = configInput ?? await loadGlobalEmailConfig()
  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.secure,
    auth: config.smtpUser
      ? {
          user: config.smtpUser,
          pass: config.smtpPass,
        }
      : undefined,
  })

  const info = await transporter.sendMail({
    from: config.fromName ? `"${config.fromName}" <${config.fromEmail}>` : config.fromEmail,
    to: delivery.to.length > 0 ? delivery.to : undefined,
    cc: delivery.cc.length > 0 ? delivery.cc : undefined,
    bcc: delivery.bcc.length > 0 ? delivery.bcc : undefined,
    subject: delivery.subject,
    text: delivery.text,
    html: delivery.html,
    attachments: delivery.attachments,
  })

  return {
    messageId: info.messageId,
    to: delivery.to,
    cc: delivery.cc,
    bcc: delivery.bcc,
    attachments: delivery.attachments.map((item) => item.filename),
  }
}
