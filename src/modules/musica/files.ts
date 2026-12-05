import fs from "node:fs/promises";
import path from "node:path";

/** Pasta onde o Nathan coloca as próprias músicas: `musica/` na raiz do projeto (fora do Git). */
export function musicDir() {
  return path.resolve(process.env.MUSIC_DIR ?? "./musica");
}

export const AUDIO_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  wav: "audio/wav",
  flac: "audio/flac",
};

export function audioExt(name: string) {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

/** Só aceita um nome de arquivo simples, de áudio e dentro da pasta (nada de "../"). */
export function safeAudioPath(name: string): string | null {
  if (!name || name !== path.basename(name) || name.startsWith(".")) return null;
  if (!(audioExt(name) in AUDIO_MIME)) return null;
  return path.join(musicDir(), name);
}

/** Arquivos de áudio da pasta, em ordem alfabética. Pasta vazia ou inexistente → lista vazia. */
export async function listMusic(): Promise<string[]> {
  try {
    const names = await fs.readdir(musicDir());
    return names
      .filter((n) => safeAudioPath(n) !== null)
      .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
  } catch {
    return [];
  }
}
