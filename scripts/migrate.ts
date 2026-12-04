import { openDatabase } from "../src/db/client";

const file = process.env.DATABASE_PATH ?? "./data/cavour.db";
const db = openDatabase(file);
const n = db.$client.prepare("SELECT count(*) AS n FROM categories").get() as { n: number };
console.log(`Banco pronto em ${file} (${n.n} categorias).`);
db.$client.close();
