import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined }

function createPrismaClient() {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  })
}

function hasFlowVersionModel(client: PrismaClient) {
  return "flowConfigVersion" in (client as PrismaClient & Record<string, unknown>)
}

const currentGlobalClient = globalForPrisma.prisma

export const prisma =
  currentGlobalClient && hasFlowVersionModel(currentGlobalClient)
    ? currentGlobalClient
    : createPrismaClient()

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma
}
