import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api, send } from "../shared/api";
import type { Me, Church, Role } from "../shared/contracts";
type Session = {
  me: Me;
  church: Church;
  churches: Church[];
  setChurch: (id: string) => void;
  can: (...roles: Role[]) => boolean;
  login: (profile: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  notify: (message: string) => void;
  busy: boolean;
};
const Context = createContext<Session | null>(null);
const fallback: Church = {
  id: "esperanca",
  name: "Comunidade Esperança",
  city: "São Paulo, SP",
  description: "Um lugar para pertencer. Uma fé para viver.",
  initials: "CE",
};
export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me>({
      user: null,
      memberships: [],
      demoMode: true,
    }),
    [churches, setChurches] = useState<Church[]>([]),
    [active, setActive] = useState(
      () => localStorage.getItem("elo-church") || "esperanca",
    ),
    [busy, setBusy] = useState(true),
    [message, notify] = useState("");
  const refresh = async () => {
    if (localStorage.getItem("elo-pending-logout")) {
      setMe({ user: null, memberships: [], demoMode: true });
      try {
        await api("/session", { method: "DELETE" });
        localStorage.removeItem("elo-pending-logout");
      } catch {
        return;
      }
    }
    const m = await api<Me>("/me");
    setMe(m);
  };
  useEffect(() => {
    Promise.all([refresh(), api<Church[]>("/churches").then(setChurches)])
      .catch((e) => notify(e.message))
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => notify(""), 4500);
    return () => clearTimeout(t);
  }, [message]);
  const church = churches.find((c) => c.id === active) || fallback;
  const membership = me.memberships.find(
    (m) => m.churchId === church.id && m.status === "approved",
  );
  const can = (...roles: Role[]) =>
    !!membership &&
    (roles.length === 0 ||
      membership.roles.includes("admin") ||
      roles.some((r) => membership.roles.includes(r)));
  const login = async (profile: string) => {
    await send("/demo/sessions", { profile });
    localStorage.removeItem("elo-pending-logout");
    await refresh();
    notify("Perfil de demonstração conectado.");
  };
  const logout = async () => {
    localStorage.setItem("elo-pending-logout", "1");
    setMe({ user: null, memberships: [], demoMode: me.demoMode });
    try {
      await api("/session", { method: "DELETE" });
      localStorage.removeItem("elo-pending-logout");
      notify("Você saiu. Seus registros pessoais estão protegidos.");
    } catch {
      notify(
        "Você saiu deste aparelho. A sessão será encerrada no servidor quando a conexão voltar.",
      );
    }
  };
  useEffect(() => {
    const online = () => refresh().catch(() => {});
    const storage = (e: StorageEvent) => {
      if (e.key === "elo-pending-logout" && e.newValue)
        setMe({ user: null, memberships: [], demoMode: true });
    };
    window.addEventListener("online", online);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("storage", storage);
    };
  }, []);
  return (
    <Context.Provider
      value={{
        me,
        church,
        churches,
        setChurch: (id) => {
          setActive(id);
          localStorage.setItem("elo-church", id);
        },
        can,
        login,
        logout,
        refresh,
        notify,
        busy,
      }}
    >
      {children}
      {message && (
        <div className="toast" role="status">
          {message}
          <button aria-label="Fechar mensagem" onClick={() => notify("")}>
            ×
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
export function useSession() {
  const s = useContext(Context);
  if (!s) throw new Error("Sessão indisponível");
  return s;
}
