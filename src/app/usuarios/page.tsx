import { requireAuth } from "@/lib/require-auth"
import { UsuariosView } from "@/components/views/usuarios-view"

export default async function UsuariosPage() {
  await requireAuth("/usuarios")

  return <UsuariosView />
}
