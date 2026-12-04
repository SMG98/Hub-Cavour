import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const DB = "./data/e2e/cavour-e2e.db";
const env = {
  DATABASE_PATH: DB,
  SESSION_SECRET: "e2e-only-session-secret-0123456789abcdef0123456789",
  OWNER_NAME: "Proprietário E2E",
  OWNER_EMAIL: "dono@cavour.test",
  OWNER_PASSWORD: "senha-de-teste-e2e",
};

/**
 * Testes de ponta a ponta dos fluxos da especificação.
 * Pré-requisito: `npm run build`. Usa um banco próprio em data/e2e (apagado a cada execução).
 * Se o Chromium do Playwright não estiver instalado, rode `npx playwright install chromium`
 * ou aponte PW_CHROMIUM_PATH para um Chrome/Chromium existente.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "off",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : undefined,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `rm -rf data/e2e && npx tsx scripts/setup-owner.ts && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env,
  },
});

export const E2E_OWNER = env;
