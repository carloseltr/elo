import { nativeBuild } from "../../shared/platform";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Plus,
  LockKeyhole,
  Trash2,
  Pencil,
  NotebookPen,
  Bookmark,
  Heart,
} from "lucide-react";
import { useSession } from "../../app/SessionProvider";
import { api, send, useData } from "../../shared/api";
import type { PersonalItem } from "../../shared/contracts";
import { PageTitle, LoadState, Empty, Modal } from "../../components/UI";
export function PersonalPage() {
  const { me, notify } = useSession(),
    [tab, setTab] = useState("notes"),
    [editing, setEditing] = useState<PersonalItem | true | null>(null),
    [title, setTitle] = useState(""),
    [body, setBody] = useState(""),
    [saving, setSaving] = useState(false);
  const records = useData<PersonalItem[]>(me.user ? "/me/" + tab : null, []);
  const edit = (item: PersonalItem | true) => {
    setTitle(item === true ? "" : item.title);
    setBody(item === true ? "" : item.body);
    setEditing(item);
  };
  const save = async () => {
    setSaving(true);
    try {
      await send(
        "/me/" + tab + (editing !== true && editing ? "/" + editing.id : ""),
        { title, body },
        editing === true ? "POST" : "PATCH",
      );
      setEditing(null);
      records.reload();
      notify("Seu registro foi salvo.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <PageTitle
        eyebrow="SEU ENCONTRO COM DEUS"
        title="O que fica no coração."
        description="Anotações, referências e orações que fazem parte da sua caminhada."
        action={
          me.user && (
            <button className="btn" onClick={() => edit(true)}>
              <Plus size={18} />
              {tab === "journal" ? "Nova oração" : "Nova anotação"}
            </button>
          )
        }
      />
      <div className="privacy-note">
        <LockKeyhole size={17} />
        Este espaço é privado. Somente você pode ler seus registros.
      </div>
      <div className="filter-tabs">
        {[
          ["notes", "Anotações", NotebookPen],
          ["favorites", "Favoritos", Bookmark],
          ["journal", "Diário de oração", Heart],
        ].map(([key, label, Icon]) => (
          <button
            key={String(key)}
            className={tab === key ? "active" : ""}
            onClick={() => {
              setTab(String(key));
              setEditing(null);
            }}
          >
            {String(label)}
          </button>
        ))}
      </div>
      {!me.user ? (
        <Empty title="Sua caminhada merece ser guardada">
          {me.demoMode && !nativeBuild
            ? "Escolha um perfil de demonstração para criar suas primeiras anotações."
            : "Entre na sua conta para criar suas primeiras anotações."}
        </Empty>
      ) : (
        <>
          <LoadState
            loading={records.loading}
            error={records.error}
            retry={records.reload}
          />
          <div className="notes-grid">
            {records.data.map((n) => (
              <article key={n.id} className="note-card">
                <div className="note-meta">
                  <small>
                    {new Date(n.createdAt).toLocaleDateString("pt-BR")}
                  </small>
                  <div>
                    <button
                      aria-label={"Editar " + n.title}
                      className="icon-button"
                      onClick={() => edit(n)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      aria-label={"Excluir " + n.title}
                      className="icon-button"
                      onClick={async () => {
                        try {
                          await api("/me/" + tab + "/" + n.id, {
                            method: "DELETE",
                          });
                          records.reload();
                          notify("Registro excluído.");
                        } catch (e) {
                          notify((e as Error).message);
                        }
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <h2>{n.title}</h2>
                {n.reference && <span className="tag">{n.reference}</span>}
                <p>{n.body || "Referência guardada para revisitar."}</p>
                {tab === "favorites" && (
                  <Link
                    to={
                      n.itemId
                        ? "/biblia?item=" + encodeURIComponent(n.itemId)
                        : "/biblia?q=" +
                          encodeURIComponent(n.reference || n.title)
                    }
                  >
                    Consultar na biblioteca
                  </Link>
                )}
              </article>
            ))}
          </div>
          {!records.loading && !records.data.length && (
            <Empty
              title={
                tab === "favorites"
                  ? "Guarde o que deseja revisitar"
                  : "Uma página em branco. Um novo começo."
              }
            >
              {tab === "favorites"
                ? "Use “Salvar referência” enquanto acompanha o culto ou lê a Bíblia."
                : "Registre um aprendizado, uma oração ou algo pelo qual você é grato."}
            </Empty>
          )}
        </>
      )}
      {editing && (
        <Modal
          title={tab === "journal" ? "Meu diário de oração" : "Minha anotação"}
          onClose={() => setEditing(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <label>
              Título
              <input
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label>
              Seu texto
              <textarea
                required
                value={body}
                maxLength={10000}
                onChange={(e) => setBody(e.target.value)}
              />
            </label>
            <p className="muted">Só você tem acesso a este conteúdo.</p>
            <button className="btn" disabled={saving}>
              {saving ? "Salvando…" : "Salvar anotação"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
