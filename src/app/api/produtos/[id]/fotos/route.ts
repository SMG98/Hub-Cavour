import { getDb } from "@/db/client";
import { currentUser } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { addPhoto } from "@/modules/produtos/photos";

/** Recebe uma foto (já reduzida no navegador) e guarda no produto. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await currentUser())) return Response.json({ error: "Sua sessão expirou. Entre de novo." }, { status: 401 });
  const id = Number((await params).id);
  try {
    const fd = await req.formData();
    const file = fd.get("foto");
    if (!(file instanceof File)) return Response.json({ error: "Nenhuma foto enviada." }, { status: 400 });
    const photoId = addPhoto(getDb(), id, Buffer.from(await file.arrayBuffer()), file.type);
    return Response.json({ id: photoId });
  } catch (e) {
    if (e instanceof DomainError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
