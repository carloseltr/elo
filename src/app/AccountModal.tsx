import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { LockKeyhole, Mail } from "lucide-react";
import { Modal } from "../components/UI";
import { useSession } from "./SessionProvider";
import { api, useData } from "../shared/api";

type Step = "email" | "code" | "name";

/** Entrada por e-mail com código, nome no primeiro acesso, saída e exclusão da conta. */
export function AccountModal({ onClose }: { onClose: () => void }) {
  const session = useSession();
  const { me, notify } = session;
  const needsName = !!me.user && !me.user.displayName;
  const [step, setStep] = useState<Step>(needsName ? "name" : "email"),
    [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [name, setName] = useState(""),
    [working, setWorking] = useState(false),
    [confirmDelete, setConfirmDelete] = useState(false);
  const run = (task: () => Promise<void>) => async (e?: FormEvent) => {
    e?.preventDefault();
    setWorking(true);
    try {
      await task();
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setWorking(false);
    }
  };

  if (me.user && step !== "name" && !needsName)
    return (
      <Modal title="Minha conta" onClose={onClose}>
        <p>
          <strong>{me.user.displayName}</strong>
          {me.user.email && (
            <>
              <br />
              <span className="muted">{me.user.email}</span>
            </>
          )}
        </p>
        <BlockedPeople />
        <div className="account-actions">
          <button
            className="btn secondary full"
            disabled={working}
            onClick={run(async () => {
              await session.logout();
              onClose();
            })}
          >
            Sair deste aparelho
          </button>
          {!confirmDelete ? (
            <button
              className="text-button danger"
              onClick={() => setConfirmDelete(true)}
            >
              Excluir minha conta
            </button>
          ) : (
            <div className="danger-zone" role="alert">
              <p>
                Isto exclui definitivamente sua conta, notas, diário, favoritos,
                progresso, inscrições, pedidos de oração e vínculos com igrejas.
                Registros de culto e moderação permanecem sem identificar você.
                Se você for a única pessoa na administração de uma igreja, ela
                ficará sem administração até o suporte do Elo designar outra.
              </p>
              <button
                className="btn danger full"
                disabled={working}
                onClick={run(async () => {
                  await session.deleteAccount();
                  onClose();
                })}
              >
                {working ? "Excluindo…" : "Excluir conta definitivamente"}
              </button>
              <button
                className="text-button"
                onClick={() => setConfirmDelete(false)}
              >
                Manter minha conta
              </button>
            </div>
          )}
        </div>
      </Modal>
    );

  if (step === "name" || needsName)
    return (
      <Modal title="Como podemos chamar você?" onClose={onClose}>
        <form
          className="stack-form"
          onSubmit={run(async () => {
            await session.updateName(name);
            notify("Conta pronta.");
            onClose();
          })}
        >
          <label>
            Nome de exibição
            <input
              required
              minLength={2}
              maxLength={60}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <p className="privacy-note">
            <LockKeyhole size={16} />
            Aparece para a liderança e os membros das igrejas em que você
            participar. Não pedimos outros dados pessoais.
          </p>
          <button className="btn" disabled={working}>
            Continuar
          </button>
          <button
            type="button"
            className="text-button"
            disabled={working}
            onClick={run(async () => {
              await session.logout();
              onClose();
            })}
          >
            Sair sem concluir
          </button>
        </form>
      </Modal>
    );

  if (!me.auth?.email)
    return (
      <Modal title="Entrar" onClose={onClose}>
        <p className="muted">
          A entrada com conta não está disponível neste servidor no momento.
        </p>
      </Modal>
    );

  return (
    <Modal title="Entrar no Elo" onClose={onClose}>
      {step === "email" ? (
        <form
          className="stack-form"
          onSubmit={run(async () => {
            await session.startEmail(email);
            setCode("");
            setStep("code");
          })}
        >
          <label>
            Seu e-mail
            <input
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <p className="privacy-note">
            <Mail size={16} />
            Enviaremos um código de 6 dígitos. Sem senha para lembrar.
          </p>
          <button className="btn" disabled={working}>
            {working ? "Enviando…" : "Receber código"}
          </button>
          <small className="muted">
            Ao entrar, você concorda com o uso descrito na{" "}
            <Link to="/privacidade" onClick={onClose}>
              política de privacidade
            </Link>
            .
          </small>
        </form>
      ) : (
        <form
          className="stack-form"
          onSubmit={run(async () => {
            const needs = await session.verifyEmail(email, code);
            if (needs) setStep("name");
            else {
              notify("Você entrou na sua conta.");
              onClose();
            }
          })}
        >
          <p className="muted">Enviamos o código para {email}.</p>
          <label>
            Código de acesso
            <input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <button className="btn" disabled={working}>
            {working ? "Conferindo…" : "Entrar"}
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => setStep("email")}
          >
            Usar outro e-mail
          </button>
        </form>
      )}
    </Modal>
  );
}

function BlockedPeople() {
  const { notify } = useSession();
  const blocked = useData<{ userId: string; displayName: string }[]>(
    "/me/blocks",
    [],
  );
  if (!blocked.data.length) return null;
  return (
    <section className="stack-form">
      <h3>Pessoas ocultadas</h3>
      {blocked.data.map((b) => (
        <p key={b.userId}>
          {b.displayName}{" "}
          <button
            className="text-button"
            onClick={async () => {
              try {
                await api("/me/blocks/" + encodeURIComponent(b.userId), {
                  method: "DELETE",
                });
                blocked.reload();
              } catch (e) {
                notify((e as Error).message);
              }
            }}
          >
            Mostrar novamente
          </button>
        </p>
      ))}
    </section>
  );
}
