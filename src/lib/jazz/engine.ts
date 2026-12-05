/**
 * Banda de jazz gerada ao vivo pelo navegador (Web Audio): piano elétrico, contrabaixo, bateria de vassourinha
 * e, em algumas faixas, um vibrafone improvisando. Nada é gravado nem baixado, então não há direito autoral
 * envolvido: cada vez que uma faixa toca, ela é improvisada de novo sobre a mesma harmonia.
 *
 * Funciona como um sequenciador: a cada 50 ms olha um pouco à frente e agenda o próximo compasso.
 */

import {
  type Bar,
  type Chord,
  isChordTone,
  midiToFreq,
  parseProgression,
  scaleNotes,
  voiceChord,
  walkingBar,
} from "@/lib/jazz/theory";

export type Feel = "swing" | "ballad" | "bossa";

export type GeneratedTrack = {
  id: string;
  title: string;
  subtitle: string;
  bpm: number;
  feel: Feel;
  /** Cifras separadas por "|" (um compasso cada). */
  progression: string;
  /** Quantas voltas na harmonia antes de passar para a próxima faixa. */
  choruses: number;
  /** Vibrafone improvisando por cima. */
  melody?: boolean;
  /** Chiado leve de vinil. */
  vinyl?: boolean;
};

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/* ---------------- Amostras sintetizadas uma vez por contexto ---------------- */

type Samples = { noise: AudioBuffer; ride: AudioBuffer; chick: AudioBuffer; impulse: AudioBuffer; crackle: AudioBuffer };
const sampleCache = new WeakMap<BaseAudioContext, Samples>();

function makeSamples(c: BaseAudioContext): Samples {
  const cached = sampleCache.get(c);
  if (cached) return cached;
  const sr = c.sampleRate;

  const noise = c.createBuffer(1, sr * 2, sr);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  // Prato de condução: muitos parciais metálicos inarmônicos com decaimento longo + ataque de ruído.
  const metal = (seconds: number, tau: number, partials: number, lo: number, hi: number) => {
    const buf = c.createBuffer(1, Math.ceil(sr * seconds), sr);
    const d = buf.getChannelData(0);
    for (let p = 0; p < partials; p++) {
      const f = rnd(lo, hi);
      const amp = rnd(0.2, 1) / partials;
      const ph = Math.random() * Math.PI * 2;
      const decay = tau * rnd(0.6, 1.3);
      const w = (2 * Math.PI * f) / sr;
      for (let i = 0; i < d.length; i++) d[i] += amp * Math.sin(w * i + ph) * Math.exp(-i / sr / decay);
    }
    for (let i = 0; i < d.length; i++) d[i] += (Math.random() * 2 - 1) * 0.35 * Math.exp(-i / sr / 0.012);
    return buf;
  };
  const ride = metal(1.8, 0.55, 48, 2800, 9500);
  const chick = metal(0.15, 0.03, 24, 3500, 9000);

  // Sala: resposta ao impulso feita de ruído que decai e escurece (reverb suave de clube pequeno).
  const len = Math.ceil(sr * 2.4);
  const impulse = c.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const k = 0.25 + 0.7 * Math.exp(-t / 0.6); // fica mais escuro com o tempo
      lp += k * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * Math.exp(-t / 0.55) * (t < 0.012 ? t / 0.012 : 1);
    }
  }

  // Vinil: estalinhos esparsos + chiado bem baixo.
  const crackle = c.createBuffer(1, sr * 4, sr);
  const cd = crackle.getChannelData(0);
  for (let i = 0; i < cd.length; i++) {
    cd[i] = (Math.random() * 2 - 1) * 0.02;
    if (Math.random() < 0.00025) {
      const amp = rnd(0.2, 0.7) * (Math.random() < 0.5 ? -1 : 1);
      for (let j = 0; j < 40 && i + j < cd.length; j++) cd[i + j] += amp * Math.exp(-j / 6);
    }
  }

  const s = { noise, ride, chick, impulse, crackle };
  sampleCache.set(c, s);
  return s;
}

