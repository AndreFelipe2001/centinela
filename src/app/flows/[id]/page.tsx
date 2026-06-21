import { FlowConfigView } from "@/components/views/flow-config-view"
import { requireAuth } from "@/lib/require-auth"

export default async function FlowDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  await requireAuth(`/flows/${id}`)

  return <FlowConfigView flowId={id} />
}
