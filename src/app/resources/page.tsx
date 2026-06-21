import { requireAuth } from "@/lib/require-auth"
import { ResourcesView } from "@/components/views/resources-view"

export default async function ResourcesPage() {
  await requireAuth("/resources")
  return <ResourcesView />
}
