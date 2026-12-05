import { currentUser } from "@/lib/auth";
import { listMusic } from "@/modules/musica/files";

/** Lista as músicas da pasta `musica/` para o player do hub. */
export async function GET() {
  if (!(await currentUser())) return new Response("Não autorizado", { status: 401 });
  const files = await listMusic();
  return Response.json(files.map((nome) => ({ nome, url: `/api/musica/${encodeURIComponent(nome)}` })), {
    headers: { "Cache-Control": "no-store" },
  });
}
