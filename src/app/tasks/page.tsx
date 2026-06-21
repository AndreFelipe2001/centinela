import { requireAuth } from "@/lib/require-auth"
import { TasksView } from "@/components/views/tasks-view"

export default async function TasksPage() {
  await requireAuth("/tasks")

  return <TasksView />
}
