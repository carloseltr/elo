import { useEffect, useRef, type ReactNode } from "react";
import { X, BookOpen, RefreshCw, LockKeyhole } from "lucide-react";
import { nativeBuild } from "../shared/platform";
import { useSession } from "../app/SessionProvider";
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <BookOpen size={28} />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}
export function LoadState({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: string;
  retry?: () => void;
}) {
  if (loading)
    return (
      <div className="loading" role="status">
        Preparando seu espaço…
      </div>
    );
  if (error)
    return (
      <div className="error" role="alert">
        <p>{error}</p>
        {retry && (
          <button className="btn secondary" onClick={retry}>
            <RefreshCw size={16} />
            Tentar novamente
          </button>
        )}
      </div>
    );
  return null;
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label="Fechar janela"
        >
          <X size={22} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function MemberGate({ children }: { children: ReactNode }) {
  const { me, can } = useSession();
  if (!me.user)
    return (
      <Empty title="Um espaço só seu">
        <LockKeyhole />
        <br />
        {me.demoMode && !nativeBuild
          ? "Entre por “Perfis de demonstração” para guardar notas, participar de encontros e compartilhar pedidos."
          : "Entre na sua conta para guardar notas, participar de encontros e compartilhar pedidos."}
        <br />
        <button
          className="btn"
          onClick={() => window.dispatchEvent(new Event("elo:open-account"))}
        >
          Entrar
        </button>
      </Empty>
    );
  if (!can())
    return (
      <Empty title="Seu vínculo com esta igreja">
        Solicite seu vínculo em “Minha igreja”. A liderança precisa aprovar sua
        participação.
      </Empty>
    );
  return <>{children}</>;
}
export function PageTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function Tag({
  children,
  tone = "",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={"tag " + tone}>{children}</span>;
}
