import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import QRCode from "qrcode";
import {
  Radio,
  Search,
  MonitorPlay,
  Copy,
  Plus,
  Check,
  Trash2,
} from "lucide-react";
import { useSession } from "../../app/SessionProvider";
import { api, send, useData } from "../../shared/api";
import type { WorshipItem, WorshipState, Member } from "../../shared/contracts";
import { PageTitle, LoadState, Empty, Modal, Tag } from "../../components/UI";
import { Reader } from "../library/Reader";
import { useWorshipStream } from "./useWorshipStream";
import { linkBase } from "../../shared/platform";
import { worshipLink } from "../../shared/links";
export function OperatorPage() {
  const { church, me, can, notify } = useSession(),
    sessions = useData<WorshipState[]>(
      can("operator") ? "/churches/" + church.id + "/worship" : null,
      [],
    ),
    [id, setId] = useState(""),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState<WorshipItem | null>(null),
    [busy, setBusy] = useState(false),
    [qr, setQr] = useState(""),
    [newSession, setNewSession] = useState(false),
    [endConfirm, setEndConfirm] = useState(false),
    [title, setTitle] = useState("");
  const catalog = useData<WorshipItem[]>(
      "/library/search?q=" + encodeURIComponent(query || "salmos 23"),
      [],
    ),
    stream = useWorshipStream(
      id || sessions.data.find((s) => s.status === "live")?.id,
    );
  const state =
    stream.state ||
    sessions.data.find((s) => s.id === id) ||
    sessions.data.find((s) => s.status === "live");
  const queue = useData<{ id: string; item: WorshipItem }[]>(
    state ? "/worship/" + state.id + "/queue" : null,
    [],
  );
  const members = useData<Member[]>(
    can("admin") ? "/churches/" + church.id + "/memberships" : null,
    [],
  );
  const link = state ? worshipLink(linkBase, state.code) : null;
  useEffect(() => {
    setQr("");
    if (link)
      QRCode.toDataURL(link, {
        width: 180,
        margin: 1,
        color: { dark: "#183d4d", light: "#ffffff" },
      }).then(setQr);
  }, [link]);
  const mutate = async (action: string, body: unknown = {}) => {
    if (!state) return;
    setBusy(true);
    try {
      await send("/worship/" + state.id + "/" + action, body);
      notify(
        action === "publish"
          ? "Passagem publicada para a igreja."
          : action === "claim"
            ? "Você assumiu a condução."
            : "Culto encerrado.",
      );
      sessions.reload();
      setEndConfirm(false);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (!can("operator"))
    return (
      <Empty title="Espaço da liderança">
        Escolha o perfil de pastor ou equipe de mídia para conduzir o culto.
      </Empty>
    );
  return (
    <>
      <PageTitle
        eyebrow="ESPAÇO DA LIDERANÇA"
        title="A Palavra chega a todos."
        description="Selecione, confira e publique. Sua igreja acompanha em tempo real."
        action={
          <button className="btn" onClick={() => setNewSession(true)}>
            <Plus size={17} />
            Nova sessão
          </button>
        }
      />
      <LoadState
        loading={sessions.loading}
        error={sessions.error}
        retry={sessions.reload}
      />
      {state && (
        <>
          <div className="operator-bar">
            <label>
              Sessão
              <select
                aria-label="Sessão de culto"
                value={state.id}
                onChange={(e) => {
                  setId(e.target.value);
                  setSelected(null);
                }}
              >
                {sessions.data.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} · {s.code}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <Tag tone={state.status === "live" ? "green" : ""}>
                {state.status === "live" ? "Ao vivo" : "Encerrado"}
              </Tag>
              <small>
                Condução:{" "}
                {state.operatorId === me.user?.id
                  ? "você"
                  : members.data.find((m) => m.userId === state.operatorId)
                      ?.displayName || "outro operador"}
              </small>
            </div>
            {state.operatorId !== me.user?.id && state.status === "live" && (
              <button
                className="btn secondary"
                disabled={busy}
                onClick={() => mutate("claim")}
              >
                Assumir controle
              </button>
            )}
          </div>
          <div className="operator-layout">
            <aside className="operator-catalog">
              <h2>Preparar próximo item</h2>
              <label className="search-field">
                <Search size={17} />
                <input
                  aria-label="Buscar para publicar"
                  placeholder="Passagem ou número da Harpa"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <div className="quick-references">
                {[
                  ["Salmos 23", "salmos-23"],
                  ["João 15:5", "joao-15-5"],
                  ["Harpa 1", "harpa-1"],
                ].map(([ref, id]) => (
                  <button
                    className="btn secondary"
                    key={id}
                    aria-label={"Selecionar " + ref}
                    onClick={() =>
                      api<WorshipItem>("/library/items/" + id).then(setSelected)
                    }
                  >
                    {ref}
                  </button>
                ))}
              </div>
              <div className="worship-script">
                <div className="section-heading">
                  <h3>Roteiro do encontro</h3>
                  <span>{queue.data.length} itens</span>
                </div>
                {queue.data.map((entry, index) => (
                  <div className="queue-row" key={entry.id}>
                    <button onClick={() => setSelected(entry.item)}>
                      {index + 1}. {entry.item.reference}
                    </button>
                    <button
                      className="icon-button"
                      aria-label={"Remover do roteiro " + entry.item.reference}
                      onClick={async () => {
                        try {
                          await api(
                            "/worship/" + state.id + "/queue/" + entry.id,
                            { method: "DELETE" },
                          );
                          queue.reload();
                        } catch (e) {
                          notify((e as Error).message);
                        }
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                {!queue.data.length && (
                  <p>Prepare as referências antes de publicar.</p>
                )}
              </div>
              <div className="catalog-items">
                {catalog.data.map((i) => (
                  <button
                    key={i.id}
                    className={selected?.id === i.id ? "selected" : ""}
                    onClick={() => setSelected(i)}
                  >
                    {i.reference}
                    {selected?.id === i.id && <Check size={16} />}
                  </button>
                ))}
              </div>
              <p className="catalog-note">
                Catálogo parcial: 6 capítulos bíblicos e 5 referências de hinos.
                A letra da Harpa não está incluída.
              </p>
            </aside>
            <div className="operator-preview">
              <span className="eyebrow">PRÉVIA ANTES DE PUBLICAR</span>
              {selected ? (
                <Reader item={selected} actions={false} />
              ) : (
                <Empty title="O que vamos ler juntos?">
                  Escolha uma passagem ou um hino na lista.
                </Empty>
              )}
              {selected && (
                <button
                  className="btn secondary full add-queue"
                  onClick={async () => {
                    try {
                      await send("/worship/" + state.id + "/queue", {
                        itemId: selected.id,
                      });
                      queue.reload();
                      notify("Item adicionado ao roteiro.");
                    } catch (e) {
                      notify((e as Error).message);
                    }
                  }}
                >
                  <Plus size={16} />
                  Adicionar ao roteiro
                </button>
              )}
              <button
                className="btn full"
                disabled={
                  !selected ||
                  busy ||
                  state.status === "ended" ||
                  state.operatorId !== me.user?.id ||
                  stream.connection !== "connected"
                }
                onClick={() =>
                  mutate("publish", {
                    expectedSequence: state.sequence,
                    requestId: crypto.randomUUID(),
                    item: { id: selected?.id },
                  })
                }
              >
                <Radio size={18} />
                {busy ? "Publicando…" : "Publicar para a igreja"}
              </button>
              <div className="current-item">
                <span>NA TELA DOS FIÉIS</span>
                <strong>
                  {state.current?.reference || "Aguardando publicação"}
                </strong>
                <Link to={"/culto/" + state.code} target="_blank">
                  Abrir visão do fiel
                </Link>
              </div>
            </div>
            <aside className="connection-card">
              <h3>Convide sua igreja</h3>
              {qr && (
                <img src={qr} alt={"QR Code para o culto " + state.code} />
              )}
              <strong className="big-code">{state.code}</strong>
              {link ? (
                <>
                  <p>Compartilhe o código ou o link para acompanhar.</p>
                  <button
                    className="btn secondary full"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(link);
                        notify("Link copiado.");
                      } catch {
                        notify("Copie o endereço: " + link);
                      }
                    }}
                  >
                    <Copy size={16} />
                    Copiar link
                  </button>
                  {/^https?:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(link) && (
                    <small>
                      Em localhost, abra outra janela neste computador.
                      Celulares precisam de uma URL acessível na rede.
                    </small>
                  )}
                </>
              ) : (
                <p>
                  Peça para a igreja abrir o Elo e informar este código em
                  “Culto ao vivo”.
                </p>
              )}
              {state.status === "live" && (
                <button
                  className="text-button danger"
                  disabled={state.operatorId !== me.user?.id}
                  onClick={() => setEndConfirm(true)}
                >
                  Encerrar culto
                </button>
              )}
            </aside>
          </div>
        </>
      )}
      {!state && !sessions.loading && (
        <Empty title="Prepare o primeiro encontro">
          Crie uma sessão para começar.
        </Empty>
      )}
      {newSession && (
        <Modal
          title="Nova sessão de culto"
          onClose={() => setNewSession(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const s = await send<WorshipState>(
                  "/churches/" + church.id + "/worship",
                  { title },
                );
                setId(s.id);
                sessions.reload();
                setNewSession(false);
              } catch (e) {
                notify((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Nome do encontro
              <input
                required
                minLength={3}
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Culto de domingo"
              />
            </label>
            <button className="btn" disabled={busy}>
              Criar sessão
            </button>
          </form>
        </Modal>
      )}
      {endConfirm && (
        <Modal
          title="Encerrar este culto?"
          onClose={() => setEndConfirm(false)}
        >
          <p>
            Os participantes verão o aviso de encerramento. Você poderá criar
            uma nova sessão depois.
          </p>
          <button className="btn" disabled={busy} onClick={() => mutate("end")}>
            Confirmar encerramento
          </button>
        </Modal>
      )}
    </>
  );
}
