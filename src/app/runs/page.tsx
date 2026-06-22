import { RunsView } from "@/components/views/runs-view"
import { requireAuth } from "@/lib/require-auth"

export default async function RunsPage() {
  await requireAuth("/runs")

  return <RunsView />
}
