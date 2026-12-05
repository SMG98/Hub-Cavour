import type { GeneratedTrack } from "@/lib/jazz/engine";

/**
 * Faixas da "banda da casa". As harmonias são progressões comuns do jazz (ii–V–I e afins), escritas aqui;
 * piano, baixo, bateria e vibrafone improvisam por cima a cada vez. Cada faixa dura cerca de 3 minutos.
 */
export const HOUSE_TRACKS: GeneratedTrack[] = [
  {
    id: "noite-na-cavour",
    title: "Noite na Cavour",
    subtitle: "Swing · quarteto",
    bpm: 112,
    feel: "swing",
    progression:
      "Gm7 C7 | Fmaj7 | Am7b5 D7alt | Gm7 | Bbm7 Eb7 | Am7 D7 | Gm7 C7 | Fmaj7 D7alt | " +
      "Cm7 F7 | Bbmaj7 | Bbm7 Eb7 | Am7 | Abm7 Db7 | Gm7 C7 | Fmaj7 D7alt | Gm7 C7",
    choruses: 5,
    melody: true,
  },
  {
    id: "couro-e-fumaca",
    title: "Couro e Fumaça",
    subtitle: "Balada · vassourinha",
    bpm: 64,
    feel: "ballad",
    progression: "Ebmaj7 Cm7 | Fm7 Bb7 | Gm7 C7alt | Fm7 Bb7 | Abmaj7 | Abm7 Db7 | Gm7 C7alt | Fm7 Bb7",
    choruses: 6,
    melody: true,
  },
  {
    id: "bossa-do-atelie",
    title: "Bossa do Ateliê",
    subtitle: "Bossa nova · trio",
    bpm: 128,
    feel: "bossa",
    progression:
      "Am9 | D13 | Gmaj7 | Cmaj7 | F#m7b5 | B7alt | Em9 | Em9 | Am9 | D13 | Bm7 | E7alt | Am9 | D13 | Gmaj7 | B7alt",
    choruses: 6,
    melody: true,
  },
  {
    id: "madrugada-em-tinta",
    title: "Madrugada em Tinta",
    subtitle: "Swing lento · vinil",
    bpm: 92,
    feel: "swing",
    progression: "Dm9 | Em7b5 A7alt | Dm9 | Dm9 | Gm9 | C7 | Fmaj7 | Bbmaj7 | Em7b5 | A7alt | Dm9 | Em7b5 A7alt",
    choruses: 6,
    vinyl: true,
  },
];
