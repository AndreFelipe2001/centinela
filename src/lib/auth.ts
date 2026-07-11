import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { PrismaAdapter } from "@auth/prisma-adapter"
import bcrypt from "bcryptjs"
import { prisma } from "./prisma"
import { buildAbsoluteAppUrl, getConfiguredAppUrl } from "./app-url"

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  trustHost: true,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const { ensureSystemInitialized } = await import("@/lib/system-init")
        await ensureSystemInitialized()

        if (!credentials?.email || !credentials?.password) return null

        const email = credentials.email as string
        const password = credentials.password as string

        const user = await prisma.user.findUnique({ where: { email } })
        if (!user || !user.password) return null

        const isValid = await bcrypt.compare(password, user.password)
        if (!isValid) return null

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          isAdmin: user.isAdmin,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.email = user.email
        token.name = user.name
        token.isAdmin = Boolean(user.isAdmin)
      }

      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        session.user.email = token.email as string
        session.user.name = token.name as string
        session.user.isAdmin = Boolean(token.isAdmin)
      }
      return session
    },
    async redirect({ url, baseUrl }) {
      const appUrl = getConfiguredAppUrl() ?? baseUrl

      if (url.startsWith("/")) {
        return `${appUrl}${url}`
      }

      try {
        const parsed = new URL(url)
        const configuredOrigin = new URL(appUrl).origin

        if (parsed.origin === configuredOrigin) {
          return parsed.toString()
        }

        return buildAbsoluteAppUrl(`${parsed.pathname}${parsed.search}${parsed.hash}`) ?? appUrl
      } catch {
        return appUrl
      }
    },
  },
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
})
