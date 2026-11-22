import { Link, useParams } from "react-router-dom";
import { useState } from "react";
import { BookOpen, Check, Bookmark, Clock, Headphones } from "lucide-react";
import { useSession } from "../../app/SessionProvider";
import { useData, send } from "../../shared/api";
import type { Content } from "../../shared/contracts";
import { PageTitle, Empty, LoadState, Tag } from "../../components/UI";
export function LearningPage() {
  const { church } = useSession(),
    [filter, setFilter] = useState("Tudo");
  const studies = useData<Content[]>("/churches/" + church.id + "/studies", []),
    plans = useData<Content[]>("/churches/" + church.id + "/plans", []);
  return (
    <>
      <PageTitle
        eyebrow="OUVIR, ENTENDER, VIVER"
        title="Uma fé que cria raízes."
        description="Estudos e reflexões para caminhar com a Palavra durante a semana."
      />
      <div className="filter-tabs">
        {["Tudo", "Estudo bíblico", "Devocional", "Planos"].map((t) => (
          <button
            className={filter === t ? "active" : ""}
            key={t}
            onClick={() => setFilter(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <LoadState
        loading={studies.loading || plans.loading}
        error={studies.error || plans.error}
        retry={() => {
          studies.reload();
          plans.reload();
        }}
      />
      <div className="learning-grid">
        {filter !== "Planos" &&
          studies.data
            .filter((s) => filter === "Tudo" || s.category === filter)
            .map((s, i) => (
              <Link
                className="learning-card"
                to={"/aprender/" + s.id}
                key={s.id}
              >
                <div className={"study-art art-" + i}>
                  <span className="art-word">
                    {s.category === "Devocional" ? "um novo dia" : "permanecer"}
                    <span>{s.reference}</span>
                  </span>
                </div>
                <div>
                  <Tag>{s.category || "Estudo bíblico"}</Tag>
                  <h2>{s.title}</h2>
                  <p>{s.body.slice(0, 125)}…</p>
                  <small>{s.author}</small>
                </div>
              </Link>
            ))}
        {(filter === "Tudo" || filter === "Planos") &&
          plans.data.map((p) => (
            <Link
              className="learning-card plan-feature"
              to={"/aprender/" + p.id}
              key={p.id}
            >
              <div className="plan-feature-art">
                <BookOpen size={42} strokeWidth={1.2} />
                <span>dia após dia.</span>
              </div>
              <div>
                <Tag>Plano de leitura · {p.days?.length} dias</Tag>
                <h2>{p.title}</h2>
                <p>{p.body}</p>
                <small>{p.author}</small>
              </div>
            </Link>
          ))}
      </div>
      {!studies.loading && !studies.data.length && !plans.data.length && (
        <Empty title="Vamos aprender juntos">
          A liderança ainda não publicou estudos nesta igreja.
        </Empty>
      )}
    </>
  );
}
export function StudyPage() {
  const { id } = useParams(),
    { me, notify } = useSession(),
    content = useData<Content | null>(id ? "/content/" + id : null, null),
    progress = useData<{ planId: string; day: number }[]>(
      me.user ? "/me/progress" : null,
      [],
    ),
    [day, setDay] = useState(0),
    [saving, setSaving] = useState(false);
  const study = content.data,
    completed = !!progress.data.find(
      (p) => p.planId === id && p.day === day + 1,
    ),
    chapter = study?.days?.[day];
  const finish = async () => {
    if (!me.user) {
      notify("Escolha o perfil de fiel para acompanhar seu progresso.");
      return;
    }
    setSaving(true);
    try {
      await send("/me/progress", {
        planId: id,
        day: day + 1,
        completed: !completed,
      });
      progress.reload();
      notify(
        completed ? "Leitura desmarcada." : "Mais um passo na sua caminhada.",
      );
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <Link className="back-link" to="/aprender">
        Todos os estudos
      </Link>
      <LoadState
        loading={content.loading}
        error={content.error}
        retry={content.reload}
      />
      {study && (
        <div className="study-detail">
          <header>
            <Tag>{study.category || "Estudo da igreja"}</Tag>
            <h1>{study.title}</h1>
            <p>{study.author}</p>
          </header>
          {study.kind === "plans" && (
            <div className="day-tabs">
              {study.days?.map((d, i) => (
                <button
                  key={i}
                  className={day === i ? "active" : ""}
                  onClick={() => setDay(i)}
                >
                  {progress.data.some(
                    (p) => p.planId === id && p.day === i + 1,
                  ) ? (
                    <Check size={16} />
                  ) : (
                    <span>{i + 1}</span>
                  )}
                  Dia {i + 1}
                </button>
              ))}
            </div>
          )}
          <article className="reading-article">
            {chapter && <h2>{chapter.title}</h2>}
            <div className="reference-heading">
              <BookOpen size={19} />
              {chapter?.reference ||
                study.reference ||
                "Reflexão da comunidade"}
            </div>
            {(chapter?.body || study.body).split("\n\n").map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            <div className="reflection-box">
              <h3>Leve para a sua semana</h3>
              <p>
                O que você pode colocar em prática hoje? Registre uma reflexão e
                converse com seu grupo.
              </p>
              <Link className="text-link" to="/meu-espaco">
                Guardar uma anotação
              </Link>
            </div>
            {study.kind === "plans" && (
              <button
                className={"btn " + (completed ? "secondary" : "")}
                onClick={finish}
                disabled={saving}
              >
                {completed ? <Check size={18} /> : <BookOpen size={18} />}{" "}
                {completed ? "Leitura concluída" : "Concluir leitura"}
              </button>
            )}
          </article>
          <footer className="reading-footer">
            Conteúdo editorial de demonstração. Leia as referências na sua
            Bíblia e converse com a liderança sobre dúvidas de interpretação.
          </footer>
        </div>
      )}
    </>
  );
}
