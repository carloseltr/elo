import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Radio, Ticket, LogIn, Church } from "lucide-react";
import { useSession } from "../../app/SessionProvider";
import { PageTitle } from "../../components/UI";
import { nativeBuild } from "../../shared/platform";

const openAccount = () => window.dispatchEvent(new Event("elo:open-account"));

/** Primeira tela quando a pessoa ainda não participa de nenhuma igreja. */
export function WelcomePage() {
  const { me } = useSession();
  const navigate = useNavigate();
  const [worship, setWorship] = useState(""),
    [invite, setInvite] = useState("");
  const go = (path: string, value: string) => (e: FormEvent) => {
    e.preventDefault();
    const code = value.trim().toUpperCase();
    if (code) navigate(path + encodeURIComponent(code));
  };
  return (
    <>
      <PageTitle
        eyebrow="BEM-VINDO AO ELO"
        title="Sua fé encontra companhia."
        description="Acompanhe o culto, leia a Palavra e participe da sua igreja."
      />
      <div className="welcome-grid">
        <form className="welcome-card" onSubmit={go("/culto/", worship)}>
          <Radio size={24} />
          <h2>Estou no culto</h2>
          <p>Digite o código mostrado pela sua igreja. Não precisa de conta.</p>
          <label>
            Código do culto
            <input
              value={worship}
              maxLength={12}
              autoCapitalize="characters"
              onChange={(e) => setWorship(e.target.value)}
            />
          </label>
          <button className="btn">Acompanhar</button>
        </form>
        <form className="welcome-card" onSubmit={go("/convite/", invite)}>
          <Ticket size={24} />
          <h2>Recebi um convite</h2>
          <p>Use o código ou o link de convite enviado pela liderança.</p>
          <label>
            Código de convite
            <input
              value={invite}
              maxLength={8}
              autoCapitalize="characters"
              onChange={(e) => setInvite(e.target.value)}
            />
          </label>
          <button className="btn">Ver convite</button>
        </form>
        {!me.user && (
          <div className="welcome-card">
            <LogIn size={24} />
            <h2>Já participo</h2>
            <p>Entre na sua conta para ver suas igrejas, notas e planos.</p>
            <button className="btn secondary" onClick={openAccount}>
              Entrar
            </button>
          </div>
        )}
        {!nativeBuild && (
          <div className="welcome-card">
            <Church size={24} />
            <h2>Sou da liderança</h2>
            <p>Cadastre sua igreja e experimente o Elo gratuitamente.</p>
            <Link className="btn secondary" to="/cadastrar-igreja">
              Cadastrar minha igreja
            </Link>
          </div>
        )}
      </div>
      <p className="muted">
        <Link to="/biblia">Ler a Bíblia</Link> ·{" "}
        <Link to="/privacidade">Privacidade</Link>
      </p>
    </>
  );
}
