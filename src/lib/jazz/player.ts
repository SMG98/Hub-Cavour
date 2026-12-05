/**
 * Toca-discos do hub: uma lista com as faixas da banda da casa (geradas ao vivo, src/lib/jazz/engine.ts)
 * e as músicas que o Nathan colocar na pasta `musica/` do projeto. Vive fora do React, então continua
 * tocando ao trocar de página. Lembra neste navegador se estava ligado, o volume e a faixa.
 */

import { getAudioContext } from "@/lib/audio-context";
import { JazzBand } from "@/lib/jazz/engine";
import { HOUSE_TRACKS } from "@/lib/jazz/tracks";
import type { GeneratedTrack } from "@/lib/jazz/engine";

export type Track =
  | { id: string; title: string; subtitle: string; kind: "house"; gen: GeneratedTrack }
  | { id: string; title: string; subtitle: string; kind: "file"; url: string };

/** off: desligado · waiting: quer tocar, mas o navegador espera um clique · playing: tocando. */
export type Status = "off" | "waiting" | "playing";
export type PlayerState = { status: Status; volume: number; index: number; tracks: Track[] };

const PREFS_KEY = "cavour_jazz";
export const DEFAULT_VOLUME = 0.35;

type Prefs = { ligado: boolean; volume: number; faixa?: string };

function readPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null");
    if (p && typeof p === "object")
      return {
        ligado: p.ligado !== false,
        volume: typeof p.volume === "number" ? Math.min(1, Math.max(0, p.volume)) : DEFAULT_VOLUME,
        faixa: typeof p.faixa === "string" ? p.faixa : undefined,
      };
  } catch {
    /* sem armazenamento ou valor estragado: usa o padrão */
  }
  return { ligado: true, volume: DEFAULT_VOLUME };
}

function savePrefs() {
  try {
    const t = state.tracks[state.index];
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ligado: wantsMusic, volume: state.volume, faixa: t?.id }));
  } catch {
    /* ignora */
  }
}

const houseTracks: Track[] = HOUSE_TRACKS.map((gen) => ({ id: gen.id, title: gen.title, subtitle: gen.subtitle, kind: "house", gen }));

let state: PlayerState = { status: "off", volume: DEFAULT_VOLUME, index: 0, tracks: houseTracks };
const listeners = new Set<() => void>();

function set(patch: Partial<PlayerState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export const jazz = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  getSnapshot: () => state,
};

/* ---------------- Áudio ---------------- */

let master: GainNode | null = null;
let wantsMusic = true;
let initialized = false;
let startTimer: number | null = null;
type Handle = { stop: (fade: number, keepPosition?: boolean) => void };
let current: Handle | null = null;
/** A faixa de arquivo pausada guarda a posição para continuar do mesmo ponto. */
let pausedFile: { index: number; audio: HTMLAudioElement; gain: GainNode } | null = null;

/** Volume do controle (0 a 1) → ganho. Curva para o ouvido; no máximo ainda é música de fundo. */
const gainFor = (v: number) => v * v * 0.9;

function ensureMaster(c: AudioContext) {
  if (master) return master;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.ratio.value = 3;
  comp.attack.value = 0.01;
  comp.release.value = 0.3;
  master = c.createGain();
  master.gain.value = gainFor(state.volume);
  master.connect(comp).connect(c.destination);
  return master;
}

function fadeIn(c: AudioContext, g: GainNode, seconds: number) {
  const now = c.currentTime;
  g.gain.cancelScheduledValues(now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(1, now + seconds);
}

function startTrack(c: AudioContext, fade: number) {
  const out = ensureMaster(c);
  const index = state.index;
  const track = state.tracks[index];
  if (!track) return;

  if (track.kind === "house") {
    const band = new JazzBand(c, out, track.gen);
    fadeIn(c, band.output, fade);
    band.onEnd = () => {
      if (current === handle) next();
    };
    band.start();
    const handle: Handle = { stop: (f) => band.stop(f) };
    current = handle;
    return;
  }

  let audio: HTMLAudioElement;
  let gain: GainNode;
  if (pausedFile && pausedFile.index === index) {
    ({ audio, gain } = pausedFile);
    pausedFile = null;
  } else {
    pausedFile = null;
    audio = new Audio(track.url);
    audio.preload = "auto";
    gain = c.createGain();
    c.createMediaElementSource(audio).connect(gain);
    gain.connect(out);
  }
  fadeIn(c, gain, Math.min(fade, 1.5));
  const handle: Handle = {
    stop: (f, keep = false) => {
      const now = c.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + f);
      window.setTimeout(() => audio.pause(), f * 1000 + 50);
      if (keep) pausedFile = { index, audio, gain };
      else window.setTimeout(() => gain.disconnect(), f * 1000 + 100);
    },
  };
  audio.onended = () => {
    if (current === handle) next();
  };
  audio.onerror = () => {
    if (current === handle) next();
  };
  current = handle;
  void audio.play().catch(() => {});
}

