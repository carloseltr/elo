import { Link } from "react-router-dom";
import {
  Radio,
  BookOpen,
  Heart,
  CalendarDays,
  Bookmark,
  Users,
  Quote,
  Check,
} from "lucide-react";
import { useSession } from "../../app/SessionProvider";
import { useData, dateLabel } from "../../shared/api";
import type { Content, WorshipState } from "../../shared/contracts";
import { PageTitle, Tag, LoadState, Empty } from "../../components/UI";
export function HomePage() {
  const { church, me } = useSession();
  const sessions = useData<WorshipState[]>(
      "/churches/" + church.id + "/worship",
      [],
    ),
    studies = useData<Content[]>("/churches/" + church.id + "/studies", []),
    events = useData<Content[]>("/churches/" + church.id + "/events", []),
    plans = useData<Content[]>("/churches/" + church.id + "/plans", []);
  const live = sessions.data.find((s) => s.status === "live");
  return (
    <>
      <div className="home-heading">
        <div>
          <p className="eyebrow">BEM-VINDO À SUA COMUNIDADE</p>
          <h1>Sua fé encontra companhia.</h1>
          <p>Na Palavra, no culto e em cada dia da sua caminhada.</p>
        </div>
        <span className="date-chip">
          <CalendarDays size={17} />
          {new Intl.DateTimeFormat("pt-BR", {
            day: "numeric",
            month: "long",
            timeZone: "America/Sao_Paulo",
          }).format(new Date())}
        </span>
      </div>
      <section className="home-hero">
        <div className="hero-copy">
          <Tag tone="light">
            {live ? (
              <>
                <span className="live-dot" /> Culto acontecendo agora
              </>
            ) : (
              "Juntos na Palavra"
            )}
          </Tag>
          <h2>
            Uma igreja.
            <br />
            Muitas histórias.
            <br />
            <em>A mesma fé.</em>
          </h2>
          <p>
            {live
              ? "Acompanhe cada passagem com sua igreja. A Palavra chega até você, no tempo do culto."
              : church.description}
          </p>
          <Link
            className="btn ivory"
            to={live ? "/culto/" + live.code : "/aprender"}
          >
            {live ? <Radio size={18} /> : <BookOpen size={18} />}{" "}
            {live ? "Acompanhar culto" : "Explorar estudos"}
          </Link>
          {live && (
            <small className="hero-code">
              Código de acesso: <strong>{live.code}</strong>
            </small>
          )}
        </div>
        <div className="hero-photo">
          <img
            src="/community.jpg"
            alt="Pessoas reunidas em um momento de louvor"
          />
          <span className="photo-fade" />
        </div>
      </section>
      <div className="home-columns">
        <div className="home-main">
          <section className="section">
            <div className="section-heading">
              <h2>Um tempo com a Palavra</h2>
              <Link to="/aprender">Explorar estudos</Link>
            </div>
            <LoadState
              loading={studies.loading}
              error={studies.error}
              retry={studies.reload}
            />
            {!studies.loading && studies.data.length === 0 && (
              <Empty title="Os primeiros estudos vêm em breve">
                A liderança pode publicar os materiais desta igreja.
              </Empty>
            )}
            <div className="study-grid">
              {studies.data
                .slice()
                .sort((a, b) => (a.category === "Estudo bíblico" ? -1 : 1))
                .slice(0, 2)
                .map((s, i) => (
                  <Link
                    to={"/aprender/" + s.id}
                    key={s.id}
                    className="study-tile"
                  >
                    <div className={"study-art art-" + i}>
                      {i === 0 ? (
                        <span className="art-word">
                          permanecer<span>João 15</span>
                        </span>
                      ) : (
                        <>
                          <span className="sunrise" />
                          <span className="art-word">
                            um novo dia<span>um novo encontro</span>
                          </span>
                        </>
                      )}
                    </div>
                    <div className="study-tile-copy">
                      <span className="meta">
                        {s.category} · Leitura guiada
                      </span>
                      <h3>{s.title}</h3>
                      <p>{s.reference}</p>
                    </div>
                  </Link>
                ))}
            </div>
          </section>
          <section className="verse-strip">
            <Quote size={26} />
            <div>
              <span className="eyebrow">PARA LEVAR COM VOCÊ</span>
              <blockquote>“Eu sou a videira, vós sois os ramos”</blockquote>
              <Link to="/biblia?item=joao-15-5">João 15:5 · BLIVRE</Link>
            </div>
            <Bookmark size={23} />
          </section>
          <section className="section">
            <div className="section-heading">
              <h2>A vida acontece em comunidade</h2>
              <Link to="/comunidade">Ver agenda</Link>
            </div>
            <div className="event-list">
              {events.data
                .slice()
                .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
                .slice(0, 2)
                .map((e) => (
                  <Link
                    key={e.id}
                    to={"/comunidade/" + e.id}
                    className="event-row"
                  >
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
                    <span>
                      <h3>{e.title}</h3>
                      <p>
                        {e.time} · {e.location}
                      </p>
                    </span>
                    <span className="event-label">{e.category}</span>
                  </Link>
                ))}
            </div>
          </section>
        </div>
        <aside className="home-rail">
          <section className="plan-card">
            <div className="rail-icon">
              <BookOpen size={22} />
            </div>
            <p className="eyebrow">PASSO A PASSO</p>
            <h2>
              Pequenos encontros.
              <br />
              Raízes profundas.
            </h2>
            <p>Separe um momento do seu dia para ouvir, refletir e praticar.</p>
            {plans.data[0] ? (
              <>
                <div className="plan-days">
                  {plans.data[0].days?.slice(0, 5).map((_, index) => (
                    <span key={index}>
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  ))}
                </div>
                <Link className="btn full" to={"/aprender/" + plans.data[0].id}>
                  Começar plano de leitura
                </Link>
                <small>
                  {plans.data[0].days?.length || 0} dias · No seu ritmo
                </small>
              </>
            ) : (
              <Link className="btn full" to="/aprender">
                Conhecer estudos
              </Link>
            )}
          </section>
          <section className="prayer-card">
            <Heart size={24} />
            <h3>
              Você não precisa
              <br />
              caminhar sozinho.
            </h3>
            <p>Compartilhe seu pedido com a equipe de oração da igreja.</p>
            <Link to="/oracao">Pedir oração</Link>
          </section>
          <Link className="community-note" to="/comunidade">
            <Users size={20} />
            <span>
              Encontre seu lugar
              <br />
              <strong>Conheça nossos grupos</strong>
            </span>
          </Link>
        </aside>
      </div>
    </>
  );
}
