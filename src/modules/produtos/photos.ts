import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DB } from "@/db/client";
import { DomainError, NotFoundError } from "@/lib/errors";

/** Fotos ficam ao lado do banco (pasta `data/`), fora do Git. */
export function photosDir(): string {
  const db = process.env.DATABASE_PATH ?? "./data/cavour.db";
  return path.join(path.dirname(path.resolve(db === ":memory:" ? "./data/x.db" : db)), "fotos-produtos");
}

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTOS = 12;

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const PHOTO_MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Confere a assinatura do arquivo: não confia só no tipo informado pelo navegador. */
function sniff(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.length > 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "webp";
  return null;
}

export function addPhoto(db: DB, productId: number, buf: Buffer, mime: string, dir = photosDir()): number {
  if (!db.$client.prepare("SELECT 1 FROM products WHERE id = ?").get(productId)) throw new NotFoundError("Produto não encontrado.");
  if (buf.length > MAX_PHOTO_BYTES) throw new DomainError("Foto muito grande (máximo 8 MB).");
  const ext = sniff(buf);
  if (!ext || (TYPES[mime] && TYPES[mime] !== ext)) throw new DomainError("Formato não aceito. Use JPG, PNG ou WebP.");
  const { n } = db.$client.prepare("SELECT COUNT(*) AS n FROM product_photos WHERE product_id = ?").get(productId) as { n: number };
  if (n >= MAX_PHOTOS) throw new DomainError(`Cada produto pode ter até ${MAX_PHOTOS} fotos.`);
  fs.mkdirSync(dir, { recursive: true });
  const fileName = `${productId}-${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(dir, fileName), buf);
  try {
    const { pos } = db.$client.prepare("SELECT COALESCE(MAX(position) + 1, 0) AS pos FROM product_photos WHERE product_id = ?").get(productId) as { pos: number };
    return Number(
      db.$client.prepare("INSERT INTO product_photos (product_id, file_name, position) VALUES (?, ?, ?)").run(productId, fileName, pos).lastInsertRowid,
    );
  } catch (e) {
    fs.rmSync(path.join(dir, fileName), { force: true });
    throw e;
  }
}

export function getPhoto(db: DB, id: number) {
  return db.$client.prepare("SELECT id, product_id AS productId, file_name AS fileName FROM product_photos WHERE id = ?").get(id) as
    | { id: number; productId: number; fileName: string }
    | undefined;
}

export function removePhotoFiles(files: string[], dir = photosDir()) {
  for (const f of files) if (/^[\w-]+\.(jpg|png|webp)$/.test(f)) fs.rmSync(path.join(dir, f), { force: true });
}

export function deletePhoto(db: DB, id: number, dir = photosDir()): number {
  const p = getPhoto(db, id);
  if (!p) throw new NotFoundError("Foto não encontrada.");
  db.$client.prepare("DELETE FROM product_photos WHERE id = ?").run(id);
  removePhotoFiles([p.fileName], dir);
  return p.productId;
}

/** Coloca a foto em primeiro lugar (capa) e mantém a ordem das demais. */
export function setCoverPhoto(db: DB, id: number): number {
  const p = getPhoto(db, id);
  if (!p) throw new NotFoundError("Foto não encontrada.");
  const ids = (db.$client.prepare("SELECT id FROM product_photos WHERE product_id = ? ORDER BY position, id").all(p.productId) as { id: number }[])
    .map((r) => r.id)
    .filter((x) => x !== id);
  const upd = db.$client.prepare("UPDATE product_photos SET position = ? WHERE id = ?");
  db.$client.transaction(() => [id, ...ids].forEach((pid, i) => upd.run(i, pid)))();
  return p.productId;
}
