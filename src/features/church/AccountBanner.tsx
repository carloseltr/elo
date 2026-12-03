import { useSession } from "../../app/SessionProvider";
import { Link } from "react-router-dom";
import { useData } from "../../shared/api";
import { nativeBuild } from "../../shared/platform";

export type ChurchAccount = {
  churchId: string;
  status: "trial" | "active" | "past_due" | "suspended" | "canceled";
  trialEndsAt: string | null;
  plan: string | null;
  active: boolean;
};

/** Situação da conta da igreja para a administração. */
export function AccountBanner() {
  const { church, can, me } = useSession();
  const account = useData<ChurchAccount | null>(
    can("admin") && church.id ? "/churches/" + church.id + "/account" : null,
    null,
  );
  const a = account.data;
  if (!a || me.demoMode) return null;
  const date = a.trialEndsAt
    ? new Date(a.trialEndsAt).toLocaleDateString("pt-BR")
    : "";
  if (a.active && a.status === "active") return null;
  return (
    <p
      className={"channel-bar " + (a.active ? "" : "danger-zone")}
      role="status"
    >
      {a.status === "trial" && a.active
        ? `Período de teste até ${date}.`
        : a.status === "trial"
          ? `O período de teste terminou em ${date}. A condução do culto e as publicações estão pausadas até a assinatura.`
          : a.status === "past_due"
            ? "Há um pagamento pendente. Regularize para evitar a suspensão."
            : "A assinatura desta igreja está inativa. A condução do culto e as publicações estão pausadas."}
      {/* Nos apps não há compra nem link para pagamento externo. */}
      {!nativeBuild && (
        <>
          {" "}
          <Link to="/assinatura">Ver assinatura</Link>
        </>
      )}
    </p>
  );
}
