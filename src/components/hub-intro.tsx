"use client";

import { useEffect, useState } from "react";
import { CAVOUR_SHIELD_PATH } from "@/components/logo";
import { HUB_INTRO_COOKIE } from "@/lib/hub-intro";
import { isIntroMuted, isIntroSoundRunning, playIntroSound, setIntroMuted, stopIntroSound } from "@/lib/intro-sound";

/**
 * Abertura do hub logo após o login: o brasão se desenha em traço prateado, ganha preenchimento e um brilho,
 * CAVOUR e HUB surgem e a cortina se abre para o painel (4 s no total).
 * Tem som próprio (src/lib/intro-sound.ts), com botão para silenciar que fica lembrado neste navegador.
 * Só aparece uma vez (o cookie do login é apagado aqui). Clique ou qualquer tecla pula.
 * Quem pede menos movimento no sistema não vê nada (o CSS esconde a abertura e o painel aparece direto).
 */
/** Cada contorno do brasão vira um traço próprio, para que todos se desenhem juntos no mesmo ritmo (em qualquer navegador). */
const SHIELD_STROKES = CAVOUR_SHIELD_PATH.split(/(?=M)/);

export function HubIntro({ name }: { name: string }) {
  const [phase, setPhase] = useState<"playing" | "leaving" | "done">("playing");
  // "off": silenciado pela pessoa; "blocked": navegador não deixou tocar sozinho; "on": tocando.
  const [sound, setSound] = useState<"on" | "off" | "blocked">("off");

  useEffect(() => {
    document.cookie = `${HUB_INTRO_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`;
    // Menos movimento: o CSS já esconde a abertura, então não há o que esperar.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // O som é um extra: se o áudio falhar neste aparelho, a abertura segue normalmente.
    try {
      playIntroSound();
    } catch {
      /* segue sem som */
    }
    const sync = window.setTimeout(
      () => setSound(isIntroMuted() ? "off" : isIntroSoundRunning() ? "on" : "blocked"),
      150,
    );
    const leave = window.setTimeout(() => setPhase("leaving"), 3000);
    // Garantia: some de vez mesmo se o navegador não avisar o fim da animação de saída.
    const done = window.setTimeout(() => setPhase("done"), 4600);
    const skip = () => {
      stopIntroSound();
      setPhase((p) => (p === "playing" ? "leaving" : p));
    };
    window.addEventListener("keydown", skip);
    return () => {
      window.clearTimeout(sync);
      window.clearTimeout(leave);
      window.clearTimeout(done);
      window.removeEventListener("keydown", skip);
    };
  }, []);

  const toggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (sound === "on") {
      setIntroMuted(true);
      setSound("off");
    } else {
      setIntroMuted(false);
      // O som é um extra: se o áudio falhar neste aparelho, a abertura segue normalmente.
    try {
      playIntroSound();
    } catch {
      /* segue sem som */
    }
      setSound("on");
    }
  };

  if (phase === "done") return null;
  const firstName = name.trim().split(/\s+/)[0];

  return (
    <div
      aria-hidden
      data-testid="hub-intro"
      className={`hub-intro ${phase === "leaving" ? "hub-intro-leave" : ""}`}
      onClick={() => {
        stopIntroSound();
        setPhase("leaving");
      }}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && phase === "leaving") setPhase("done");
      }}
    >
      <div className="hub-intro-stage">
        <svg viewBox="-12 -12 588 764" className="hub-intro-shield">
          <defs>
            <linearGradient id="hub-intro-silver" x1="0" y1="0" x2="0.35" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.45" stopColor="#dde1e8" />
              <stop offset="1" stopColor="#9aa1b0" />
            </linearGradient>
            <linearGradient id="hub-intro-sheen" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.5" stopColor="#fff" stopOpacity="0.85" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <clipPath id="hub-intro-clip">
              <path d={CAVOUR_SHIELD_PATH} />
            </clipPath>
          </defs>
          <path d={CAVOUR_SHIELD_PATH} className="hub-intro-fill" fill="url(#hub-intro-silver)" />
          <g className="hub-intro-stroke" fill="none" stroke="#dde1e8" strokeWidth={2.4} strokeLinejoin="round">
            {SHIELD_STROKES.map((d, i) => (
              <path key={i} d={d} pathLength={1} />
            ))}
          </g>
          <g clipPath="url(#hub-intro-clip)">
            <rect className="hub-intro-sheen" x="-200" y="-40" width="180" height="820" fill="url(#hub-intro-sheen)" />
          </g>
        </svg>

        <p className="hub-intro-name font-brand">CAVOUR</p>
        <span className="hub-intro-rule" />
        <p className="hub-intro-hub">HUB</p>
        {firstName ? <p className="hub-intro-greeting font-display">Bem-vindo, {firstName}</p> : null}
      </div>

      <button type="button" onClick={toggleSound} className="hub-intro-sound" tabIndex={-1}>
        {sound === "on" ? "Silenciar" : "Ativar som"}
      </button>
    </div>
  );
}
