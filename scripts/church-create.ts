// Uso (no servidor): npm run church:create -- --id minha-igreja --name "Igreja X" --city "Cidade, UF" --admin-email pastor@exemplo.org
import { parseArgs } from "node:util";
import { openDb } from "../server/db";
import { createChurchWithInvite } from "../server/platform";

const { values } = parseArgs({
  options: {
    id: { type: "string" },
    name: { type: "string" },
    city: { type: "string" },
    description: { type: "string" },
    initials: { type: "string" },
    "admin-email": { type: "string" },
  },
});
if (!process.env.DB_PATH) {
  console.error("Defina DB_PATH com o banco da API.");
  process.exit(1);
}
const db = openDb(process.env.DB_PATH);
try {
  const { church, invited } = createChurchWithInvite(db, {
    ...values,
    adminEmail: values["admin-email"],
  });
  console.log(
    `Igreja ${church.name} (${church.id}) criada. ` +
      (invited
        ? `A liderança será concedida no primeiro acesso de ${invited}.`
        : "A conta existente recebeu a administração."),
  );
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  db.close();
}
