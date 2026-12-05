import fs from "node:fs";
import { Readable } from "node:stream";
import { currentUser } from "@/lib/auth";
import { AUDIO_MIME, audioExt, safeAudioPath } from "@/modules/musica/files";

/**
 * Entrega uma música da pasta `musica/`, com suporte a pedaços (Range): o Safari exige isso para tocar áudio,
 * e permite começar a tocar antes de carregar o arquivo inteiro.
 */
export async function GET(request: Request, { params }: { params: Promise<{ nome: string }> }) {
  if (!(await currentUser())) return new Response("Não autorizado", { status: 401 });
  const nome = (await params).nome;
  const file = safeAudioPath(nome);
  if (!file) return new Response("Arquivo inválido", { status: 400 });

  let size: number;
  try {
    const st = await fs.promises.stat(file);
    if (!st.isFile()) throw new Error("não é arquivo");
    size = st.size;
  } catch {
    return new Response("Música não encontrada", { status: 404 });
  }

  const headers: Record<string, string> = {
    "Content-Type": AUDIO_MIME[audioExt(nome)],
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  };

  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    end = Math.min(end, size - 1);
    start = Math.max(0, start);
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const stream = fs.createReadStream(file, { start, end });
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }

  const stream = fs.createReadStream(file);
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: { ...headers, "Content-Length": String(size) },
  });
}
