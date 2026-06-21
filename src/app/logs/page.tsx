import { requireAuth } from "@/lib/require-auth"
import { LogsView } from "@/components/views/logs-view"

export default async function LogsPage() {
  await requireAuth("/logs")

  return <LogsView />
}
