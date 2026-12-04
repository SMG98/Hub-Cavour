import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import { seedReferenceData } from "./seed";

export type DB = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

const MIGRATIONS = path.join(process.cwd(), "drizzle");

/** Abre um banco, aplica migrações e dados de referência. */
export function openDatabase(file: string): DB {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema }) as DB;
  migrate(db, { migrationsFolder: MIGRATIONS });
  seedReferenceData(sqlite);
  return db;
}

const globalForDb = globalThis as unknown as { __cavourDb?: DB };

export function getDb(): DB {
  if (!globalForDb.__cavourDb) {
    globalForDb.__cavourDb = openDatabase(process.env.DATABASE_PATH ?? "./data/cavour.db");
  }
  return globalForDb.__cavourDb;
}
