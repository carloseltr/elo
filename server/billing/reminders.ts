import type { DB } from "../db";
import type { Mailer } from "../auth/mailer";

const DAY = 86_400_000;
type Kind = "trial_3d" | "trial_ended";

/**
 * Lembretes do fim do teste para a administração (3 dias antes e no fim).
 * Cada lembrete é enviado uma única vez por igreja (tabela trial_reminders).
 */
export async function sendTrialReminders(
  db: DB,
  mailer: Mailer | null,
  publicBaseUrl: string | null,
  now = Date.now(),
) {
  if (!mailer) return 0;
  db.exec(
    "CREATE TABLE IF NOT EXISTS trial_reminders (church_id TEXT NOT NULL, kind TEXT NOT NULL, sent_at TEXT NOT NULL, PRIMARY KEY(church_id,kind))",
  );
  const rows = db
    .prepare(
      "SELECT id,data,trial_ends_at FROM churches WHERE status='trial' AND trial_ends_at IS NOT NULL AND trial_ends_at<=?",
    )
    .all(now + 3 * DAY) as { id: string; data: string; trial_ends_at: number }[];
  let sent = 0;
  for (const c of rows) {
    const kind: Kind = c.trial_ends_at <= now ? "trial_ended" : "trial_3d";
    // Teste encerrado há mais de 7 dias: não insistir.
    if (kind === "trial_ended" && c.trial_ends_at < now - 7 * DAY) continue;
    const claimed = db
      .prepare("INSERT OR IGNORE INTO trial_reminders VALUES (?,?,?)")
      .run(c.id, kind, new Date(now).toISOString());
    if (!claimed.changes) continue;
    const name = (JSON.parse(c.data) as { name: string }).name;
    const admins = db
      .prepare(
        "SELECT u.email FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.church_id=? AND m.status='approved' AND m.roles LIKE '%\"admin\"%' AND u.email IS NOT NULL",
      )
      .all(c.id) as { email: string }[];
    const date = new Date(c.trial_ends_at).toLocaleDateString("pt-BR", {
      timeZone: "America/Sao_Paulo",
    });
    const link = publicBaseUrl
      ? `\n\nAssine pelo painel: ${publicBaseUrl}/app/assinatura`
      : "";
    const text =
      kind === "trial_3d"
        ? `O período de teste da ${name} no Elo termina em ${date}. Depois disso, a condução do culto e as publicações ficam pausadas até a assinatura. Os dados da igreja são mantidos.${link}`
        : `O período de teste da ${name} no Elo terminou em ${date}. Membros continuam lendo e usando o espaço pessoal; a condução do culto e as publicações voltam com a assinatura.${link}`;
    for (const a of admins)
      try {
        await mailer.send({
          to: a.email,
          subject:
            kind === "trial_3d"
              ? `Teste do Elo termina em ${date}`
              : "O teste do Elo terminou",
          text,
        });
        sent++;
      } catch (error) {
        console.error("Falha no lembrete de teste", c.id, error);
      }
  }
  return sent;
}
