import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useSession } from "../../app/SessionProvider";
import { useData, send } from "../../shared/api";
import type { Content, Member } from "../../shared/contracts";
import { Modal } from "../../components/UI";
export function ContentEditor({
  kind,
  item,
  onClose,
  onSaved,
}: {
  kind: string;
  item: Content | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { church, notify, can } = useSession(),
    [title, setTitle] = useState(item?.title || ""),
    [body, setBody] = useState(item?.body || ""),
    [status, setStatus] = useState(item?.status || "published"),
    [category, setCategory] = useState(
      item?.category || (kind === "studies" ? "Estudo bíblico" : ""),
    ),
    [reference, setReference] = useState(item?.reference || ""),
    [date, setDate] = useState(item?.date || ""),
    [time, setTime] = useState(item?.time || ""),
    [location, setLocation] = useState(item?.location || ""),
    [leaderId, setLeaderId] = useState(item?.leaderId || ""),
    [members, setMembers] = useState<string[]>(item?.members || []),
    [days, setDays] = useState(
      item?.days || [{ title: "", reference: "", body: "" }],
    ),
    [saving, setSaving] = useState(false);
  const people = useData<Member[]>(
    can("admin") ? "/churches/" + church.id + "/memberships" : null,
    [],
  );
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await send(
        "/churches/" + church.id + "/" + kind + (item ? "/" + item.id : ""),
        {
          title,
          body,
          status,
          category,
          ...(reference ? { reference } : {}),
          ...(date ? { date } : {}),
          ...(time ? { time } : {}),
          ...(location ? { location } : {}),
          ...(leaderId && can("admin") ? { leaderId } : {}),
          ...(["ministries", "teams"].includes(kind) ? { members } : {}),
          ...(kind === "plans" ? { days } : {}),
        },
        item ? "PATCH" : "POST",
      );
      onSaved();
      notify("Conteúdo salvo para a igreja.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      title={item ? "Editar conteúdo" : "Criar para a comunidade"}
      onClose={onClose}
    >
      <form onSubmit={save}>
        <label>
          Título
          <input
            required
            minLength={3}
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          Descrição ou conteúdo
          <textarea
            required
            minLength={3}
            maxLength={12000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <div className="form-grid">
          <label>
            Categoria
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder={
                kind === "studies"
                  ? "Estudo bíblico ou Devocional"
                  : "Ex.: Comunidade"
              }
            />
          </label>
          <label>
            Visibilidade
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as Content["status"])}
            >
              <option value="published">Publicado</option>
              <option value="draft">Rascunho / oculto</option>
            </select>
          </label>
        </div>
        {["studies", "plans"].includes(kind) && (
          <label>
            Referência bíblica
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Ex.: João 15:1–8"
            />
          </label>
        )}
        {["events", "groups"].includes(kind) && (
          <>
            <div className="form-grid">
              <label>
                Data
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <label>
                Horário
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </label>
            </div>
            <label>
              Local
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </label>
          </>
        )}
        {kind === "groups" && can("admin") && (
          <label>
            Responsável
            <select
              value={leaderId}
              onChange={(e) => setLeaderId(e.target.value)}
            >
              <option value="">Selecionar responsável</option>
              {people.data
                .filter((p) => p.status === "approved")
                .map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.displayName}
                  </option>
                ))}
            </select>
          </label>
        )}
        {["ministries", "teams"].includes(kind) && (
          <fieldset>
            <legend>Integrantes aprovados</legend>
            {people.data
              .filter((p) => p.status === "approved")
              .map((p) => (
                <label className="checkbox" key={p.userId}>
                  <input
                    type="checkbox"
                    checked={members.includes(p.userId)}
                    onChange={(e) =>
                      setMembers(
                        e.target.checked
                          ? [...members, p.userId]
                          : members.filter((id) => id !== p.userId),
                      )
                    }
                  />
                  <span>{p.displayName}</span>
                </label>
              ))}
          </fieldset>
        )}
        {kind === "plans" && (
          <fieldset>
            <legend>Dias de leitura</legend>
            {days.map((d, i) => (
              <div className="plan-day-editor" key={i}>
                <div className="section-heading">
                  <strong>Dia {i + 1}</strong>
                  {days.length > 1 && (
                    <button
                      type="button"
                      aria-label={"Remover dia " + (i + 1)}
                      className="icon-button"
                      onClick={() => setDays(days.filter((_, n) => n !== i))}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
                <label>
                  Título do dia {i + 1}
                  <input
                    required
                    value={d.title}
                    onChange={(e) =>
                      setDays(
                        days.map((v, n) =>
                          n === i ? { ...v, title: e.target.value } : v,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  Passagem do dia {i + 1}
                  <input
                    required
                    value={d.reference}
                    onChange={(e) =>
                      setDays(
                        days.map((v, n) =>
                          n === i ? { ...v, reference: e.target.value } : v,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  Reflexão do dia {i + 1}
                  <textarea
                    required
                    value={d.body}
                    onChange={(e) =>
                      setDays(
                        days.map((v, n) =>
                          n === i ? { ...v, body: e.target.value } : v,
                        ),
                      )
                    }
                  />
                </label>
              </div>
            ))}
            <button
              type="button"
              className="btn secondary"
              onClick={() =>
                setDays([...days, { title: "", reference: "", body: "" }])
              }
            >
              <Plus size={16} />
              Adicionar dia
            </button>
          </fieldset>
        )}
        <button className="btn full" disabled={saving}>
          {saving ? "Salvando…" : "Salvar conteúdo"}
        </button>
      </form>
    </Modal>
  );
}
