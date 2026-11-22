import { openDb, seedDb } from "./db";
const db = openDb(process.env.DB_PATH || "data/elo.sqlite");
seedDb(db);
db.close();
console.log(
  "Igrejas e perfis fictícios preparados. Dados existentes preservados.",
);
