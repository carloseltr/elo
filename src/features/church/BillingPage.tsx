import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useSession } from "../../app/SessionProvider";
import { send, useData } from "../../shared/api";
import { nativeBuild } from "../../shared/platform";
import { Empty, LoadState, PageTitle } from "../../components/UI";
import type { ChurchAccount } from "./AccountBanner";

type Plan = {
  id: string;
  name: string;
  priceLabel: string;
  features: string[];
};
type Billing = {
  enabled: boolean;
  account: ChurchAccount;
  subscribed: boolean;
  hasCustomer: boolean;
  plans: Plan[];
};
const statusText: Record<string, string> = {
  trial: "Período de teste",
  active: "Assinatura ativa",
  past_due: "Pagamento pendente",
  suspended: "Suspensa",
  canceled: "Cancelada",
};

/**
 * Assinatura da igreja (somente no painel web; nos apps não há compra).
 * Checkout e portal ficam no Stripe; a situação muda pelos webhooks.
 */
export function BillingPage() {
  const { church, can, notify } = useSession();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState("");
  const allowed = !nativeBuild && can("admin") && !!church.id;
  const billing = useData<Billing | null>(
    allowed ? "/churches/" + church.id + "/billing" : null,
    null,
  );
  if (nativeBuild)
    return (
      <Empty title="Assinatura">
        A assinatura da igreja é administrada pela liderança fora do
        aplicativo.
      </Empty>
    );
  if (!allowed)
    return (
      <Empty title="Área da administração">
        Somente a administração da igreja gerencia a assinatura.
      </Empty>
    );
  const go = async (path: string, body: unknown, key: string) => {
    setBusy(key);
    try {
      const { url } = await send<{ url: string }>(path, body);
      window.location.assign(url);
    } catch (e) {
      notify((e as Error).message);
      setBusy("");
    }
  };
  const b = billing.data;
  const result = params.get("resultado");
  return (
    <>
      <PageTitle
        eyebrow="ASSINATURA"
        title={church.name}
        description="A igreja assina; o app é gratuito para os membros."
      />
      {result === "sucesso" && (
        <p className="channel-bar" role="status">
          Pagamento recebido pelo Stripe. A situação é atualizada em instantes;
          recarregue a página se ainda não mudou.
        </p>
      )}
      {result === "cancelado" && (
        <p className="channel-bar" role="status">
          A contratação foi cancelada antes do pagamento. Nada foi cobrado.
        </p>
      )}
      <LoadState
        loading={billing.loading}
        error={billing.error}
        retry={billing.reload}
      />
      {!billing.loading && (
        b && (
          <>
            <section className="welcome-card">
              <h2>{statusText[b.account.status] ?? b.account.status}</h2>
              {b.account.status === "trial" && b.account.trialEndsAt && (
                <p>
                  {b.account.active ? "Teste até " : "Teste terminou em "}
                  {new Date(b.account.trialEndsAt).toLocaleDateString("pt-BR")}.
                </p>
              )}
              {b.account.plan && <p>Plano: {b.account.plan}</p>}
              {b.hasCustomer && b.enabled && (
                <button
                  className="btn secondary"
                  disabled={!!busy}
                  onClick={() =>
                    go(
                      "/churches/" + church.id + "/billing/portal",
                      {},
                      "portal",
                    )
                  }
                >
                  {busy === "portal"
                    ? "Abrindo…"
                    : "Gerenciar assinatura e pagamentos"}
                </button>
              )}
            </section>
            {!b.enabled ? (
              <p className="muted">
                A contratação on-line ainda não está disponível. Fale com a
                equipe do Elo para assinar.
              </p>
            ) : (
              !b.subscribed && (
                <div className="welcome-grid">
                  {b.plans.map((p) => (
                    <article className="welcome-card" key={p.id}>
                      <h3>{p.name}</h3>
                      <p>
                        <strong>{p.priceLabel}</strong>
                      </p>
                      <ul>
                        {p.features.map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                      <button
                        className="btn"
                        disabled={!!busy}
                        onClick={() =>
                          go(
                            "/churches/" + church.id + "/billing/checkout",
                            { plan: p.id },
                            p.id,
                          )
                        }
                      >
                        {busy === p.id ? "Abrindo…" : "Assinar " + p.name}
                      </button>
                    </article>
                  ))}
                </div>
              )
            )}
          </>
        )
      )}
    </>
  );
}
