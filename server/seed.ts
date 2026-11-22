import { openDb, seedDb } from "./db";
if (process.env.ELO_ENV === "production") {
  console.error(
    "Os dados fictícios de demonstração não podem ser gravados em um banco de produção.",
  );
  process.exit(1);
}
const db = openDb(process.env.DB_PATH || "data/elo.sqlite");
seedDb(db);
db.close();
console.log(
  "Igrejas e perfis fictícios preparados. Dados existentes preservados.",
);
