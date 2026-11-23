import { useState, type FormEvent } from "react";
import { Flag } from "lucide-react";
import { Modal } from "./UI";
import { send, useData } from "../shared/api";
import { useSession } from "../app/SessionProvider";

const reasons: [string, string][] = [
  ["ofensivo", "Conteúdo ofensivo ou impróprio"],
  ["assedio", "Assédio ou ataque a alguém"],
  ["spam", "Propaganda ou spam"],
  ["privacidade", "Expõe dados pessoais de alguém"],
  ["outro", "Outro motivo"],
];

/** Denúncia à liderança da igreja. Quem denuncia não é identificado para a moderação. */
export function ReportButton({
  kind,
  id,
  label = "Denunciar",
}: {
  kind: "prayer" | "content";
  id: string;
  label?: string;
}) {
  const { church, can, notify } = useSession(),
    [open, setOpen] = useState(false),
    [reason, setReason] = useState("ofensivo"),
    [details, setDetails] = useState(""),
    [saving, setSaving] = useState(false);
  if (!can()) return null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await send("/churches/" + church.id + "/reports", {
        targetKind: kind,
        targetId: id,
        reason,
        details,
      });
      setOpen(false);
      notify("Denúncia enviada. A liderança vai analisar.");
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <button className="text-button" onClick={() => setOpen(true)}>
        <Flag size={14} /> {label}
      </button>
      {open && (
        <Modal title="Denunciar" onClose={() => setOpen(false)}>
          <form className="stack-form" onSubmit={submit}>
            <fieldset>
              <legend>Motivo</legend>
              {reasons.map(([value, text]) => (
                <label className="checkbox" key={value}>
                  <input
                    type="radio"
                    name="reason"
                    checked={reason === value}
                    onChange={() => setReason(value)}
                  />
                  <span>{text}</span>
                </label>
              ))}
            </fieldset>
            <label>
              Detalhes (opcional)
              <textarea
                maxLength={500}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
            </label>
            <p className="muted">
              A liderança recebe a denúncia sem saber quem a enviou.
            </p>
            <button className="btn" disabled={saving}>
              {saving ? "Enviando…" : "Enviar denúncia"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}

type OpenReport = {
  id: string;
  targetKind: "prayer" | "content";
  targetId: string;
  targetTitle: string;
  reason: string;
  details: string;
  createdAt: string;
};

/** Fila de denúncias abertas que a pessoa pode tratar. */
export function ReportsQueue({ kind }: { kind?: "prayer" | "content" }) {
  const { church, notify } = useSession(),
    reports = useData<OpenReport[]>("/churches/" + church.id + "/reports", []),
    [busy, setBusy] = useState(false);
  const list = reports.data.filter((r) => !kind || r.targetKind === kind);
  const resolve = async (id: string, action: "hide" | "dismiss") => {
    setBusy(true);
    try {
      await send("/reports/" + id + "/resolve", { action });
      reports.reload();
      notify(
        action === "hide"
          ? "Conteúdo retirado da comunidade."
          : "Denúncia arquivada.",
      );
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (reports.error || reports.loading) return null;
  return (
    <section className="reports-queue" aria-label="Denúncias">
      <h2>Denúncias para analisar</h2>
      {!list.length && <p className="muted">Nenhuma denúncia aberta.</p>}
      {list.map((r) => (
        <article className="note-card" key={r.id}>
          <small>
            {r.targetKind === "prayer" ? "Pedido de oração" : "Conteúdo"} ·{" "}
            {reasons.find(([v]) => v === r.reason)?.[1] || r.reason} ·{" "}
            {new Date(r.createdAt).toLocaleDateString("pt-BR")}
          </small>
          <p>{r.targetTitle}</p>
          {r.details && <p className="muted">“{r.details}”</p>}
          <div className="prayer-actions">
            <button
              className="btn secondary"
              disabled={busy}
              onClick={() => resolve(r.id, "hide")}
            >
              Retirar da comunidade
            </button>
            <button
              className="text-button"
              disabled={busy}
              onClick={() => resolve(r.id, "dismiss")}
            >
              Manter e arquivar
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
