import { requireAuth } from "@/lib/require-auth"
import { GroupsView } from "@/components/views/groups-view"

export default async function GroupsPage() {
  await requireAuth("/groups")

  return <GroupsView />
}
