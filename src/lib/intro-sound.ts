/**
 * Som da abertura do hub, gerado na hora pelo navegador (Web Audio): nada de arquivo de áudio nem licença.
 * Ritmo casado com a animação de 4 s (src/app/globals.css, .hub-intro*):
 *   0,1 s  sopro grave enquanto o brasão se desenha
 *   1,15 s acorde quente quando o brasão ganha a cor prata
 *   1,6 s  brilho cristalino junto com o reflexo
 *   3,0 s  sopro suave na saída para o painel
 *
 * Navegadores só deixam tocar som depois de um gesto da pessoa. Por isso o áudio é "destravado" no envio do
 * login (primeIntroSound) e reaproveitado na abertura. Se o navegador recusar, a abertura segue em silêncio.
 */

const MUTE_KEY = "cavour_intro_mudo";

type Win = Window & { webkitAudioContext?: typeof AudioContext };

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function getContext(): AudioContext | null {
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

export function isIntroMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setIntroMuted(muted: boolean) {
  try {
    if (muted) localStorage.setItem(MUTE_KEY, "1");
    else localStorage.removeItem(MUTE_KEY);
  } catch {
    /* sem armazenamento: vale só para esta vez */
  }
  if (muted) stopIntroSound();
}

/** Chamar dentro do clique/envio do login: cria e libera o áudio enquanto o gesto ainda vale. */
export function primeIntroSound() {
  if (isIntroMuted()) return;
  const c = getContext();
  if (c && c.state === "suspended") void c.resume().catch(() => {});
}

/** Liga um ruído filtrado (o "sopro"): volume e brilho sobem e descem no tempo dado. */
function whoosh(c: AudioContext, out: AudioNode, at: number, dur: number, from: number, to: number, peak: number) {
  const len = Math.ceil(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(filter).connect(g).connect(out);
  src.start(at);
  src.stop(at + dur + 0.05);
}

/** Uma nota senoidal com ataque e cauda (sinos, pad e grave). */
function tone(
  c: AudioContext,
  out: AudioNode,
  freq: number,
  at: number,
  attack: number,
  release: number,
  peak: number,
  type: OscillatorType = "sine",
  detune = 0,
) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.detune.value = detune;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + attack + release + 0.05);
}

/** Toca a trilha da abertura. Devolve false se não deu (sem áudio, mudo ou bloqueado pelo navegador). */
export function playIntroSound(): boolean {
  if (isIntroMuted()) return false;
  const c = getContext();
  if (!c) return false;
  if (c.state === "suspended") void c.resume().catch(() => {});
  if (c.state !== "running" && c.state !== "suspended") return false;

  const t = c.currentTime + 0.05;
  master = c.createGain();
  master.gain.value = 0.75;
  // Eco curto e escuro para dar ambiente de sala, sem embolar.
  const delay = c.createDelay(1);
  delay.delayTime.value = 0.23;
  const feedback = c.createGain();
  feedback.gain.value = 0.32;
  const damp = c.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = 2600;
  const wet = c.createGain();
  wet.gain.value = 0.35;
  master.connect(c.destination);
  master.connect(delay);
  delay.connect(damp).connect(feedback).connect(delay);
  damp.connect(wet).connect(c.destination);

  // 1) Traço do brasão: sopro que sobe + grave profundo.
  whoosh(c, master, t + 0.1, 1.6, 180, 1400, 0.22);
  tone(c, master, 55, t + 0.1, 0.9, 1.6, 0.35);
  tone(c, master, 110, t + 0.3, 0.8, 1.4, 0.08, "triangle");

  // 2) Preenchimento prata: acorde quente de Ré (Ré, Lá, Ré, Fá#) com leve desafinação para encorpar.
  const chord = [146.83, 220, 293.66, 369.99];
  chord.forEach((f, i) => {
    tone(c, master!, f, t + 1.15 + i * 0.03, 0.35, 2.2, 0.07, "triangle", -4);
    tone(c, master!, f, t + 1.15 + i * 0.03, 0.35, 2.2, 0.05, "sine", 5);
  });

  // 3) Reflexo: sinos cristalinos em cascata.
  const bells = [1174.66, 1479.98, 1760, 2349.32];
  bells.forEach((f, i) => {
    tone(c, master!, f, t + 1.6 + i * 0.09, 0.008, 1.5, 0.05 - i * 0.006);
    tone(c, master!, f * 2.01, t + 1.6 + i * 0.09, 0.005, 0.5, 0.012);
  });

  // 4) Saída para o painel: sopro que desce.
  whoosh(c, master, t + 2.95, 1.0, 1600, 250, 0.3);
  return true;
}

/** O navegador está de fato tocando? (pode ter recusado por falta de gesto) */
export function isIntroSoundRunning() {
  return ctx?.state === "running";
}

/** Abaixa o som rapidamente (ao pular a abertura ou silenciar). */
export function stopIntroSound() {
  if (!ctx || !master) return;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(0, now + 0.25);
  master = null;
}
