/**
 * Configura o proprietário (único usuário) do Cavour Hub.
 *
 *   npm run owner:setup                 # interativo
 *   npm run owner:setup -- --reset      # redefine a senha do proprietário existente
 *
 * Sem terminal interativo, use OWNER_NAME, OWNER_EMAIL e OWNER_PASSWORD.
 * Também cria SESSION_SECRET em .env.local se ainda não existir.
 */
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import fs from "node:fs";
import readline from "node:readline";
import { openDatabase } from "../src/db/client";

const ENV_FILE = ".env.local";

function loadEnvLocal() {
  if (!fs.existsSync(ENV_FILE)) return;
  for (const line of fs.readFileSync(ENV_FILE, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

function ensureSessionSecret() {
  const current = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, "utf8") : "";
  if (/^SESSION_SECRET=.{32,}$/m.test(current)) return;
  const secret = crypto.randomBytes(32).toString("hex");
  const next = current.replace(/^SESSION_SECRET=.*\n?/m, "");
  fs.writeFileSync(ENV_FILE, `${next}${next && !next.endsWith("\n") ? "\n" : ""}SESSION_SECRET=${secret}\n`, { mode: 0o600 });
  console.log(`SESSION_SECRET gerado em ${ENV_FILE}.`);
}

function ask(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

/** Lê a senha sem mostrá-la no terminal. */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let buf = "";
    const onData = (chunk: string) => {
      for (const c of chunk) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(buf);
          return;
        }
        if (c === "\u0003") process.exit(130);
        if (c === "\u007f" || c === "\b") buf = buf.slice(0, -1);
        else buf += c;
      }
    };
    stdin.on("data", onData);
  });
}

function validatePassword(p: string) {
  if (p.length < 10) return "A senha deve ter pelo menos 10 caracteres.";
  return null;
}

async function main() {
  loadEnvLocal();
  ensureSessionSecret();
  const reset = process.argv.includes("--reset");
  const file = process.env.DATABASE_PATH ?? "./data/cavour.db";
  const db = openDatabase(file);
  const sqlite = db.$client;
  const existing = sqlite.prepare("SELECT id, email FROM users LIMIT 1").get() as { id: number; email: string } | undefined;
  const interactive = process.stdin.isTTY && !process.env.OWNER_PASSWORD;

  if (existing && !reset) {
    console.log(`Já existe um proprietário (${existing.email}). Para trocar a senha: npm run owner:setup -- --reset`);
    return;
  }

  let name = process.env.OWNER_NAME ?? "";
  let email = process.env.OWNER_EMAIL ?? existing?.email ?? "";
  let password = process.env.OWNER_PASSWORD ?? "";

  if (interactive) {
    if (!existing) {
      name = name || (await ask("Nome do proprietário: "));
      email = email || (await ask("E-mail de acesso: "));
    }
    for (;;) {
      password = await askHidden("Senha (mín. 10 caracteres): ");
      const err = validatePassword(password);
      if (err) { console.log(err); continue; }
      const confirm = await askHidden("Repita a senha: ");
      if (confirm !== password) { console.log("As senhas não conferem."); continue; }
      break;
    }
  }

  email = email.trim().toLowerCase();
  if (!existing && (!name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new Error("Informe nome e e-mail válidos (OWNER_NAME e OWNER_EMAIL).");
  }
  const err = validatePassword(password);
  if (err) throw new Error(err);
  const hash = await bcrypt.hash(password, 12);

  if (existing) {
    sqlite.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, existing.id);
    console.log(`Senha redefinida para ${existing.email}.`);
  } else {
    sqlite.prepare("INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'owner')").run(email, name.trim(), hash);
    console.log(`Proprietário criado: ${email}.`);
  }
  sqlite.close();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
