import { RunDetailView } from "@/components/views/run-detail-view"
import { requireAuth } from "@/lib/require-auth"

type PageProps = {
  params: Promise<{ id: string }>
}

export default async function RunDetailPage({ params }: PageProps) {
  const { id } = await params
  await requireAuth(`/runs/${id}`)

  return <RunDetailView runId={id} />
}
