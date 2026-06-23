import { FlowRunsView } from "@/components/views/flow-runs-view"
import { requireAuth } from "@/lib/require-auth"

type PageProps = {
  params: Promise<{ id: string }>
}

export default async function FlowRunsPage({ params }: PageProps) {
  const { id } = await params
  await requireAuth(`/flows/${id}/runs`)

  return <FlowRunsView flowId={id} />
}