/* ---------------- A banda ---------------- */

export class JazzBand {
  private c: BaseAudioContext;
  private track: GeneratedTrack;
  private bars: Bar[];
  private s: Samples;
  readonly output: GainNode;
  private piano: GainNode;
  private bass: GainNode;
  private drums: GainNode;
  private vibes: GainNode;
  private reverb: GainNode;
  private lfos: OscillatorNode[] = [];
  private vinylSrc: AudioBufferSourceNode | null = null;
  private timer: number | null = null;
  private barIndex = 0;
  private nextBarTime = 0;
  private lastVoicing: number[] | null = null;
  private lastBass = 38;
  private anticipated = false;
  private melodyRest = 1;
  private melodyNote = 74;
  private ended = false;
  onEnd: (() => void) | null = null;

  constructor(c: BaseAudioContext, destination: AudioNode, track: GeneratedTrack) {
    this.c = c;
    this.track = track;
    this.bars = parseProgression(track.progression);
    this.s = makeSamples(c);

    this.output = c.createGain();
    this.output.gain.value = 1;
    // Calor geral: corta o agudo mais áspero.
    const warm = c.createBiquadFilter();
    warm.type = "lowpass";
    warm.frequency.value = track.vinyl ? 5200 : 8500;
    warm.connect(this.output);
    this.output.connect(destination);

    const conv = c.createConvolver();
    conv.buffer = this.s.impulse;
    this.reverb = c.createGain();
    this.reverb.gain.value = 1;
    const ret = c.createGain();
    ret.gain.value = 0.55;
    this.reverb.connect(conv).connect(ret).connect(warm);

    const bus = (gain: number, pan: number, send: number) => {
      const g = c.createGain();
      g.gain.value = gain;
      const p = c.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(warm);
      const sg = c.createGain();
      sg.gain.value = send;
      p.connect(sg).connect(this.reverb);
      return { g, p };
    };

    // Piano elétrico com "auto-pan" lento, típico do Rhodes.
    const pn = bus(1.6, 0, 0.28);
    this.piano = pn.g;
    const trem = c.createOscillator();
    trem.frequency.value = 3.1;
    const tremDepth = c.createGain();
    tremDepth.gain.value = 0.28;
    trem.connect(tremDepth).connect(pn.p.pan);
    trem.start();
    this.lfos.push(trem);

    this.bass = bus(0.42, -0.08, 0.08).g;
    this.drums = bus(2.1, 0.22, 0.2).g;

    // Vibrafone: tremolo do motor das palhetas.
    const vb = bus(1.5, -0.3, 0.4);
    this.vibes = c.createGain();
    this.vibes.gain.value = 0.85;
    this.vibes.connect(vb.g);
    const vlfo = c.createOscillator();
    vlfo.frequency.value = 5.2;
    const vdepth = c.createGain();
    vdepth.gain.value = 0.2;
    vlfo.connect(vdepth).connect(this.vibes.gain);
    vlfo.start();
    this.lfos.push(vlfo);

    if (track.vinyl) {
      const src = c.createBufferSource();
      src.buffer = this.s.crackle;
      src.loop = true;
      const hp = c.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 900;
      const g = c.createGain();
      g.gain.value = 0.32;
      src.connect(hp).connect(g).connect(this.output);
      src.start();
      this.vinylSrc = src;
    }
  }

  private get beat() {
    return 60 / this.track.bpm;
  }

  /** Posição em tempos (ex.: 1.5 = "e" do 2) → segundos, com o balanço do swing. */
  private at(barStart: number, pos: number, human = 0.008) {
    const whole = Math.floor(pos);
    const frac = pos - whole;
    const ratio = this.track.feel === "bossa" ? 0.5 : this.track.feel === "ballad" ? 0.62 : 0.66;
    const f = frac === 0.5 ? ratio : frac;
    return barStart + (whole + f) * this.beat + rnd(-human, human);
  }

