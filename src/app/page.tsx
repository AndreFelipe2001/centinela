import { requireAuth } from "@/lib/require-auth"
import { DashboardView } from "@/components/views/dashboard-view"

export default async function DashboardPage() {
  await requireAuth("/")

  return <DashboardView />
}
