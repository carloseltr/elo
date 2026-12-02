import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Church as ChurchIcon } from "lucide-react";
import { useSession } from "../../app/SessionProvider";
import { send } from "../../shared/api";
import type { Church } from "../../shared/contracts";
import { Empty, PageTitle } from "../../components/UI";
import { nativeBuild } from "../../shared/platform";

/** Cadastro autônomo da igreja (painel web; a contratação não acontece nos apps). */
export function ChurchSignupPage() {
  const { me, setChurch, refresh, reloadChurches, notify } = useSession();
  const navigate = useNavigate();
  const [name, setName] = useState(""),
    [city, setCity] = useState(""),
    [description, setDescription] = useState(""),
    [busy, setBusy] = useState(false);
  if (nativeBuild)
    return (
      <Empty title="Cadastro pelo painel web">
        O cadastro e a assinatura da igreja são feitos pelo painel web do Elo.
      </Empty>
    );
  if (!me.user)
    return (
      <Empty title="Cadastre sua igreja">
        <ChurchIcon />
        <br />
        Entre com seu e-mail para começar. Você será a pessoa responsável pela
        administração da igreja no Elo.
        <br />
        <button
          className="btn"
          onClick={() => window.dispatchEvent(new Event("elo:open-account"))}
        >
          Entrar
        </button>
      </Empty>
    );
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await send<{
        church: Church;
        account: { trialEndsAt: string };
      }>("/churches", { name, city, description });
      await refresh();
      await reloadChurches();
      setChurch(r.church.id);
      notify(
        "Igreja cadastrada. Teste gratuito até " +
          new Date(r.account.trialEndsAt).toLocaleDateString("pt-BR") +
          ".",
      );
      navigate("/painel");
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageTitle
        eyebrow="PARA A LIDERANÇA"
        title="Cadastre sua igreja"
        description="Comece um período de teste gratuito. Você poderá convidar membros e conduzir o culto pelo celular."
      />
      <form className="stack-form signup-form" onSubmit={submit}>
        <label>
          Nome da igreja
          <input
            required
            minLength={3}
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Cidade e estado
          <input
            required
            minLength={2}
            maxLength={100}
            placeholder="Ex.: Recife, PE"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </label>
        <label>
          Frase de apresentação (opcional)
          <input
            maxLength={200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <p className="muted">
          A igreja não aparece em buscas públicas: as pessoas entram por
          convite.
        </p>
        <button className="btn" disabled={busy}>
          {busy ? "Cadastrando…" : "Cadastrar e começar o teste"}
        </button>
      </form>
    </>
  );
}
