"use client";

import { useEffect } from "react";
import { primeIntroSound } from "@/lib/intro-sound";

/** Na tela de login: ao enviar, libera o áudio (o navegador exige um gesto) para a abertura do hub poder tocar o som. */
export function IntroSoundPrimer() {
  useEffect(() => {
    const prime = () => primeIntroSound();
    document.addEventListener("submit", prime, true);
    return () => document.removeEventListener("submit", prime, true);
  }, []);
  return null;
}
