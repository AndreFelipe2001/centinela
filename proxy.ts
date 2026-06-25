import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { auth } from "@/lib/auth"
import { buildAbsoluteAppUrl } from "@/lib/app-url"

export default async function proxy(req: NextRequest) {
  const session = await auth()
  const { pathname } = req.nextUrl
  const configuredLoginUrl = buildAbsoluteAppUrl("/login")
  const configuredHomeUrl = buildAbsoluteAppUrl("/")

  const protectedPaths = ["/", "/flows", "/tasks", "/logs", "/usuarios", "/perfiles", "/groups"]
  const isProtected = protectedPaths.some((p) => pathname === p || pathname.startsWith(p + "/"))

  if (isProtected && !session?.user) {
    const loginUrl = configuredLoginUrl ? new URL(configuredLoginUrl) : new URL("/login", req.url)
    const callbackUrl = `${pathname}${req.nextUrl.search}`

    if (callbackUrl !== "/") {
      loginUrl.searchParams.set("callbackUrl", callbackUrl)
    }

    return NextResponse.redirect(loginUrl)
  }

  if (session?.user && pathname === "/login") {
    return NextResponse.redirect(configuredHomeUrl ? new URL(configuredHomeUrl) : new URL("/", req.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}
