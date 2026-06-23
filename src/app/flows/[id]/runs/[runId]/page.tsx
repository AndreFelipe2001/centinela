import { RunDetailView } from "@/components/views/run-detail-view"
import { requireAuth } from "@/lib/require-auth"

type PageProps = {
  params: Promise<{ id: string; runId: string }>
}

export default async function FlowRunDetailPage({ params }: PageProps) {
  const { id, runId } = await params
  await requireAuth(`/flows/${id}/runs/${runId}`)

  return <RunDetailView runId={runId} flowId={id} />
}
