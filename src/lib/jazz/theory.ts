/**
 * Teoria básica para o jazz gerado: acordes cifrados, vozes do piano, notas do baixo e escalas da melodia.
 * Tudo puro (sem áudio), para poder ser testado.
 */

export type Quality = "maj7" | "6/9" | "m7" | "m9" | "m6" | "7" | "13" | "7alt" | "m7b5";
export type Chord = { root: number; q: Quality; symbol: string };
/** Um compasso: um ou dois acordes (divididos igualmente nos 4 tempos). */
export type Bar = Chord[];

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Vozes "sem fundamental" (como pianistas de jazz tocam com baixista), em duas posições A e B. */
const VOICINGS: Record<Quality, [number[], number[]]> = {
  maj7: [[4, 7, 11, 14], [11, 14, 16, 19]],
  "6/9": [[4, 7, 9, 14], [9, 14, 16, 19]],
  m7: [[3, 7, 10, 14], [10, 14, 15, 19]],
  m9: [[3, 7, 10, 14], [10, 14, 15, 19]],
  m6: [[3, 7, 9, 14], [9, 14, 15, 19]],
  "7": [[4, 9, 10, 14], [10, 14, 16, 21]],
  "13": [[4, 9, 10, 14], [10, 14, 16, 21]],
  "7alt": [[4, 8, 10, 13], [10, 13, 16, 20]],
  m7b5: [[0, 3, 6, 10], [6, 10, 12, 15]],
};

export const CHORD_TONES: Record<Quality, number[]> = {
  maj7: [0, 4, 7, 11],
  "6/9": [0, 4, 7, 9],
  m7: [0, 3, 7, 10],
  m9: [0, 3, 7, 10],
  m6: [0, 3, 7, 9],
  "7": [0, 4, 7, 10],
  "13": [0, 4, 7, 10],
  "7alt": [0, 4, 8, 10],
  m7b5: [0, 3, 6, 10],
};

export const SCALES: Record<Quality, number[]> = {
  maj7: [0, 2, 4, 7, 9, 11],
  "6/9": [0, 2, 4, 7, 9, 11],
  m7: [0, 2, 3, 5, 7, 9, 10],
  m9: [0, 2, 3, 5, 7, 9, 10],
  m6: [0, 2, 3, 5, 7, 9, 11],
  "7": [0, 2, 4, 7, 9, 10],
  "13": [0, 2, 4, 7, 9, 10],
  "7alt": [0, 1, 3, 4, 6, 8, 10],
  m7b5: [0, 1, 3, 5, 6, 8, 10],
};

/** "Am7b5" → { root: 9, q: "m7b5" }. */
export function parseChord(symbol: string): Chord {
  const m = /^([A-G])(#|b)?(.*)$/.exec(symbol.trim());
  if (!m) throw new Error(`Acorde inválido: ${symbol}`);
  const root = (NOTE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
  const q = m[3] as Quality;
  if (!(q in VOICINGS)) throw new Error(`Tipo de acorde desconhecido: ${symbol}`);
  return { root, q, symbol };
}

/** "Gm7 C7 | Fmaj7" → compassos. */
export function parseProgression(text: string): Bar[] {
  return text
    .split("|")
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => b.split(/\s+/).map(parseChord));
}

export const midiToFreq = (m: number) => 440 * 2 ** ((m - 69) / 12);

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Escolhe a posição (A ou B) e a oitava mais próximas da anterior, para o piano "caminhar" pouco entre acordes,
 * como um pianista faria. Fica em torno do Ré central.
 */
export function voiceChord(chord: Chord, previous: number[] | null, center = 62): number[] {
  const target = previous ? avg(previous) : center;
  let best: number[] = [];
  let bestScore = Infinity;
  for (const form of VOICINGS[chord.q]) {
    for (let oct = 3; oct <= 6; oct++) {
      const notes = form.map((o) => oct * 12 + chord.root + o);
      const mean = avg(notes);
      if (notes[0] < 50 || notes[notes.length - 1] > 79) continue;
      const score = Math.abs(mean - target) + Math.abs(mean - center) * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = notes;
      }
    }
  }
  return best;
}

/** Nota do baixo mais próxima de `near` com a classe pedida, dentro da extensão do contrabaixo (Mi1 a Dó3). */
export function bassNote(pitchClass: number, near: number, low = 28, high = 48): number {
  let best = -1;
  for (let n = low; n <= high; n++) {
    if (n % 12 !== pitchClass) continue;
    if (best < 0 || Math.abs(n - near) < Math.abs(best - near)) best = n;
  }
  return best;
}

/**
 * Linha de baixo "andando" (4 semínimas por compasso): fundamental no 1, notas do acorde no meio e,
 * no último tempo, uma nota de aproximação cromática para o próximo acorde.
 */
export function walkingBar(bar: Bar, next: Chord, prev: number, rand = Math.random): number[] {
  const out: number[] = [];
  const perChord = 4 / bar.length;
  let last = prev;
  bar.forEach((chord, ci) => {
    const root = bassNote(chord.root, last);
    out.push(root);
    last = root;
    for (let k = 1; k < perChord; k++) {
      const isLast = ci === bar.length - 1 && k === perChord - 1;
      if (isLast) {
        const nextRoot = bassNote(next.root, last);
        const approach = rand() < 0.5 ? nextRoot + 1 : nextRoot - 1;
        out.push(Math.min(48, Math.max(28, rand() < 0.75 ? approach : nextRoot + 7 > 48 ? nextRoot - 5 : nextRoot + 7)));
      } else {
        const tones = CHORD_TONES[chord.q].slice(1).map((t) => root + t);
        const up = last < 38 || (last <= 44 && rand() < 0.5);
        const pick = up ? tones[Math.floor(rand() * 2)] : tones[1 + Math.floor(rand() * 2)] - 12;
        out.push(Math.min(48, Math.max(28, pick)));
      }
      last = out[out.length - 1];
    }
  });
  return out;
}

/** Notas da escala do acorde dentro de uma extensão (para a melodia). */
export function scaleNotes(chord: Chord, low: number, high: number): number[] {
  const scale = SCALES[chord.q];
  const out: number[] = [];
  for (let n = low; n <= high; n++) if (scale.includes((n - chord.root + 120) % 12)) out.push(n);
  return out;
}

export function isChordTone(chord: Chord, note: number) {
  return CHORD_TONES[chord.q].includes((note - chord.root + 120) % 12);
}
