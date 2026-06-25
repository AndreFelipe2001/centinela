function normalizeBaseUrl(value: string | undefined) {
  const trimmed = value?.trim()
  if (!trimmed) {
    return null
  }

  return trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed
}

export function getConfiguredAppUrl() {
  return (
    normalizeBaseUrl(process.env.APP_URL) ??
    normalizeBaseUrl(process.env.AUTH_URL) ??
    normalizeBaseUrl(process.env.NEXTAUTH_URL)
  )
}

export function normalizeRedirectTarget(url: string | null | undefined, fallback = "/") {
  if (!url) {
    return fallback
  }

  if (url.startsWith("/")) {
    return url
  }

  try {
    const parsed = new URL(url)
    const path = `${parsed.pathname}${parsed.search}${parsed.hash}`.trim()
    return path || fallback
  } catch {
    return fallback
  }
}

export function buildAbsoluteAppUrl(path: string) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`
  const appUrl = getConfiguredAppUrl()

  if (!appUrl) {
    return null
  }

  return `${appUrl}${normalizedPath}`
}
