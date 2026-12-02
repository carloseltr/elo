import { useState } from "react";
import {
  Plus,
  Pencil,
  EyeOff,
  Users,
  BookOpen,
  ShieldCheck,
  Check,
} from "lucide-react";
import { useSession } from "../../app/SessionProvider";
import { api, send, useData } from "../../shared/api";
import type { Content, Member, Role } from "../../shared/contracts";
import { PageTitle, Empty, LoadState, Modal, Tag } from "../../components/UI";
import { ContentEditor } from "./ContentEditor";
import { ReportsQueue } from "../../components/Report";
import { InvitesPanel } from "../church/InvitesPanel";
import { AccountBanner } from "../church/AccountBanner";
const labels: Record<string, string> = {
  studies: "Estudos",
  plans: "Planos",
  announcements: "Avisos",
  events: "Eventos",
  groups: "Grupos",
  ministries: "Ministérios",
  teams: "Equipes",
  memberships: "Membros",
  invites: "Convites",
  reports: "Denúncias",
};
export function AdminPage() {
  const { can, church, notify, me } = useSession(),
    [kind, setKind] = useState("studies"),
    [editing, setEditing] = useState<Content | true | null>(null),
    [member, setMember] = useState<Member | null>(null);
  const allowed = can("admin")
    ? Object.keys(labels)
    : can("editor")
      ? ["studies", "plans", "reports"]
      : can("group_leader")
        ? ["groups"]
        : [];
  const active = allowed.includes(kind) ? kind : allowed[0] || "studies";
  const data = useData<Content[]>(
    (can("admin") || can("editor") || can("group_leader")) &&
      !["memberships", "reports", "invites"].includes(active)
      ? "/churches/" +
          church.id +
          "/" +
          active +
          (can("admin") ||
          active === "groups" ||
          ["studies", "plans"].includes(active)
            ? "?manage=1"
            : "")
      : null,
    [],
  );
  const members = useData<Member[]>(
    can("admin") ? "/churches/" + church.id + "/memberships" : null,
    [],
  );
  if (!allowed.length)
    return (
      <Empty title="Uma área para cuidar da igreja">
        Entre com uma conta de liderança autorizada.
      </Empty>
    );
  return (
    <>
      <PageTitle
        eyebrow="ESPAÇO DA LIDERANÇA"
        title="Cuidar de cada conexão."
        description="Organize os conteúdos, as pessoas e os encontros da sua igreja."
        action={
          !["memberships", "reports", "invites"].includes(active) &&
          (can("admin") || can("editor")) && (
            <button className="btn" onClick={() => setEditing(true)}>
              <Plus size={17} />
              Criar {labels[active].toLowerCase()}
            </button>
          )
        }
      />
      <AccountBanner />
      <div className="admin-summary">
        <div>
          <Users size={22} />
          <span>
            <strong>
              {members.data.filter((m) => m.status === "approved").length}
            </strong>
            Membros aprovados
          </span>
        </div>
        <div>
          <ShieldCheck size={22} />
          <span>
            <strong>
              {members.data.filter((m) => m.status === "pending").length}
            </strong>
            Vínculos para revisar
          </span>
        </div>
        <div>
          <BookOpen size={22} />
          <span>
            <strong>{church.initials}</strong>
            {me.demoMode ? "Espaço de demonstração" : church.name}
          </span>
        </div>
      </div>
      <div className="filter-tabs admin-tabs">
        {allowed.map((k) => (
          <button
            key={k}
            className={active === k ? "active" : ""}
            onClick={() => {
              setKind(k);
              setEditing(null);
            }}
          >
            {labels[k]}
          </button>
        ))}
      </div>
      <LoadState
        loading={data.loading || members.loading}
        error={data.error || members.error}
        retry={() => {
          data.reload();
          members.reload();
        }}
      />
      {active === "invites" ? (
        <InvitesPanel />
      ) : active === "reports" ? (
        <ReportsQueue kind={can("admin") ? undefined : "content"} />
      ) : active === "memberships" ? (
        <div className="member-list">
          {members.data.map((m) => (
            <article className="member-row" key={m.userId}>
              <span className="avatar">{m.displayName[0]}</span>
              <div>
                <h3>{m.displayName}</h3>
                <p>
                  {m.status === "pending"
                    ? "Solicitação de vínculo"
                    : m.roles
                        .map(
                          (r) =>
                            ({
                              member: "Membro",
                              admin: "Administrador",
                              operator: "Operador",
                              editor: "Editor",
                              group_leader: "Líder de grupo",
                            })[r],
                        )
                        .join(" · ")}
                </p>
              </div>
              <Tag tone={m.status === "approved" ? "green" : ""}>
                {m.status === "approved" ? "Aprovado" : "Pendente"}
              </Tag>
              <button className="btn secondary" onClick={() => setMember(m)}>
                Gerenciar acesso
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="admin-content-list">
          {data.data.map((c) => (
            <article key={c.id}>
              <div>
                <Tag tone={c.status === "published" ? "green" : ""}>
                  {c.status === "published" ? "Publicado" : "Rascunho"}
                </Tag>
                <h3>{c.title}</h3>
                <p>
                  {c.body.slice(0, 160)}
                  {c.body.length > 160 ? "…" : ""}
                </p>
                {c.members && (
                  <small>{c.members.length} integrante(s) nesta equipe</small>
                )}
              </div>
              <div className="admin-item-actions">
                <button className="btn secondary" onClick={() => setEditing(c)}>
                  <Pencil size={15} />
                  Editar
                </button>
                {(can("admin") || can("editor")) && (
                  <button
                    className="icon-button"
                    aria-label={"Ocultar " + c.title}
                    onClick={async () => {
                      try {
                        await api(
                          "/churches/" + church.id + "/" + active + "/" + c.id,
                          { method: "DELETE" },
                        );
                        data.reload();
                        notify("Conteúdo oculto da comunidade.");
                      } catch (e) {
                        notify((e as Error).message);
                      }
                    }}
                  >
                    <EyeOff size={18} />
                  </button>
                )}
              </div>
            </article>
          ))}
          {!data.loading && !data.data.length && (
            <Empty title="Este espaço está pronto para começar">
              Crie o primeiro conteúdo para sua igreja.
            </Empty>
          )}
        </div>
      )}
      {editing && (
        <ContentEditor
          kind={active}
          item={editing === true ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            data.reload();
          }}
        />
      )}
      {member && (
        <MemberEditor
          member={member}
          onClose={() => setMember(null)}
          onSaved={() => {
            setMember(null);
            members.reload();
          }}
        />
      )}
    </>
  );
}
function MemberEditor({
  member,
  onClose,
  onSaved,
}: {
  member: Member;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { church, notify, refresh } = useSession(),
    [roles, setRoles] = useState<Role[]>(member.roles),
    [status, setStatus] = useState(member.status),
    [prayer, setPrayer] = useState(!!member.prayerTeam),
    [saving, setSaving] = useState(false);
  return (
    <Modal title={"Acesso · " + member.displayName} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await send("/churches/" + church.id + "/memberships", {
              userId: member.userId,
              roles: roles.length ? roles : ["member"],
              status,
              prayerTeam: prayer,
            });
            await refresh();
            onSaved();
            notify("Permissões atualizadas.");
          } catch (e) {
            notify((e as Error).message);
          } finally {
            setSaving(false);
          }
        }}
      >
        <label>
          Vínculo com a igreja
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as Member["status"])}
          >
            <option value="pending">Pendente</option>
            <option value="approved">Aprovado</option>
          </select>
        </label>
        <fieldset>
          <legend>Funções na igreja</legend>
          {(
            [
              ["member", "Membro"],
              ["operator", "Condução do culto"],
              ["editor", "Edição de estudos"],
              ["group_leader", "Liderança de grupo"],
              ["admin", "Administração da igreja"],
            ] as [Role, string][]
          ).map(([id, label]) => (
            <label className="checkbox" key={id}>
              <input
                type="checkbox"
                checked={roles.includes(id)}
                onChange={(e) =>
                  setRoles(
                    e.target.checked
                      ? [...roles, id]
                      : roles.filter((r) => r !== id),
                  )
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={prayer}
            onChange={(e) => setPrayer(e.target.checked)}
          />
          <span>
            Equipe de oração: pode ler pedidos privados e moderar publicação.
          </span>
        </label>
        <button className="btn full" disabled={saving}>
          {saving ? "Salvando…" : "Salvar permissões"}
        </button>
        <button
          type="button"
          className="text-button danger"
          disabled={saving}
          onClick={async () => {
            if (
              !window.confirm(
                "Remover " +
                  member.displayName +
                  " desta igreja? Os pedidos compartilhados voltam a ser privados.",
              )
            )
              return;
            setSaving(true);
            try {
              await api(
                "/churches/" + church.id + "/memberships/" + member.userId,
                { method: "DELETE" },
              );
              await refresh();
              onSaved();
              notify("Pessoa removida da igreja.");
            } catch (e) {
              notify((e as Error).message);
            } finally {
              setSaving(false);
            }
          }}
        >
          Remover da igreja
        </button>
      </form>
    </Modal>
  );
}
