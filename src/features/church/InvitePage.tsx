import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Ticket } from "lucide-react";
import { useSession } from "../../app/SessionProvider";
import { send, useData } from "../../shared/api";
import type { Church, Membership } from "../../shared/contracts";
import { LoadState, PageTitle } from "../../components/UI";

export function InvitePage() {
  const { code = "" } = useParams();
  const { me, setChurch, refresh, reloadChurches, notify } = useSession();
  const navigate = useNavigate();
  const invite = useData<{ church: Church; autoApprove: boolean } | null>(
    "/invites/" + encodeURIComponent(code),
    null,
  );
  const [busy, setBusy] = useState(false);
  const accept = async () => {
    setBusy(true);
    try {
      const r = await send<{ churchId: string; membership: Membership }>(
        "/invites/" + encodeURIComponent(code) + "/accept",
      );
      await refresh();
      await reloadChurches();
      setChurch(r.churchId);
      notify(
        r.membership.status === "approved"
          ? "Bem-vindo! Você agora participa desta igreja."
          : "Pedido enviado. A liderança vai aprovar seu vínculo.",
      );
      navigate("/");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageTitle eyebrow="CONVITE" title="Você foi convidado" />
      <LoadState
        loading={invite.loading}
        error={invite.error}
        retry={invite.reload}
      />
      {invite.data && (
        <article className="welcome-card invite-card">
          <Ticket size={24} />
          <span className="church-avatar">{invite.data.church.initials}</span>
          <h2>{invite.data.church.name}</h2>
          <p>{invite.data.church.city}</p>
          {invite.data.church.description && (
            <p className="muted">{invite.data.church.description}</p>
          )}
          {me.user ? (
            <button className="btn" disabled={busy} onClick={accept}>
              {busy ? "Entrando…" : "Participar desta igreja"}
            </button>
          ) : (
            <button
              className="btn"
              onClick={() =>
                window.dispatchEvent(new Event("elo:open-account"))
              }
            >
              Entrar para participar
            </button>
          )}
          {!invite.data.autoApprove && (
            <small className="muted">
              A liderança aprova os novos participantes.
            </small>
          )}
        </article>
      )}
    </>
  );
}
