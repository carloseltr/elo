import { useSession } from "../../app/SessionProvider";
import { send, useData } from "../../shared/api";
import type { Church } from "../../shared/contracts";
import { Empty, LoadState, PageTitle, Tag } from "../../components/UI";
import type { ChurchAccount } from "./AccountBanner";

type Row = Church & {
  account: ChurchAccount;
  listed: boolean;
  members: number;
  createdAt: string | null;
};
const statusLabel: Record<string, string> = {
  trial: "Teste",
  active: "Ativa",
  past_due: "Pagamento pendente",
  suspended: "Suspensa",
  canceled: "Cancelada",
};

/** Console da plataforma: somente situação comercial das igrejas. */
export function PlatformPage() {
  const { me, notify } = useSession();
  const rows = useData<Row[]>(
    me.platformAdmin ? "/platform/churches" : null,
    [],
  );
  if (!me.platformAdmin)
    return (
      <Empty title="Área restrita">Disponível para a equipe do Elo.</Empty>
    );
  const update = async (id: string, body: Record<string, unknown>) => {
    try {
      await send("/platform/churches/" + id, body, "PATCH");
      rows.reload();
    } catch (e) {
      notify((e as Error).message);
    }
  };
  const count = (status: string) =>
    rows.data.filter((r) => r.account.status === status).length;
  return (
    <>
      <PageTitle
        eyebrow="PLATAFORMA"
        title="Igrejas no Elo"
        description="Situação das assinaturas. Dados internos das igrejas não aparecem aqui."
      />
      <div className="admin-summary">
        <div>
          <span>
            <strong>{rows.data.length}</strong>Igrejas
          </span>
        </div>
        <div>
          <span>
            <strong>{count("trial")}</strong>Em teste
          </span>
        </div>
        <div>
          <span>
            <strong>{count("active")}</strong>Ativas
          </span>
        </div>
      </div>
      <LoadState
        loading={rows.loading}
        error={rows.error}
        retry={rows.reload}
      />
      <div className="member-list">
        {rows.data.map((r) => (
          <article className="member-row" key={r.id}>
            <span className="church-avatar">{r.initials}</span>
            <div>
              <h3>{r.name}</h3>
              <p>
                {r.city} · {r.members} membro(s)
                {r.account.trialEndsAt &&
                  r.account.status === "trial" &&
                  " · teste até " +
                    new Date(r.account.trialEndsAt).toLocaleDateString("pt-BR")}
              </p>
            </div>
            <Tag tone={r.account.active ? "green" : ""}>
              {statusLabel[r.account.status]}
            </Tag>
            <select
              aria-label={"Situação de " + r.name}
              value={r.account.status}
              onChange={(e) => update(r.id, { status: e.target.value })}
            >
              {Object.entries(statusLabel).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <button
              className="text-button"
              onClick={() =>
                update(r.id, {
                  status: "trial",
                  trialEndsAt: new Date(
                    Math.max(
                      Date.now(),
                      Date.parse(r.account.trialEndsAt || "") || 0,
                    ) +
                      14 * 86_400_000,
                  ).toISOString(),
                })
              }
            >
              +14 dias de teste
            </button>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={r.listed}
                onChange={(e) => update(r.id, { listed: e.target.checked })}
              />
              <span>No diretório</span>
            </label>
          </article>
        ))}
      </div>
      <Leads />
    </>
  );
}

type Lead = {
  id: number;
  name: string;
  email: string;
  church: string;
  city: string;
  size: string | null;
  message: string | null;
  createdAt: string;
  handled: boolean;
};

/** Interessados que deixaram contato no site. */
function Leads() {
  const { notify } = useSession();
  const leads = useData<Lead[]>("/platform/leads", []);
  const mark = async (id: number, handled: boolean) => {
    try {
      await send("/platform/leads/" + id, { handled }, "PATCH");
      leads.reload();
    } catch (e) {
      notify((e as Error).message);
    }
  };
  return (
    <>
      <h2>Interessados ({leads.data.filter((l) => !l.handled).length} novos)</h2>
      {!leads.loading && !leads.data.length && (
        <p className="muted">Nenhum contato recebido pelo site ainda.</p>
      )}
      <div className="member-list">
        {leads.data.map((l) => (
          <article className="member-row" key={l.id}>
            <div>
              <h3>
                {l.church} · {l.city}
              </h3>
              <p>
                {l.name} · <a href={"mailto:" + l.email}>{l.email}</a>
                {l.size && " · " + l.size} ·{" "}
                {new Date(l.createdAt).toLocaleDateString("pt-BR")}
              </p>
              {l.message && <p>{l.message}</p>}
            </div>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={l.handled}
                onChange={(e) => mark(l.id, e.target.checked)}
              />
              <span>Atendido</span>
            </label>
          </article>
        ))}
      </div>
    </>
  );
}
