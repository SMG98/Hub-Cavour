import type { SessionOptions } from "iron-session";

export type SessionData = { userId?: number; issuedAt?: number };

export const SESSION_COOKIE = "cavour_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 dias

export function sessionOptions(): SessionOptions {
  const password = process.env.SESSION_SECRET;
  if (!password || password.length < 32) {
    throw new Error(
      "SESSION_SECRET ausente ou curto (mínimo 32 caracteres). Rode `npm run owner:setup` ou configure .env.local.",
    );
  }
  return {
    password,
    cookieName: SESSION_COOKIE,
    ttl: SESSION_TTL_SECONDS,
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
      path: "/",
    },
  };
}
