import { useState, useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { Radio, Wifi, WifiOff, Check, BookOpen } from "lucide-react";
import { useSession } from "../../app/SessionProvider";
import { useData, api } from "../../shared/api";
import type { WorshipState } from "../../shared/contracts";
import { Reader } from "../library/Reader";
import { useWorshipStream } from "./useWorshipStream";
import { PageTitle, LoadState, Empty, Tag } from "../../components/UI";
export function LivePage() {
  const { code } = useParams(),
    { church, setChurch, setWorshipCode } = useSession();
  const list = useData<WorshipState[]>(
    !code ? "/churches/" + church.id + "/worship" : null,
    [],
  );
  const session = useData<WorshipState | null>(
    code ? "/worship/by-code/" + encodeURIComponent(code) : null,
    null,
  );
  const [entered, setEntered] = useState("");
  const navigate = useNavigate();
  const liveId = code
    ? session.data?.id
    : list.data.find((s) => s.status === "live")?.id;
  const stream = useWorshipStream(liveId);
  const state =
      stream.state || session.data || list.data.find((s) => s.id === liveId),
    [following, setFollowing] = useState(true),
    [frozen, setFrozen] = useState<WorshipState["current"]>(null);
  useEffect(() => {
    if (state) {
      if (code && state.churchId !== church.id) setChurch(state.churchId);
      setWorshipCode(state.code, state.churchId);
    }
  }, [state?.id]);
  return (
    <>
      <PageTitle
        eyebrow="JUNTOS NO MESMO MOMENTO"
        title={state?.title || "Culto conectado"}
        description="Acompanhe as passagens e os hinos selecionados pela sua igreja."
      />
      <LoadState
        loading={code ? session.loading : list.loading}
        error={code ? session.error : list.error}
        retry={code ? session.reload : list.reload}
      />
      {state ? (
        <>
          <div className="live-toolbar">
            <div>
              <Tag tone={state.status === "live" ? "green" : ""}>
                {state.status === "live" ? (
                  <>
                    <span className="live-dot" />
                    Ao vivo
                  </>
                ) : (
                  "Culto encerrado"
                )}
              </Tag>
              <span className="connection">
                {stream.connection === "offline" ? (
                  <WifiOff size={16} />
                ) : (
                  <Wifi size={16} />
                )}{" "}
                {stream.connection === "offline"
                  ? "Sem conexão. Exibindo último item."
                  : stream.connection === "connecting"
                    ? "Conectando…"
                    : "Conectado à igreja"}
              </span>
            </div>
            <span className="session-code">
              Código <strong>{state.code}</strong>
            </span>
          </div>
          {state.status === "ended" && (
            <div className="notice">
              Este culto terminou. Suas anotações continuam disponíveis no seu
              espaço.
            </div>
          )}
          {!following && (
            <div className="notice">
              Você está lendo no seu ritmo.
              <button onClick={() => setFollowing(true)}>Voltar ao vivo</button>
            </div>
          )}
          {(following ? state.current : frozen) ? (
            <Reader item={(following ? state.current : frozen)!} />
          ) : (
            <Empty title="Seu lugar está reservado">
              Assim que a liderança publicar uma passagem, ela aparecerá aqui.
            </Empty>
          )}
          <div className="live-bottom">
            <button
              className="btn secondary"
              onClick={() => {
                setFrozen(state.current);
                setFollowing(false);
              }}
            >
              Pausar acompanhamento
            </button>
            <Link className="text-link" to={"/biblia?from=" + state.code}>
              <BookOpen size={17} />
              Consultar outra passagem
            </Link>
          </div>
        </>
      ) : (
        !list.loading &&
        !session.loading && (
          <Empty title="Nenhum culto ativo neste momento">
            Você pode entrar em outra sessão usando o código da igreja.
          </Empty>
        )
      )}
      <section className="join-session">
        <Radio size={22} />
        <div>
          <h3>Recebeu um código?</h3>
          <p>Entre em outro culto da sua igreja.</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFollowing(true);
            navigate("/culto/" + entered.trim().toUpperCase());
          }}
        >
          <input
            aria-label="Código do culto"
            placeholder="Ex.: ELO123"
            maxLength={12}
            required
            value={entered}
            onChange={(e) => setEntered(e.target.value)}
          />
          <button className="btn">Conectar</button>
        </form>
      </section>
    </>
  );
}
