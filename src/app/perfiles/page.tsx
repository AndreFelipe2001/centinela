import { requireAuth } from "@/lib/require-auth"
import { PerfilesView } from "@/components/views/perfiles-view"

export default async function PerfilesPage() {
  await requireAuth("/perfiles")

  return <PerfilesView />
}
