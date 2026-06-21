import { requireAuth } from "@/lib/require-auth"
import { FlowsView } from "@/components/views/flows-view"

export default async function FlowsPage() {
  await requireAuth("/flows")

  return <FlowsView />
}