  start(when = this.c.currentTime + 0.1) {
    this.nextBarTime = when;
    this.tick();
    this.timer = window.setInterval(() => this.tick(), 50);
  }

  /** Para de agendar e some em `fade` segundos. */
  stop(fade = 0.4) {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    const now = this.c.currentTime;
    const g = this.output.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + fade);
    window.setTimeout(() => {
      this.lfos.forEach((o) => o.stop());
      this.vinylSrc?.stop();
      this.output.disconnect();
    }, (fade + 0.2) * 1000);
  }

  private tick() {
    this.scheduleUntil(this.c.currentTime + 0.9);
  }

  /** Agenda os compassos que começam antes de `limit` (também usado para gravar prévias offline). */
  scheduleUntil(limit: number) {
    const total = this.bars.length * this.track.choruses;
    while (this.nextBarTime < limit) {
      if (this.barIndex >= total) {
        if (!this.ended) {
          this.ended = true;
          this.playEnding(this.nextBarTime);
          window.setTimeout(() => this.onEnd?.(), Math.max(0, (this.nextBarTime - this.c.currentTime) * 1000) + 3500);
        }
        return;
      }
      this.scheduleBar(this.barIndex, this.nextBarTime);
      this.nextBarTime += 4 * this.beat;
      this.barIndex++;
    }
  }

  private barAt(i: number) {
    return this.bars[i % this.bars.length];
  }

  private scheduleBar(i: number, t0: number) {
    const bar = this.barAt(i);
    const next = this.barAt(i + 1);
    const chordAt = (pos: number): Chord => bar[Math.min(bar.length - 1, Math.floor(pos / (4 / bar.length)))];
    const feel = this.track.feel;

    this.scheduleDrums(i, t0);
    this.scheduleBass(bar, next[0], t0);
    this.scheduleComping(bar, next[0], chordAt, t0);
    if (this.track.melody) this.scheduleMelody(chordAt, t0, feel);
  }

  /* ---------------- Bateria ---------------- */

  private scheduleDrums(i: number, t0: number) {
    const feel = this.track.feel;
    if (feel === "swing") {
      // "Ding, ding-ga-ding, ding-ga": o prato de condução clássico.
      for (const [pos, v] of [[0, 0.55], [1, 0.8], [1.5, 0.4], [2, 0.55], [3, 0.8], [3.5, 0.4]] as const)
        this.ride(this.at(t0, pos, 0.004), v * rnd(0.85, 1.1));
      this.chick(this.at(t0, 1), 0.6);
      this.chick(this.at(t0, 3), 0.6);
      for (let b = 0; b < 4; b++) this.kick(this.at(t0, b), 0.18);
      if (Math.random() < 0.35) this.brushTap(this.at(t0, pick([1.5, 2.5, 3.5])), rnd(0.15, 0.3));
    } else if (feel === "ballad") {
      // Vassourinha circulando na caixa + toques nos tempos 2 e 4.
      for (let b = 0; b < 4; b++) this.brushSwish(this.at(t0, b, 0.01), this.beat * 0.95, b % 2 ? 0.16 : 0.22);
      this.brushTap(this.at(t0, 1), 0.38);
      this.brushTap(this.at(t0, 3), 0.38);
      this.ride(this.at(t0, 0), 0.3);
      this.kick(this.at(t0, 0), 0.22);
    } else {
      // Bossa: aro da caixa em padrão de 2 compassos, ganzá nas colcheias e bumbo "1 . . e 3 . . e".
      const rims = i % 2 === 0 ? [0, 1.5, 3] : [1, 2.5];
      rims.forEach((p) => this.rim(this.at(t0, p, 0.004), 0.5));
      for (let k = 0; k < 8; k++) this.shaker(this.at(t0, k / 2, 0.005), k % 2 ? 0.22 : 0.13);
      for (const p of [0, 1.5, 2, 3.5]) this.kick(this.at(t0, p), p % 1 ? 0.25 : 0.4);
      this.chick(this.at(t0, 1), 0.25);
      this.chick(this.at(t0, 3), 0.25);
    }
  }

  private playBuffer(buf: AudioBuffer, t: number, gain: number, out: AudioNode, rate = 1, filter?: BiquadFilterNode) {
    const src = this.c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.c.createGain();
    g.gain.value = gain;
    if (filter) src.connect(filter).connect(g);
    else src.connect(g);
    g.connect(out);
    src.start(t);
    return { src, g };
  }

  private ride(t: number, v: number) {
    const hp = this.c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2500;
    this.playBuffer(this.s.ride, t, 0.16 * v, this.drums, rnd(0.97, 1.03), hp);
  }

  private chick(t: number, v: number) {
    this.playBuffer(this.s.chick, t, 0.22 * v, this.drums);
  }

  private kick(t: number, v: number) {
    const o = this.c.createOscillator();
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    const g = this.c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g).connect(this.drums);
    o.start(t);
    o.stop(t + 0.3);
  }

  private noiseHit(t: number, dur: number, type: BiquadFilterType, freq: number, q: number, peak: number, attack: number) {
    const f = this.c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const { src, g } = this.playBuffer(this.s.noise, t, 0, this.drums, 1, f);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.stop(t + dur + 0.02);
  }

  private brushTap(t: number, v: number) {
    this.noiseHit(t, 0.16, "bandpass", 2400, 0.7, 0.35 * v, 0.004);
  }

  private brushSwish(t: number, dur: number, v: number) {
    this.noiseHit(t, dur, "bandpass", rnd(1800, 2600), 0.6, 0.12 * v, dur * 0.45);
  }

  private shaker(t: number, v: number) {
    this.noiseHit(t, 0.07, "highpass", 6500, 0.7, 0.2 * v, 0.012);
  }

  private rim(t: number, v: number) {
    this.noiseHit(t, 0.05, "bandpass", 1800, 4, 0.6 * v, 0.001);
    const o = this.c.createOscillator();
    o.frequency.value = 820;
    const g = this.c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12 * v, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(g).connect(this.drums);
    o.start(t);
    o.stop(t + 0.05);
  }

  /* ---------------- Contrabaixo ---------------- */

  private scheduleBass(bar: Bar, next: Chord, t0: number) {
    const feel = this.track.feel;
    if (feel === "swing") {
      const line = walkingBar(bar, next, this.lastBass);
      line.forEach((n, k) => this.bassNote(n, this.at(t0, k, 0.006), this.beat * 0.92, k === 0 ? 0.95 : 0.8));
      this.lastBass = line[3];
    } else if (feel === "ballad") {
      const line = walkingBar(bar, next, this.lastBass);
      // Semibreves/mínimas: fundamental e uma nota de passagem no 3.
      this.bassNote(line[0], this.at(t0, 0), this.beat * 1.95, 0.9);
      this.bassNote(bar.length > 1 ? line[2] : line[Math.random() < 0.5 ? 2 : 3], this.at(t0, 2), this.beat * 1.9, 0.75);
      this.lastBass = line[2];
    } else {
      bar.forEach((ch, ci) => {
        const off = ci * (4 / bar.length);
        const root = walkingBar([ch], next, this.lastBass)[0];
        const fifth = root + 7 > 48 ? root - 5 : root + 7;
        if (bar.length === 1) {
          this.bassNote(root, this.at(t0, 0), this.beat * 1.4, 0.95);
          this.bassNote(root, this.at(t0, 1.5), this.beat * 0.4, 0.55);
          this.bassNote(fifth, this.at(t0, 2), this.beat * 1.4, 0.85);
          this.bassNote(fifth, this.at(t0, 3.5), this.beat * 0.4, 0.55);
        } else {
          this.bassNote(root, this.at(t0, off), this.beat * 1.4, 0.95);
          this.bassNote(fifth, this.at(t0, off + 1.5), this.beat * 0.4, 0.6);
        }
        this.lastBass = root;
      });
    }
  }

  private bassNote(midi: number, t: number, dur: number, v: number) {
    const f = midiToFreq(midi);
    const c = this.c;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(1100, t);
    lp.frequency.exponentialRampToValueAtTime(420, t + 0.25);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.42 * v, t + 0.01);
    g.gain.setTargetAtTime(0.12 * v, t + 0.01, 0.35);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.05);
    lp.connect(g).connect(this.bass);
    // Grave + um harmônico para aparecer até em caixinha de notebook.
    for (const [mult, type, amp] of [[1, "triangle", 1], [1, "sine", 0.9], [2, "sine", 0.28]] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      const og = c.createGain();
      og.gain.value = amp;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(t + dur + 0.3);
    }
  }

  /* ---------------- Piano elétrico ---------------- */

  private scheduleComping(bar: Bar, next: Chord, chordAt: (pos: number) => Chord, t0: number) {
    const feel = this.track.feel;
    const skipDownbeat = this.anticipated;
    this.anticipated = false;
    let hits: [number, number][];
    if (feel === "swing") {
      hits = pick([
        [[0, 1.3]],
        [[0, 0.6], [1.5, 1.2]],
        [[1, 0.5], [2.5, 1.2]],
        [[0, 0.4], [2, 1.4]],
        [[1.5, 1.0], [3.5, 1.5]],
        [[0.5, 0.4], [2, 0.4], [3.5, 1.5]],
        [[2.5, 1.4]],
      ]);
      if (bar.length > 1) hits = [[0, 0.9], [2, 1.2]].concat(Math.random() < 0.3 ? [[3.5, 1.5]] : []) as [number, number][];
    } else if (feel === "ballad") {
      hits = bar.length > 1 ? [[0, 1.9], [2, 1.9]] : Math.random() < 0.4 ? [[0, 2.4], [2.5, 1.4]] : [[0, 3.8]];
    } else {
      hits = bar.length > 1 ? [[0, 0.5], [1.5, 0.4], [2, 0.5], [3.5, 0.4]] : pick([[[0, 0.5], [1.5, 0.5], [3, 0.5]], [[1, 0.5], [2.5, 0.9]]]);
    }

    for (const [pos, dur] of hits) {
      if (skipDownbeat && pos === 0) continue;
      const anticip = pos === 3.5 && dur > 1;
      const chord = anticip ? next : chordAt(pos);
      if (anticip) this.anticipated = true;
      const voicing = voiceChord(chord, this.lastVoicing);
      this.lastVoicing = voicing;
      const t = this.at(t0, pos);
      const vel = rnd(0.55, 0.85) * (feel === "bossa" ? 0.8 : 1);
      const roll = feel === "ballad" ? 0.045 : 0.008;
      voicing.forEach((n, k) => this.rhodes(n, t + k * roll * rnd(0.6, 1.2), dur * this.beat, vel * rnd(0.85, 1)));
      // Na balada, a mão esquerda toca a fundamental embaixo.
      if (feel === "ballad" && pos === 0) this.rhodes(48 + chord.root - (chord.root > 7 ? 12 : 0), t - 0.02, dur * this.beat, vel * 0.7);
    }
  }

  private rhodes(midi: number, t: number, dur: number, v: number) {
    const c = this.c;
    const f = midiToFreq(midi);
    const car = c.createOscillator();
    car.frequency.value = f;
    // FM simples: o "tine" do Rhodes, mais brilhante no ataque.
    const mod = c.createOscillator();
    mod.frequency.value = f;
    const idx = c.createGain();
    idx.gain.setValueAtTime(f * 1.6 * v, t);
    idx.gain.setTargetAtTime(f * 0.25, t, 0.25);
    mod.connect(idx).connect(car.frequency);
    const bell = c.createOscillator();
    bell.frequency.value = f * 4.02;
    const bg = c.createGain();
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.exponentialRampToValueAtTime(0.025 * v, t + 0.003);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    const g = c.createGain();
    const peak = 0.075 * v * (midi < 60 ? 1.15 : 1);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    g.gain.setTargetAtTime(peak * 0.25, t + 0.006, 0.9);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.09);
    car.connect(g).connect(this.piano);
    bell.connect(bg).connect(this.piano);
    const end = t + dur + 0.6;
    for (const o of [car, mod, bell]) {
      o.start(t);
      o.stop(end);
    }
  }

  /* ---------------- Vibrafone ---------------- */

  private scheduleMelody(chordAt: (pos: number) => Chord, t0: number, feel: Feel) {
    if (this.melodyRest > 0) {
      this.melodyRest--;
      return;
    }
    // Frase de 1 a 2 compassos, depois descansa (pergunta e resposta com o piano).
    const grid = feel === "ballad" ? [0, 1, 1.5, 2, 3, 3.5] : [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5];
    const density = feel === "ballad" ? 0.42 : feel === "bossa" ? 0.4 : 0.5;
    const positions = grid.filter(() => Math.random() < density);
    if (positions.length === 0) return;
    positions.forEach((pos, k) => {
      const chord = chordAt(pos);
      const notes = scaleNotes(chord, 64, 86);
      let idx = notes.findIndex((n) => n >= this.melodyNote);
      if (idx < 0) idx = notes.length - 1;
      idx = Math.max(0, Math.min(notes.length - 1, idx + pick([-2, -1, -1, 1, 1, 2, 3, -3])));
      let note = notes[idx];
      // Tempos fortes e a última nota caem em nota do acorde.
      const strong = Number.isInteger(pos) || k === positions.length - 1;
      if (strong && !isChordTone(chord, note)) {
        const up = notes[idx + 1];
        note = up !== undefined && isChordTone(chord, up) ? up : notes[Math.max(0, idx - 1)];
      }
      this.melodyNote = note;
      const nextPos = positions[k + 1] ?? 4.5;
      const dur = (k === positions.length - 1 ? rnd(1, 2) : nextPos - pos) * this.beat;
      this.vibe(note, this.at(t0, pos, 0.012), dur, rnd(0.6, 1) * (Number.isInteger(pos) ? 1 : 0.8));
    });
    if (Math.random() < 0.55) this.melodyRest = 1 + Math.floor(Math.random() * 2);
  }

  private vibe(midi: number, t: number, dur: number, v: number) {
    const c = this.c;
    const f = midiToFreq(midi);
    const g = c.createGain();
    const peak = 0.09 * v;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
    g.gain.setTargetAtTime(peak * 0.2, t + 0.004, 0.8);
    g.gain.setTargetAtTime(0.0001, t + Math.max(dur, 0.2), 0.25);
    g.connect(this.vibes);
    const end = t + Math.max(dur, 0.2) + 1.2;
    for (const [mult, amp, decay] of [[1, 1, 0], [4, 0.12, 0.25], [10, 0.03, 0.06]] as const) {
      const o = c.createOscillator();
      o.frequency.value = f * mult;
      const og = c.createGain();
      if (decay) {
        og.gain.setValueAtTime(amp, t);
        og.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      } else og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(end);
    }
  }

  /* ---------------- Final ---------------- */

  private playEnding(t: number) {
    const first = this.barAt(0)[0];
    const voicing = voiceChord(first, this.lastVoicing);
    voicing.forEach((n, k) => this.rhodes(n, t + k * 0.05, 3, 0.7));
    this.bassNote(walkingBar([first], first, this.lastBass)[0], t, 3, 0.9);
    this.ride(t, 0.7);
    this.kick(t, 0.35);
  }
}
