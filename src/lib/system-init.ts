import bcrypt from "bcryptjs"
import type { PrismaClient } from "@prisma/client"
import { prisma } from "./prisma"
import { DEFAULT_GROUPS, DEFAULT_IDS, DEFAULT_PROFILES } from "./system-defaults"

type PrismaLike = PrismaClient | typeof prisma

const globalForInit = globalThis as typeof globalThis & {
  __centinelaInitPromise?: Promise<void>
}

function getAdminCredentials() {
  const email = process.env.ADMIN_EMAIL?.trim()
  const password = process.env.ADMIN_PASSWORD?.trim()

  if (!email || !password) {
    throw new Error("Missing ADMIN_EMAIL or ADMIN_PASSWORD in environment")
  }

  return {
    email,
    password,
    name: "Administrador",
  }
}

export async function initializeSystem(client: PrismaLike = prisma) {
  const admin = getAdminCredentials()
  const passwordHash = await bcrypt.hash(admin.password, 10)

  await client.$transaction(async (tx) => {
    for (const profile of DEFAULT_PROFILES) {
      await tx.perfil.upsert({
        where: { id: profile.id },
        update: {
          nombre: profile.nombre,
          permisos: [...profile.permisos],
        },
        create: {
          id: profile.id,
          nombre: profile.nombre,
          permisos: [...profile.permisos],
        },
      })
    }

    for (const group of DEFAULT_GROUPS) {
      await tx.grupo.upsert({
        where: { id: group.id },
        update: {
          name: group.name,
          description: group.description,
        },
        create: {
          id: group.id,
          name: group.name,
          description: group.description,
        },
      })
    }

    const adminUser = await tx.user.upsert({
      where: { id: DEFAULT_IDS.adminUser },
      update: {
        name: admin.name,
        email: admin.email,
        password: passwordHash,
        isAdmin: true,
      },
      create: {
        id: DEFAULT_IDS.adminUser,
        name: admin.name,
        email: admin.email,
        password: passwordHash,
        isAdmin: true,
      },
    })

    for (const group of DEFAULT_GROUPS) {
      await tx.asignacion.upsert({
        where: {
          usuarioId_grupoId: {
            usuarioId: adminUser.id,
            grupoId: group.id,
          },
        },
        update: {
          perfilId: DEFAULT_IDS.adminPerfil,
        },
        create: {
          usuarioId: adminUser.id,
          grupoId: group.id,
          perfilId: DEFAULT_IDS.adminPerfil,
        },
      })
    }
  })
}

export async function ensureSystemInitialized() {
  globalForInit.__centinelaInitPromise ??= initializeSystem()
  await globalForInit.__centinelaInitPromise
}
