import { Link, useParams } from "react-router-dom";
import { ReportButton } from "../../components/Report";
import {
  CalendarDays,
  MapPin,
  Clock,
  Users,
  Heart,
  Check,
  MessageCircle,
} from "lucide-react";
import { useState } from "react";
import { useSession } from "../../app/SessionProvider";
import { useData, send, api, dateLabel } from "../../shared/api";
import type { Content } from "../../shared/contracts";
import { PageTitle, LoadState, Empty, Tag } from "../../components/UI";
export function CommunityPage() {
  const { church } = useSession(),
    [tab, setTab] = useState("Agenda");
  const events = useData<Content[]>("/churches/" + church.id + "/events", []),
    groups = useData<Content[]>("/churches/" + church.id + "/groups", []),
    announcements = useData<Content[]>(
      "/churches/" + church.id + "/announcements",
      [],
    );
  return (
    <>
      <PageTitle
        eyebrow="A IGREJA ALÉM DO DOMINGO"
        title="Pertencer faz a diferença."
        description="Encontre pessoas, compartilhe a vida e caminhe com sua comunidade."
      />
      <div className="community-banner">
        <Users size={32} strokeWidth={1.4} />
        <div>
          <h2>{church.name}</h2>
          <p>{church.description}</p>
        </div>
        <Link className="btn secondary" to="/oracao">
          <Heart size={17} />
          Oração em comunidade
        </Link>
      </div>
      <div className="filter-tabs">
        {["Agenda", "Grupos", "Avisos"].map((t) => (
          <button
            key={t}
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <LoadState
        loading={events.loading || groups.loading || announcements.loading}
        error={events.error || groups.error || announcements.error}
        retry={() => {
          events.reload();
          groups.reload();
          announcements.reload();
        }}
      />
      {tab === "Agenda" && (
        <div className="community-grid">
          {events.data
            .slice()
            .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
            .map((e) => (
              <Link
                className="event-card"
                key={e.id}
                to={"/comunidade/" + e.id}
              >
                <div className="event-card-header">
                  <span className="calendar-tile">
                    <small>
                      {e.date
                        ? new Date(e.date + "T12:00:00")
                            .toLocaleDateString("pt-BR", { month: "short" })
                            .replace(".", "")
                        : ""}
                    </small>
                    <strong>{e.date?.slice(8)}</strong>
                  </span>
                  <Tag>{e.category || "Encontro"}</Tag>
                </div>
                <h2>{e.title}</h2>
                <p>{e.body}</p>
                <div className="event-details">
                  <span>
                    <Clock size={16} />
                    {e.time}
                  </span>
                  <span>
                    <MapPin size={16} />
                    {e.location}
                  </span>
                </div>
                <span className="text-link">Conhecer o encontro</span>
              </Link>
            ))}
        </div>
      )}
      {tab === "Grupos" && (
        <div className="community-grid">
          {groups.data.map((g) => (
            <Link className="group-card" key={g.id} to={"/comunidade/" + g.id}>
              <div className="group-visual">
                <Users size={44} strokeWidth={1} />
              </div>
              <Tag>{g.category || "Grupo da igreja"}</Tag>
              <h2>{g.title}</h2>
              <p>{g.body}</p>
              <span className="text-link">Conhecer o grupo</span>
            </Link>
          ))}
        </div>
      )}
      {tab === "Avisos" && (
        <div className="announcements">
          {announcements.data.map((a) => (
            <article key={a.id}>
              <MessageCircle size={23} />
              <div>
                <Tag>{a.category || "Aviso da igreja"}</Tag>
                <h2>{a.title}</h2>
                <p>{a.body}</p>
                <small>{a.author}</small>
              </div>
            </article>
          ))}
        </div>
      )}
      {!events.loading &&
        !(
          tab === "Agenda"
            ? events.data
            : tab === "Grupos"
              ? groups.data
              : announcements.data
        ).length && (
          <Empty title="Novos encontros estão por vir">
            A liderança pode preparar a agenda e os grupos desta igreja.
          </Empty>
        )}
    </>
  );
}
export function CommunityDetail() {
  const { id } = useParams(),
    { me, church, can, notify } = useSession(),
    content = useData<Content | null>(id ? "/content/" + id : null, null),
    registrations = useData<string[]>(me.user ? "/me/registrations" : null, []),
    [busy, setBusy] = useState(false);
  const c = content.data?.churchId === church.id ? content.data : null,
    registered = !!id && registrations.data.includes(id);
  const toggle = async () => {
    if (!can()) {
      notify("Entre como membro aprovado desta igreja para participar.");
      return;
    }
    setBusy(true);
    try {
      await api("/events/" + id + "/registration", {
        method: registered ? "DELETE" : "POST",
      });
      registrations.reload();
      notify(
        registered ? "Inscrição cancelada." : "Sua presença está confirmada.",
      );
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Link to="/comunidade" className="back-link">
        Voltar para a comunidade
      </Link>
      <LoadState
        loading={content.loading}
        error={content.error}
        retry={content.reload}
      />
      {content.data && !c && (
        <Empty title="Este encontro pertence a outra igreja">
          Volte para a comunidade selecionada.
        </Empty>
      )}
      {c && (
        <article className="community-detail">
          <div className="detail-symbol">
            {c.kind === "groups" ? (
              <Users size={44} />
            ) : (
              <CalendarDays size={44} />
            )}
          </div>
          <Tag>{c.category || "Encontro da comunidade"}</Tag>
          <h1>{c.title}</h1>
          <p className="lead">{c.body}</p>
          <div className="detail-facts">
            <span>
              <CalendarDays size={20} />
              {dateLabel(c.date) || "Encontros da comunidade"}
            </span>
            <span>
              <Clock size={20} />
              {c.time || "Consulte a liderança"}
            </span>
            <span>
              <MapPin size={20} />
              {c.location || "Na sua igreja"}
            </span>
          </div>
          {c.kind === "events" ? (
            <button
              className={"btn " + (registered ? "secondary" : "")}
              onClick={toggle}
              disabled={busy}
            >
              {registered ? <Check size={18} /> : <Users size={18} />}{" "}
              {registered ? "Cancelar minha inscrição" : "Quero participar"}
            </button>
          ) : (
            <div className="notice">
              Para participar, procure o responsável pelo grupo no próximo
              encontro da igreja.
            </div>
          )}
          {me.demoMode && (
            <p className="catalog-note">
              Encontro fictício para demonstração do Elo.
            </p>
          )}
          <ReportButton kind="content" id={c.id} label="Denunciar conteúdo" />
        </article>
      )}
    </>
  );
}
