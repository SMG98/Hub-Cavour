import fs from "node:fs/promises";
import path from "node:path";
import { getDb } from "@/db/client";
import { currentUser } from "@/lib/auth";
import { getPhoto, PHOTO_MIME, photosDir } from "@/modules/produtos/photos";

/** Entrega a foto de um produto. Só para quem está logado. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await currentUser())) return new Response("Não autorizado", { status: 401 });
  const photo = getPhoto(getDb(), Number((await params).id));
  if (!photo) return new Response("Foto não encontrada", { status: 404 });
  try {
    const buf = await fs.readFile(path.join(photosDir(), photo.fileName));
    const ext = photo.fileName.split(".").pop()!;
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": PHOTO_MIME[ext] ?? "application/octet-stream",
        // O nome do arquivo muda a cada envio, então pode ficar em cache por muito tempo.
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Arquivo da foto não encontrado", { status: 404 });
  }
}
