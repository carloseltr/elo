import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Plus, Trash2 } from "lucide-react";
import { useSession } from "../../app/SessionProvider";
import { api, send, useData } from "../../shared/api";
import { linkBase } from "../../shared/platform";
import { inviteLink } from "../../shared/links";
import { Empty, LoadState } from "../../components/UI";

type Invite = {
  code: string;
  expiresAt: string | null;
  maxUses: number | null;
  uses: number;
  autoApprove: boolean;
};

/** Convites da igreja: código, link e QR Code para novos membros. */
export function InvitesPanel() {
  const { church, notify } = useSession();
  const invites = useData<Invite[]>("/churches/" + church.id + "/invites", []);
  const [autoApprove, setAutoApprove] = useState(true),
    [days, setDays] = useState("30"),
    [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try {
      await send("/churches/" + church.id + "/invites", {
        autoApprove,
        days: days === "0" ? null : Number(days),
      });
      invites.reload();
      notify("Convite criado.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="invites-panel">
      <div className="invite-create">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={autoApprove}
            onChange={(e) => setAutoApprove(e.target.checked)}
          />
          <span>Aprovar automaticamente quem usar o convite</span>
        </label>
        <label>
          Validade
          <select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="7">7 dias</option>
            <option value="30">30 dias</option>
            <option value="90">90 dias</option>
            <option value="0">Sem prazo</option>
          </select>
        </label>
        <button className="btn" disabled={busy} onClick={create}>
          <Plus size={16} /> Criar convite
        </button>
      </div>
      <LoadState
        loading={invites.loading}
        error={invites.error}
        retry={invites.reload}
      />
      {!invites.loading && !invites.data.length && (
        <Empty title="Nenhum convite ativo">
          Crie um convite e compartilhe no grupo da igreja ou mostre o QR Code
          no telão.
        </Empty>
      )}
      <div className="notes-grid">
        {invites.data.map((i) => (
          <InviteCard
            key={i.code}
            invite={i}
            onRevoke={async () => {
              try {
                await api("/churches/" + church.id + "/invites/" + i.code, {
                  method: "DELETE",
                });
                invites.reload();
                notify("Convite desativado.");
              } catch (e) {
                notify((e as Error).message);
              }
            }}
          />
        ))}
      </div>
    </section>
  );
}

function InviteCard({
  invite,
  onRevoke,
}: {
  invite: Invite;
  onRevoke: () => void;
}) {
  const { notify } = useSession();
  const link = inviteLink(linkBase, invite.code);
  const [qr, setQr] = useState("");
  useEffect(() => {
    if (link)
      QRCode.toDataURL(link, {
        width: 160,
        margin: 1,
        color: { dark: "#183d4d", light: "#ffffff" },
      }).then(setQr);
  }, [link]);
  return (
    <article className="note-card invite-card">
      {qr && <img src={qr} alt={"QR Code do convite " + invite.code} />}
      <strong className="big-code">{invite.code}</strong>
      <small>
        {invite.autoApprove ? "Aprovação automática" : "Requer aprovação"} ·{" "}
        {invite.uses} uso(s)
        {invite.expiresAt
          ? " · até " + new Date(invite.expiresAt).toLocaleDateString("pt-BR")
          : " · sem prazo"}
      </small>
      <div className="prayer-actions">
        <button
          className="btn secondary"
          onClick={async () => {
            const text = link || invite.code;
            try {
              await navigator.clipboard.writeText(text);
              notify(link ? "Link copiado." : "Código copiado.");
            } catch {
              notify("Copie: " + text);
            }
          }}
        >
          <Copy size={15} /> {link ? "Copiar link" : "Copiar código"}
        </button>
        <button
          className="icon-button"
          aria-label={"Desativar convite " + invite.code}
          onClick={onRevoke}
        >
          <Trash2 size={17} />
        </button>
      </div>
    </article>
  );
}
