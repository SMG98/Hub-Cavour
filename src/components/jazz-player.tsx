"use client";

import { useEffect, useSyncExternalStore } from "react";
import { IconNext, IconPause, IconPlay, IconVolume, IconVolumeOff } from "@/components/icons";
import { disposeJazz, initJazz, jazz, next, setVolume, toggle, DEFAULT_VOLUME } from "@/lib/jazz/player";

/**
 * Jazz de fundo do hub. `JazzAutoplay` vai uma vez no layout (liga o player depois da abertura);
 * `JazzPlayer` é o controle: cartão no rodapé do menu (computador) ou compacto na barra de cima (celular).
 * O som vive fora do React (src/lib/jazz/player.ts), por isso não para ao trocar de página.
 */
export function JazzAutoplay({ afterIntro }: { afterIntro: boolean }) {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A abertura dura 4 s; o jazz entra logo depois, bem baixinho.
    initJazz({ delayMs: afterIntro && !reduced ? 4300 : 700 });
    return () => disposeJazz();
  }, [afterIntro]);
  return null;
}

const getServerSnapshot = () => null;

function useJazz() {
  return useSyncExternalStore(jazz.subscribe, jazz.getSnapshot, getServerSnapshot);
}

function Equalizer({ active }: { active: boolean }) {
  return (
    <span aria-hidden className={`jazz-eq ${active ? "jazz-eq-on" : ""}`}>
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

export function JazzPlayer({ variant }: { variant: "sidebar" | "compact" }) {
  const s = useJazz();
  const track = s?.tracks[s.index];
  const playing = s?.status === "playing";
  const waiting = s?.status === "waiting";
  const volume = s?.volume ?? DEFAULT_VOLUME;
  const playLabel = playing ? "Pausar o jazz" : "Tocar o jazz";

  if (variant === "compact") {
    return (
      <div data-jazz-player className="flex items-center gap-0.5" title={track ? `${track.title} · ${track.subtitle}` : "Jazz"}>
        <button type="button" onClick={toggle} aria-label={playLabel} className="jazz-btn size-8">
          {playing ? <Equalizer active /> : <IconPlay className="size-4" />}
        </button>
        <button type="button" onClick={next} aria-label="Próxima faixa" className="jazz-btn size-8 text-silver-400">
          <IconNext className="size-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div data-jazz-player data-testid="jazz-player" className="jazz-card">
      <div className="flex items-center gap-3">
        <button type="button" onClick={toggle} aria-label={playLabel} className="jazz-play">
          {playing ? <IconPause className="size-4" /> : <IconPlay className="size-4 translate-x-px" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="eyebrow text-silver-500! flex items-center gap-2 text-[10px]! tracking-[0.14em]! whitespace-nowrap">
            {waiting ? "Clique para tocar" : playing ? "Tocando" : "Jazz de fundo"}
            <Equalizer active={playing} />
          </p>
          <p className="truncate font-display text-[15px] leading-tight text-white" aria-live="polite">
            {track?.title ?? "Banda da casa"}
          </p>
          <p className="truncate text-[11px] text-silver-400">{track?.subtitle ?? "Jazz ao vivo"}</p>
        </div>
        <button type="button" onClick={next} aria-label="Próxima faixa" title="Próxima faixa" className="jazz-btn size-8 text-silver-300">
          <IconNext className="size-4" />
        </button>
      </div>
      <label className="mt-3 flex items-center gap-2.5 text-silver-400">
        <button
          type="button"
          onClick={() => setVolume(volume > 0 ? 0 : DEFAULT_VOLUME)}
          aria-label={volume > 0 ? "Tirar o som" : "Voltar o som"}
          className="shrink-0 rounded transition-colors hover:text-white"
        >
          {volume > 0 ? <IconVolume className="size-4" /> : <IconVolumeOff className="size-4" />}
        </button>
        <span className="sr-only">Volume</span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(volume * 100)}
          onChange={(e) => setVolume(Number(e.target.value) / 100)}
          className="jazz-range"
          style={{ "--jazz-vol": `${Math.round(volume * 100)}%` } as React.CSSProperties}
          aria-label="Volume do jazz"
        />
      </label>
    </div>
  );
}
