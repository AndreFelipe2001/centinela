import { requireAuth } from "@/lib/require-auth"
import { AdminGeneralView } from "@/components/views/admin-general-view"

export default async function AdminGeneralPage() {
  await requireAuth("/admin/general")
  return <AdminGeneralView />
}