function stopCurrent(fade: number, keepPosition = false) {
  if (!current) return;
  current.stop(fade, keepPosition);
  current = null;
}

/* ---------------- Esperar um clique quando o navegador não deixa tocar sozinho ---------------- */

function onGesture(e: Event) {
  // Cliques no próprio player são tratados pelos botões dele.
  if (e.target instanceof Element && e.target.closest("[data-jazz-player]")) return;
  removeGestureListeners();
  if (wantsMusic && state.status === "waiting") void play();
}
const GESTURES = ["pointerdown", "keydown", "touchend"] as const;
function addGestureListeners() {
  GESTURES.forEach((g) => document.addEventListener(g, onGesture, true));
}
function removeGestureListeners() {
  GESTURES.forEach((g) => document.removeEventListener(g, onGesture, true));
}

/* ---------------- Comandos ---------------- */

export async function play(fade = 2.5) {
  const c = getAudioContext();
  if (!c) return;
  wantsMusic = true;
  savePrefs();
  if (c.state !== "running") {
    // Se o navegador bloquear, resume() fica pendente até a pessoa interagir com a página.
    const ok = await Promise.race([
      c.resume().then(() => true, () => false),
      new Promise<boolean>((r) => window.setTimeout(() => r(false), 400)),
    ]);
    if (!ok || (c.state as AudioContextState) !== "running") {
      if (!wantsMusic) return;
      set({ status: "waiting" });
      addGestureListeners();
      return;
    }
  }
  if (!wantsMusic) return;
  removeGestureListeners();
  if (state.status === "playing" && current) return;
  startTrack(c, fade);
  set({ status: "playing" });
}

export function pause() {
  wantsMusic = false;
  removeGestureListeners();
  stopCurrent(0.5, true);
  set({ status: "off" });
  savePrefs();
}

export function toggle() {
  if (state.status === "playing") pause();
  else void play(1.2);
}

export function next() {
  const c = getAudioContext();
  const index = (state.index + 1) % state.tracks.length;
  pausedFile = null;
  const wasPlaying = state.status === "playing";
  stopCurrent(1.2);
  set({ index });
  savePrefs();
  if (wasPlaying && c) startTrack(c, 1.5);
}

export function setVolume(v: number) {
  const volume = Math.min(1, Math.max(0, v));
  set({ volume });
  const c = getAudioContext();
  if (master && c) master.gain.setTargetAtTime(gainFor(volume), c.currentTime, 0.05);
  savePrefs();
}

/* ---------------- Ciclo de vida (chamado pelo layout do hub) ---------------- */

type FileEntry = { nome: string; url: string };

/** Músicas próprias (pasta `musica/`) entram primeiro na lista; depois a banda da casa. */
async function loadOwnMusic(): Promise<Track[]> {
  try {
    const res = await fetch("/api/musica", { cache: "no-store" });
    if (!res.ok) return [];
    const files = (await res.json()) as FileEntry[];
    return files.map((f) => ({ id: `arquivo:${f.nome}`, title: f.nome.replace(/\.[^.]+$/, ""), subtitle: "Sua música", kind: "file", url: f.url }));
  } catch {
    return [];
  }
}

/** Liga o player. `delayMs`: espera a abertura terminar antes de começar. */
export function initJazz({ delayMs }: { delayMs: number }) {
  if (initialized) return;
  initialized = true;
  const prefs = readPrefs();
  wantsMusic = prefs.ligado;
  const restore = (tracks: Track[]) => {
    const i = prefs.faixa ? tracks.findIndex((t) => t.id === prefs.faixa) : -1;
    return i >= 0 ? i : 0;
  };
  set({ volume: prefs.volume, index: restore(state.tracks) });

  void loadOwnMusic().then((own) => {
    if (!initialized || own.length === 0) return;
    const currentId = state.tracks[state.index]?.id;
    const tracks = [...own, ...houseTracks];
    const keep = tracks.findIndex((t) => t.id === currentId);
    set({ tracks, index: state.status === "off" && !current ? restore(tracks) : Math.max(0, keep) });
  });

  if (!wantsMusic) return;
  startTimer = window.setTimeout(() => {
    startTimer = null;
    void play(delayMs > 1000 ? 4 : 2.5);
  }, delayMs);
}

/** Saiu do hub (ex.: logout): silencia sem mudar a preferência. */
export function disposeJazz() {
  initialized = false;
  if (startTimer !== null) window.clearTimeout(startTimer);
  startTimer = null;
  removeGestureListeners();
  stopCurrent(0.3);
  pausedFile = null;
  set({ status: "off" });
}
