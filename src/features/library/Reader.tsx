import { nativeBuild } from "../../shared/platform";
import { useState } from "react";
import { Minus, Plus, Bookmark, NotebookPen, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import type { WorshipItem } from "../../shared/contracts";
import { send } from "../../shared/api";
import { useSession } from "../../app/SessionProvider";
import { Modal } from "../../components/UI";
export function Reader({
  item,
  actions = true,
}: {
  item: WorshipItem;
  actions?: boolean;
}) {
  const [size, setSize] = useState(24),
    [note, setNote] = useState<WorshipItem | null>(null),
    [body, setBody] = useState(""),
    [saving, setSaving] = useState(false);
  const { me, notify } = useSession();
  const save = async (kind: string) => {
    if (!me.user) {
      notify(
        me.demoMode && !nativeBuild
          ? "Escolha um perfil de demonstração para salvar."
          : "Entre na sua conta para salvar.",
      );
      return;
    }
    setSaving(true);
    try {
      await send("/me/" + kind, {
        title: (kind === "notes" && note ? note : item).reference,
        reference: (kind === "notes" && note ? note : item).reference,
        itemId: (kind === "notes" && note ? note : item).id,
        body: kind === "notes" ? body : "",
      });
      notify(
        kind === "notes"
          ? "Anotação salva no seu espaço."
          : "Referência salva nos favoritos.",
      );
      setNote(null);
      setBody("");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <article className="reader">
      <header>
        <div>
          <span className="eyebrow">
            {item.kind === "hymn" ? "HARPA CRISTÃ" : "A PALAVRA"}
          </span>
          <h2>{item.reference}</h2>
        </div>
        <div className="font-controls">
          <button
            aria-label="Diminuir fonte"
            onClick={() => setSize(Math.max(18, size - 2))}
          >
            <Minus size={15} />
          </button>
          <span>Aa</span>
          <button
            aria-label="Aumentar fonte"
            onClick={() => setSize(Math.min(38, size + 2))}
          >
            <Plus size={15} />
          </button>
        </div>
      </header>
      {item.text ? (
        <div className="scripture-text" style={{ fontSize: size }}>
          {item.text.split("\n\n").map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      ) : (
        <div className="reference-only">
          <BookNotice />
          <p>
            {item.kind === "hymn"
              ? "O número e o título deste hino podem ser acompanhados ao vivo. A letra ainda não está licenciada nesta demonstração."
              : "Texto não disponível nesta seleção demonstrativa."}
          </p>
          <p>Consulte a edição da sua igreja.</p>
        </div>
      )}
      <footer>
        <span>{item.sourceLabel}</span>
        {item.licenseStatus === "verified" && (
          <Link to="/sobre">Créditos e licença CC BY 4.0</Link>
        )}
      </footer>
      {actions && (
        <div className="reader-actions">
          <button
            className="btn secondary"
            disabled={saving}
            onClick={() => save("favorites")}
          >
            <Bookmark size={17} />
            Salvar referência
          </button>
          <button
            className="btn secondary"
            onClick={() => {
              if (me.user) setNote({ ...item });
              else
                notify(
                  me.demoMode && !nativeBuild
                    ? "Escolha um perfil para fazer anotações."
                    : "Entre na sua conta para fazer anotações.",
                );
            }}
          >
            <NotebookPen size={17} />
            Fazer anotação
          </button>
          {item.kind === "scripture" && (
            <Link
              className="text-link"
              to={"/aprender?reference=" + encodeURIComponent(item.reference)}
            >
              Entender a passagem
            </Link>
          )}
        </div>
      )}
      {note && (
        <Modal
          title={"Anotar · " + note.reference}
          onClose={() => setNote(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save("notes");
            }}
          >
            <label>
              Seu texto
              <textarea
                required
                minLength={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="O que esta passagem despertou em você?"
              />
            </label>
            <p className="muted">Só você pode ler esta anotação.</p>
            <button disabled={saving} className="btn">
              {saving ? "Salvando…" : "Salvar anotação"}
            </button>
          </form>
        </Modal>
      )}
    </article>
  );
}
function BookNotice() {
  return (
    <span className="tag">Referência disponível · texto não incluído</span>
  );
}
