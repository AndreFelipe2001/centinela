import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertAdminUser } from "@/lib/server-permissions"
import { prisma } from "@/lib/prisma"

const EMAIL_KEY = "email"

export async function GET() {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertAdminUser(session.user.id)
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const setting = await prisma.systemSetting.findUnique({ where: { key: EMAIL_KEY } })

  const defaults = {
    smtpHost: "",
    smtpPort: 587,
    smtpUser: "",
    smtpPass: "",
    fromEmail: "",
    fromName: "Centinela",
    secure: false,
  }

  if (!setting) {
    return NextResponse.json(defaults)
  }

  try {
    const parsed = JSON.parse(setting.value)
    return NextResponse.json({ ...defaults, ...parsed })
  } catch {
    return NextResponse.json(defaults)
  }
}

export async function PUT(req: Request) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertAdminUser(session.user.id)
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const body = await req.json()
  const { smtpHost, smtpPort, smtpUser, smtpPass, fromEmail, fromName, secure } = body

  const value = JSON.stringify({
    smtpHost: smtpHost ?? "",
    smtpPort: typeof smtpPort === "number" ? smtpPort : 587,
    smtpUser: smtpUser ?? "",
    smtpPass: smtpPass ?? "",
    fromEmail: fromEmail ?? "",
    fromName: fromName ?? "Centinela",
    secure: Boolean(secure),
  })

  await prisma.systemSetting.upsert({
    where: { key: EMAIL_KEY },
    update: { value },
    create: { key: EMAIL_KEY, value },
  })

  return NextResponse.json({ success: true })
}
