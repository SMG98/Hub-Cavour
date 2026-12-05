"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { deletePhotoAction, setCoverPhotoAction } from "@/actions/produtos";
import { IconCamera } from "@/components/icons";

const MAX_SIDE = 1600;

/** Reduz a foto no navegador (lado maior até 1600 px, JPEG). Fotos do celular ficam leves sem perder qualidade na tela. */
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Não consegui abrir esta imagem."));
      el.src = url;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff"; // PNG com fundo transparente vira fundo branco
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao preparar a foto."))), "image/jpeg", 0.86),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoManager({ productId, productName, photos }: { productId: number; productName: string; photos: { id: number }[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [armed, setArmed] = useState(false);
  const current = photos.find((p) => p.id === selected) ?? photos[0];

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files);
    for (let i = 0; i < list.length; i++) {
      setBusy(`Enviando ${i + 1} de ${list.length}…`);
      try {
        const blob = await shrink(list[i]);
        const fd = new FormData();
        fd.append("foto", new File([blob], "foto.jpg", { type: "image/jpeg" }));
        const res = await fetch(`/api/produtos/${productId}/fotos`, { method: "POST", body: fd });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error ?? "Não foi possível enviar a foto.");
        }
      } catch (e) {
        setError(`${list[i].name}: ${(e as Error).message}`);
        break;
      }
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  function run(action: typeof setCoverPhotoAction, id: number) {
    const fd = new FormData();
    fd.append("id", String(id));
    start(async () => {
      const r = await action({}, fd);
      if (r.error) setError(r.error);
      else if (action === deletePhotoAction && id === current?.id) setSelected(null);
      router.refresh();
    });
  }

  const uploadButton = (
    <button type="button" className="btn btn-secondary btn-sm" onClick={() => input.current?.click()} disabled={Boolean(busy)}>
      <IconCamera className="size-4" />
      {busy ?? "Adicionar fotos"}
    </button>
  );

  return (
    <div className="space-y-3">
      <input ref={input} type="file" accept="image/*" multiple className="sr-only" aria-label="Escolher fotos" onChange={(e) => upload(e.target.files)} data-testid="photo-input" />
      {current ? (
        <div className="card group relative aspect-square overflow-hidden bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={current.id} src={`/api/fotos/${current.id}`} alt={productName} className="size-full animate-enter-soft object-contain p-4 sm:p-6" />
          {current.id === photos[0].id && <span className="badge absolute top-3 left-3 bg-ink-900/85 text-white ring-white/10">Capa</span>}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="card flex aspect-square w-full flex-col items-center justify-center gap-3 border-dashed bg-linear-to-b from-white to-silver-100 text-stone-500 transition-colors hover:text-ink-900"
        >
          <span className="grid size-14 place-items-center rounded-full bg-ink-900 text-silver-200"><IconCamera className="size-6" /></span>
          <span className="font-display text-xl font-semibold text-ink-900">{busy ?? "Adicionar fotos"}</span>
          <span className="max-w-60 text-center text-xs">Pode escolher várias de uma vez. A primeira vira a capa no catálogo.</span>
        </button>
      )}

      {photos.length > 0 && (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {photos.map((p, i) => (
            <li key={p.id} className="group relative">
              <button
                type="button"
                onClick={() => { setSelected(p.id); setArmed(false); }}
                aria-label={`Ver foto ${i + 1}`}
                className={`block aspect-square w-full overflow-hidden rounded-lg border-2 bg-white transition-colors ${p.id === current?.id ? "border-ink-900" : "border-transparent hover:border-silver-300"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/fotos/${p.id}`} alt="" loading="lazy" className="size-full object-contain p-1" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {photos.length > 0 && uploadButton}
        {current && current.id !== photos[0]?.id && (
          <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => run(setCoverPhotoAction, current.id)}>
            Usar como capa
          </button>
        )}
        {current && !armed && (
          <button type="button" className="btn btn-ghost btn-sm text-red-700!" disabled={pending} onClick={() => setArmed(true)}>
            Remover esta foto
          </button>
        )}
        {current && armed && (
          <span className="inline-flex gap-1">
            <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => { setArmed(false); run(deletePhotoAction, current.id); }}>
              Confirmar remoção
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setArmed(false)}>Cancelar</button>
          </span>
        )}
      </div>
      <p className="hint">A foto aparece inteira, sem cortes, em qualquer formato. Fica mais bonito com fundo branco.</p>
      {error && <p role="alert" className="field-error">{error}</p>}
    </div>
  );
}
