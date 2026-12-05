import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HOUSE_TRACKS } from "@/lib/jazz/tracks";
import { bassNote, CHORD_TONES, parseChord, parseProgression, voiceChord, walkingBar } from "@/lib/jazz/theory";
import { listMusic, safeAudioPath } from "@/modules/musica/files";

describe("teoria do jazz gerado", () => {
  it("entende as cifras", () => {
    expect(parseChord("F#m7b5")).toMatchObject({ root: 6, q: "m7b5" });
    expect(parseChord("Bb7")).toMatchObject({ root: 10, q: "7" });
    expect(parseChord("Ebmaj7")).toMatchObject({ root: 3, q: "maj7" });
    expect(() => parseChord("H7")).toThrow();
    expect(() => parseChord("Csus4")).toThrow();
  });

  it("todas as faixas da banda da casa têm harmonia válida", () => {
    for (const t of HOUSE_TRACKS) {
      const bars = parseProgression(t.progression);
      expect(bars.length).toBeGreaterThan(4);
      // Cerca de 3 minutos cada.
      const seconds = (bars.length * t.choruses * 4 * 60) / t.bpm;
      expect(seconds).toBeGreaterThan(120);
      expect(seconds).toBeLessThan(260);
    }
    expect(new Set(HOUSE_TRACKS.map((t) => t.id)).size).toBe(HOUSE_TRACKS.length);
  });

  it("vozes do piano ficam no meio do teclado e andam pouco entre acordes", () => {
    let prev: number[] | null = null;
    for (const bar of parseProgression(HOUSE_TRACKS[0].progression)) {
      for (const ch of bar) {
        const v = voiceChord(ch, prev);
        expect(v).toHaveLength(4);
        expect(Math.min(...v)).toBeGreaterThanOrEqual(50);
        expect(Math.max(...v)).toBeLessThanOrEqual(79);
        if (prev) expect(Math.abs(v[0] - prev[0])).toBeLessThanOrEqual(9);
        prev = v;
      }
    }
  });

  it("baixo caminha na extensão do contrabaixo, com a fundamental no tempo 1", () => {
    const [bar, nextBar] = parseProgression("Gm7 C7 | Fmaj7");
    for (let i = 0; i < 50; i++) {
      const line = walkingBar(bar, nextBar[0], 38);
      expect(line).toHaveLength(4);
      expect(line[0] % 12).toBe(7); // Sol
      expect(line[2] % 12).toBe(0); // Dó
      for (const n of line) {
        expect(n).toBeGreaterThanOrEqual(28);
        expect(n).toBeLessThanOrEqual(48);
      }
    }
    const one = walkingBar(parseProgression("Dm9")[0], parseChord("G7"), 40);
    expect(CHORD_TONES.m9.map((t) => (2 + t) % 12)).toContain(one[1] % 12);
    expect(bassNote(0, 40)).toBe(36);
  });
});

describe("pasta de músicas próprias", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cavour-musica-"));
  beforeAll(() => {
    process.env.MUSIC_DIR = dir;
    for (const f of ["02 Noite.mp3", "01 Tarde.m4a", "capa.jpg", ".oculto.mp3", "10 Fim.MP3"]) fs.writeFileSync(path.join(dir, f), "x");
  });
  afterAll(() => {
    delete process.env.MUSIC_DIR;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("lista só áudio, em ordem natural", async () => {
    expect(await listMusic()).toEqual(["01 Tarde.m4a", "02 Noite.mp3", "10 Fim.MP3"]);
  });

  it("recusa caminhos fora da pasta e arquivos que não são áudio", () => {
    expect(safeAudioPath("../.env.local")).toBeNull();
    expect(safeAudioPath("../../musica.mp3")).toBeNull();
    expect(safeAudioPath("sub/musica.mp3")).toBeNull();
    expect(safeAudioPath("capa.jpg")).toBeNull();
    expect(safeAudioPath("")).toBeNull();
    expect(safeAudioPath("02 Noite.mp3")).toBe(path.join(dir, "02 Noite.mp3"));
  });
});
