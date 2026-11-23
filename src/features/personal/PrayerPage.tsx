import { useState } from "react";
import { Heart, LockKeyhole, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useSession } from "../../app/SessionProvider";
import { useData, api, send } from "../../shared/api";
import { ReportButton, ReportsQueue } from "../../components/Report";
import type { Prayer } from "../../shared/contracts";
import {
  PageTitle,
  MemberGate,
  Empty,
  LoadState,
  Modal,
  Tag,
} from "../../components/UI";
export function PrayerPage() {
  const { church, me, can, notify } = useSession(),
    [open, setOpen] = useState(false),
    [body, setBody] = useState(""),
    [share, setShare] = useState(false),
    [saving, setSaving] = useState(false);
  const prayers = useData<Prayer[]>(
      can() ? "/churches/" + church.id + "/prayers" : null,
      [],
    ),
    prayerTeam = me.memberships.find(
      (m) => m.churchId === church.id,
    )?.prayerTeam;
  return (
    <>
      <PageTitle
        eyebrow="CUIDAMOS UNS DOS OUTROS"
        title="Há força em orar juntos."
        description="Um espaço de acolhimento, cuidado e esperança."
        action={
          can() && (
            <button className="btn" onClick={() => setOpen(true)}>
              <Plus size={17} />
              Pedir oração
            </button>
          )
        }
      />
      <section className="prayer-intro">
        <Heart size={30} />
        <div>
          <h2>Seu pedido merece cuidado.</h2>
          <p>
            Por padrão, somente você e a equipe de oração autorizada podem ler.
            Compartilhar com a comunidade é uma escolha sua.
          </p>
        </div>
        <Link className="btn secondary" to="/meu-espaco">
          Meu diário privado
        </Link>
      </section>
      <MemberGate>
        {prayerTeam && <ReportsQueue kind="prayer" />}
        <LoadState
          loading={prayers.loading}
          error={prayers.error}
          retry={prayers.reload}
        />
        <div className="notes-grid">
          {prayers.data.map((p) => (
            <article className="note-card prayer-note" key={p.id}>
              <Tag tone={p.status === "published" ? "green" : ""}>
                {p.status === "private"
                  ? "Privado · equipe de oração"
                  : p.status === "pending_publication"
                    ? "Aguardando moderação"
                    : "Compartilhado com a igreja"}
              </Tag>
              <p>{p.body}</p>
              <small>
                {p.author} · {new Date(p.createdAt).toLocaleDateString("pt-BR")}
              </small>
              <div className="prayer-actions">
                {p.userId === me.user?.id && (
                  <>
                    <button
                      className="text-button"
                      onClick={async () => {
                        try {
                          await api("/prayers/" + p.id, { method: "DELETE" });
                          prayers.reload();
                        } catch (e) {
                          notify((e as Error).message);
                        }
                      }}
                    >
                      Retirar pedido
                    </button>
                    {p.status === "published" && (
                      <button
                        className="text-button"
                        onClick={async () => {
                          try {
                            await send(
                              "/prayers/" + p.id,
                              { status: "private" },
                              "PATCH",
                            );
                            prayers.reload();
                          } catch (e) {
                            notify((e as Error).message);
                          }
                        }}
                      >
                        Tornar privado
                      </button>
                    )}
                  </>
                )}
                {p.userId !== me.user?.id && p.status === "published" && (
                  <>
                    <ReportButton kind="prayer" id={p.id} />
                    <button
                      className="text-button"
                      onClick={async () => {
                        if (
                          !window.confirm(
                            "Ocultar os pedidos compartilhados de " +
                              p.author +
                              "? Você pode desfazer em Minha conta.",
                          )
                        )
                          return;
                        try {
                          await send("/me/blocks", { userId: p.userId });
                          prayers.reload();
                          notify("Você não verá mais os pedidos desta pessoa.");
                        } catch (e) {
                          notify((e as Error).message);
                        }
                      }}
                    >
                      Ocultar pedidos desta pessoa
                    </button>
                  </>
                )}
                {prayerTeam && p.status === "pending_publication" && (
                  <button
                    className="btn secondary"
                    onClick={async () => {
                      try {
                        await send(
                          "/prayers/" + p.id,
                          { status: "published" },
                          "PATCH",
                        );
                        prayers.reload();
                        notify(
                          "Pedido publicado com o consentimento do autor.",
                        );
                      } catch (e) {
                        notify((e as Error).message);
                      }
                    }}
                  >
                    Aprovar publicação
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
        {!prayers.loading && !prayers.data.length && (
          <Empty title="Você pode contar com sua igreja">
            Compartilhe um pedido ou reserve um momento para orar.
          </Empty>
        )}
      </MemberGate>
      {open && (
        <Modal title="Compartilhar um pedido" onClose={() => setOpen(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                await send("/churches/" + church.id + "/prayers", {
                  body,
                  share,
                });
                setOpen(false);
                setBody("");
                setShare(false);
                prayers.reload();
                notify("Seu pedido foi recebido com cuidado.");
              } catch (e) {
                notify((e as Error).message);
              } finally {
                setSaving(false);
              }
            }}
          >
            <label>
              Como podemos orar por você?
              <textarea
                required
                minLength={3}
                maxLength={3000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={share}
                onChange={(e) => setShare(e.target.checked)}
              />
              <span>
                Quero solicitar a publicação para os membros da igreja, após a
                aprovação da equipe.
              </span>
            </label>
            <p className="privacy-note">
              <LockKeyhole size={16} />
              Se desmarcado, ficará apenas com você e a equipe de oração.
            </p>
            <button className="btn" disabled={saving}>
              {saving ? "Enviando…" : "Enviar pedido"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
