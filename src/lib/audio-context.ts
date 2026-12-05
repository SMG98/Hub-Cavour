/**
 * Um único AudioContext para o hub inteiro (abertura e jazz de fundo).
 * Navegadores só liberam o som depois de um gesto da pessoa; como o contexto é o mesmo,
 * o que foi liberado no envio do login vale também para o jazz.
 */

type Win = Window & { webkitAudioContext?: typeof AudioContext };

let ctx: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? (window as Win).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  return ctx;
}

/** O contexto já existe e está tocando? (sem criar um novo) */
export function isAudioRunning() {
  return ctx?.state === "running";
}
