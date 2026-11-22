import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createTransport } from "nodemailer";
import type { MailConfig } from "../config";

export type Mail = { to: string; subject: string; text: string };
export type Mailer = { send(mail: Mail): Promise<void> };

/**
 * Transportes: `smtp` (produção, qualquer provedor SMTP), `file` e `log`
 * (somente desenvolvimento/testes; recusados em produção por loadConfig).
 * `none` desativa a entrada por e-mail.
 */
export function createMailer(config: MailConfig): Mailer | null {
  switch (config.transport) {
    case "none":
      return null;
    case "log":
      return {
        async send(mail) {
          console.info(`[e-mail de desenvolvimento] ${mail.to}: ${mail.text}`);
        },
      };
    case "file":
      return {
        async send(mail) {
          mkdirSync(dirname(config.outboxPath), { recursive: true });
          appendFileSync(
            config.outboxPath,
            JSON.stringify({ ...mail, at: new Date().toISOString() }) + "\n",
          );
        },
      };
    case "smtp": {
      const transport = createTransport(config.smtpUrl);
      return {
        async send(mail) {
          await transport.sendMail({ from: config.from, ...mail });
        },
      };
    }
  }
}
