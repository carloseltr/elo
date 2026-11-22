// Cópia consistente do banco SQLite (pode rodar com a API ativa).
// Uso: DB_PATH=/data/elo.sqlite npm run db:backup -- /data/backups
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openDb } from "../server/db";

const dbPath = process.env.DB_PATH;
if (!dbPath) {
  console.error("Defina DB_PATH com o banco da API.");
  process.exit(1);
}
const dir = process.argv[2] || "backups";
mkdirSync(dir, { recursive: true });
const target = join(
  dir,
  `elo-${new Date().toISOString().replace(/[:.]/g, "-")}.sqlite`,
);
const db = openDb(dbPath);
db.prepare("VACUUM INTO ?").run(target);
db.close();
console.log(
  `Cópia criada em ${target}. Guarde-a fora do servidor, com acesso restrito.`,
);
