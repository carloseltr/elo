import { useState, useLayoutEffect, useEffect } from "react";
import {
  NavLink,
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  House,
  BookOpen,
  Radio,
  Users,
  Heart,
  NotebookPen,
  Settings2,
  ChevronsUpDown,
  Link2,
  LogOut,
  Headphones,
  Church,
  ChevronDown,
  MonitorPlay,
  Sun,
  Moon,
  CircleUserRound,
} from "lucide-react";
import { useSession } from "./SessionProvider";
import { send } from "../shared/api";
import { Modal } from "../components/UI";
import { InstallPrompt, OfflineNotice } from "../components/InstallPrompt";
import { apiBase, channel, nativeBuild, panelMode } from "../shared/platform";
import { AccountModal } from "./AccountModal";
import { WelcomePage } from "../features/church/WelcomePage";

/** Telas que funcionam sem uma igreja selecionada. */
const CHURCHLESS =
  /^\/(culto|biblia|sobre|privacidade|convite|cadastrar-igreja|plataforma|meu-espaco|assinatura)(\/|$)/;

/** Pede a abertura da janela de conta a partir de qualquer tela. */
export const OPEN_ACCOUNT_EVENT = "elo:open-account";
const navigation = [
  { path: "/", label: "Início", icon: House },
  { path: "/culto", label: "Culto ao vivo", icon: Radio },
  { path: "/biblia", label: "Bíblia e Harpa", icon: BookOpen },
  { path: "/aprender", label: "Aprender", icon: Headphones },
  { path: "/comunidade", label: "Comunidade", icon: Users },
  { path: "/oracao", label: "Oração", icon: Heart },
  { path: "/meu-espaco", label: "Meu espaço", icon: NotebookPen },
];
export function AppShell() {
  const {
      me,
      church,
      churches,
      setChurch,
      worshipCode,
      can,
      login,
      logout,
      notify,
      busy,
    } = useSession(),
    [profiles, setProfiles] = useState(false),
    [account, setAccount] = useState(false),
    [churchPicker, setChurchPicker] = useState(false),
    [logging, setLogging] = useState(false),
    [dark, setDark] = useState(
      () => localStorage.getItem("elo-theme") === "dark",
    );
  // Perfis conhecidos só existem no demo web local; nunca no app das lojas.
  const demo = me.demoMode && !nativeBuild;
  const openAccount = () => (demo ? setProfiles(true) : setAccount(true));
  useEffect(() => {
    window.addEventListener(OPEN_ACCOUNT_EVENT, openAccount);
    return () => window.removeEventListener(OPEN_ACCOUNT_EVENT, openAccount);
  }, [demo]);
  // Conta nova: pedir o nome de exibição antes de seguir.
  const needsName = !!me.user && !me.user.displayName;
  const location = useLocation();
  const navigate = useNavigate();
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  const select = async (p: string) => {
    setLogging(true);
    try {
      await login(p);
      setProfiles(false);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setLogging(false);
    }
  };
  const theme = () => {
    setDark(!dark);
    localStorage.setItem("elo-theme", dark ? "light" : "dark");
  };
  return (
    <div className={"app " + (dark ? "dark" : "")}>
      <aside className="sidebar">
        <Link to="/" className="brand">
          <Link2 size={35} strokeWidth={2.6} />
          <span>
            elo<span className="brand-dot">.</span>
          </span>
        </Link>
        <div className="brand-caption">Fé que nos aproxima</div>
        <button className="church-switch" onClick={() => setChurchPicker(true)}>
          <span className="church-avatar">{church.initials}</span>
          <span>
            <strong>{church.name}</strong>
            <small>Minha igreja</small>
          </span>
          <ChevronsUpDown size={14} />
        </button>
        <nav aria-label="Navegação principal">
          {navigation.map(({ path, label, icon: Icon }) => (
            <NavLink
              key={path}
              to={
                path === "/culto" && worshipCode
                  ? "/culto/" + worshipCode
                  : path
              }
              end={path === "/"}
            >
              <Icon size={20} />
              <span>{label}</span>
              {path === "/culto" && <span className="live-dot" />}
            </NavLink>
          ))}
        </nav>
        {(can("operator") ||
          can("editor") ||
          can("admin") ||
          can("group_leader")) && (
          <div className="leadership">
            <span className="sidebar-label">ESPAÇO DA LIDERANÇA</span>
            {can("operator") && (
              <NavLink to="/painel/culto">
                <MonitorPlay size={19} />
                Conduzir culto
              </NavLink>
            )}
            {(can("editor") || can("group_leader")) && (
              <NavLink to="/painel">
                <Settings2 size={19} />
                Administrar igreja
              </NavLink>
            )}
            {can("admin") && !nativeBuild && !me.demoMode && (
              <NavLink to="/assinatura">
                <Settings2 size={19} />
                Assinatura
              </NavLink>
            )}
          </div>
        )}
        <div className="sidebar-bottom">
          <p>
            Uma só fé.
            <br />
            <strong>Muitas conexões.</strong>
          </p>
          <button className="profile-button" onClick={openAccount}>
            <span className="avatar">{me.user?.displayName[0] || "V"}</span>
            <span>
              <strong>{me.user?.displayName || "Bem-vindo ao Elo"}</strong>
              <small>
                {me.user
                  ? demo
                    ? "Perfil de demonstração"
                    : "Minha conta"
                  : "Explore como visitante"}
              </small>
            </span>
            <ChevronDown size={16} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        {nativeBuild && channel !== "production" && (
          <div className="channel-bar" role="note">
            Build de desenvolvimento · API {apiBase.replace(/^https?:\/\//, "")}
          </div>
        )}
        {demo && (
          <div className="demo-bar">
            <span>Demonstração interativa</span>
            <span className="desktop-only">Igrejas e perfis fictícios</span>
            <button onClick={() => setProfiles(true)}>
              Perfis de demonstração
            </button>
          </div>
        )}
        <header className="topbar">
          <button
            className="mobile-brand"
            onClick={() => setChurchPicker(true)}
          >
            <Link2 size={25} />
            <strong>elo.</strong>
            <ChevronDown size={14} />
          </button>
          <div className="top-context">
            <Church size={17} />
            <span>{church.name}</span>
          </div>
          <div className="top-actions">
            {!nativeBuild && <InstallPrompt />}
            <span className="desktop-only">Sua caminhada, em comunidade.</span>
            <button
              className="icon-button"
              aria-label={dark ? "Usar tema claro" : "Usar tema escuro"}
              onClick={theme}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            {demo && me.user && (
              <button
                className="icon-button"
                aria-label="Sair do perfil"
                onClick={() => logout().catch((e) => notify(e.message))}
              >
                <LogOut size={19} />
              </button>
            )}
            {!demo && (
              <button
                className="icon-button"
                aria-label={me.user ? "Minha conta" : "Entrar na conta"}
                onClick={() => setAccount(true)}
              >
                <CircleUserRound size={20} />
              </button>
            )}
          </div>
        </header>
        <OfflineNotice />
        <main id="main" key={church.id + ":" + (me.user?.id || "visitor")}>
          {busy ? (
            <p className="muted" role="status">
              Carregando…
            </p>
          ) : panelMode &&
            !me.demoMode &&
            church.id &&
            !can("admin") &&
            !CHURCHLESS.test(location.pathname) ? (
            <PanelOnlyLeadership />
          ) : !church.id && !CHURCHLESS.test(location.pathname) ? (
            <WelcomePage />
          ) : (
            <Outlet />
          )}
        </main>
        <footer className="app-footer">
          <span>
            elo. <span>Juntos na Palavra, juntos na vida.</span>
          </span>
          <Link to="/sobre">
            {demo ? "Sobre a demonstração" : "Sobre o Elo"}
          </Link>
        </footer>
      </div>
      <nav className="mobile-nav" aria-label="Navegação do celular">
        {[
          navigation[0],
          navigation[1],
          navigation[2],
          navigation[3],
          navigation[4],
        ].map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={
              path === "/culto" && worshipCode ? "/culto/" + worshipCode : path
            }
            end={path === "/"}
          >
            <Icon size={20} />
            <span>
              {label === "Culto ao vivo"
                ? "Culto"
                : label === "Bíblia e Harpa"
                  ? "Bíblia"
                  : label}
            </span>
          </NavLink>
        ))}
      </nav>
      {profiles && demo && (
        <Modal
          title="Conheça cada experiência"
          onClose={() => setProfiles(false)}
        >
          <p className="muted">
            Todos os perfis abaixo são fictícios. Abra uma janela anônima para
            testar pastor e fiel ao mesmo tempo.
          </p>
          <div className="profile-list">
            {[
              [
                "admin",
                "Pastor e administrador",
                "Conduza o culto, publique estudos e cuide da igreja.",
              ],
              [
                "operator",
                "Equipe de mídia",
                "Selecione passagens e conduza o acompanhamento.",
              ],
              [
                "member",
                "Fiel · Lucas",
                "Aprenda, anote e participe da comunidade.",
              ],
              [
                "leader",
                "Líder de grupo",
                "Acompanhe o grupo sob sua responsabilidade.",
              ],
              [
                "guest",
                "Novo participante",
                "Solicite vínculo e conheça o acolhimento.",
              ],
              [
                "other",
                "Outra igreja · Ana",
                "Explore a separação entre igrejas.",
              ],
            ].map(([p, title, body]) => (
              <button key={p} disabled={logging} onClick={() => select(p)}>
                <span className="avatar">{title[0]}</span>
                <span>
                  <strong>{title}</strong>
                  <small>{body}</small>
                </span>
              </button>
            ))}
          </div>
          {me.auth?.email && (
            <button
              className="text-button"
              onClick={() => {
                setProfiles(false);
                setAccount(true);
              }}
            >
              Entrar com e-mail
            </button>
          )}
        </Modal>
      )}
      {(account || needsName) && (
        <AccountModal onClose={() => setAccount(false)} />
      )}
      {churchPicker && (
        <Modal title="Minha igreja" onClose={() => setChurchPicker(false)}>
          <p className="muted">Escolha qual comunidade deseja acompanhar.</p>
          <div className="profile-list">
            {churches.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setChurch(c.id);
                  navigate("/");
                  setChurchPicker(false);
                }}
              >
                <span className="church-avatar">{c.initials}</span>
                <span>
                  <strong>{c.name}</strong>
                  <small>
                    {c.city} ·{" "}
                    {c.id === church.id
                      ? "Selecionada"
                      : demo
                        ? "Igreja de demonstração"
                        : "Disponível"}
                  </small>
                </span>
              </button>
            ))}
          </div>
          {me.user && !can() && church.id && <MembershipRequest />}
          <form
            className="invite-entry"
            onSubmit={(e) => {
              e.preventDefault();
              const code = new FormData(e.currentTarget)
                .get("invite")
                ?.toString()
                .trim()
                .toUpperCase();
              if (!code) return;
              setChurchPicker(false);
              navigate("/convite/" + encodeURIComponent(code));
            }}
          >
            <label>
              Entrar em outra igreja com código de convite
              <input name="invite" maxLength={8} autoCapitalize="characters" />
            </label>
            <button className="btn secondary">Ver convite</button>
          </form>
          {!nativeBuild && (
            <p className="muted">
              <Link
                to="/cadastrar-igreja"
                onClick={() => setChurchPicker(false)}
              >
                Cadastrar uma igreja
              </Link>
              {me.platformAdmin && (
                <>
                  {" · "}
                  <Link to="/plataforma" onClick={() => setChurchPicker(false)}>
                    Console da plataforma
                  </Link>
                </>
              )}
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
function MembershipRequest() {
  const { church, notify, refresh } = useSession();
  const [sent, setSent] = useState(false);
  return (
    <button
      className="btn full"
      disabled={sent}
      onClick={async () => {
        try {
          await send("/churches/" + church.id + "/membership");
          await refresh();
          setSent(true);
          notify("Solicitação enviada à liderança.");
        } catch (e) {
          notify((e as Error).message);
        }
      }}
    >
      {sent ? "Solicitação enviada" : "Solicitar vínculo com esta igreja"}
    </button>
  );
}

/** O painel web é da liderança; membros usam os apps das lojas. */
function PanelOnlyLeadership() {
  return (
    <section className="welcome-card" role="status">
      <h2>Painel da liderança</h2>
      <p>
        Este endereço é usado pela administração da igreja. Para acompanhar o
        culto, ler a Bíblia e participar da comunidade, use o aplicativo Elo no
        seu celular.
      </p>
      <p>
        <Link to="/cadastrar-igreja">Cadastrar uma nova igreja</Link>
      </p>
    </section>
  );
}
