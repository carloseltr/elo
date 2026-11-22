import {
  createContext,
  useContext,
  useEffect,
  useRef,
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
  worshipCode: string | null;
  setWorshipCode: (code: string | null) => void;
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
const anonymous: Me = { user: null, memberships: [], demoMode: true };
export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me>(anonymous),
    [churches, setChurches] = useState<Church[]>([]),
    [active, setActive] = useState(
      () => localStorage.getItem("elo-church") || "esperanca",
    ),
    [worshipCode, setWorshipCode] = useState<string | null>(null),
    [busy, setBusy] = useState(true),
    [message, notify] = useState("");
  const epoch = useRef(0);
  const clearIdentity = () => {
    epoch.current++;
    setMe(anonymous);
  };
  const announce = () =>
    localStorage.setItem("elo-session-version", crypto.randomUUID());
  const refresh = async () => {
    const version = epoch.current;
    if (localStorage.getItem("elo-pending-logout")) {
      setMe(anonymous);
      try {
        await api("/session", { method: "DELETE" });
        localStorage.removeItem("elo-pending-logout");
      } catch {
        return;
      }
    }
    const m = await api<Me>("/me");
    if (version === epoch.current) setMe(m);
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
  useEffect(() => {
    const online = () => refresh().catch(() => {});
    const storage = (e: StorageEvent) => {
      if (e.key === "elo-pending-logout" && e.newValue) clearIdentity();
      if (e.key === "elo-session-version") {
        clearIdentity();
        refresh().catch(() => {});
      }
    };
    window.addEventListener("online", online);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("storage", storage);
    };
  }, []);
  const church = churches.find((c) => c.id === active) || fallback,
    membership = me.memberships.find(
      (m) => m.churchId === church.id && m.status === "approved",
    );
  const can = (...roles: Role[]) =>
    !!membership &&
    (roles.length === 0 ||
      membership.roles.includes("admin") ||
      roles.some((r) => membership.roles.includes(r)));
  const login = async (profile: string) => {
    clearIdentity();
    try {
      await send("/demo/sessions", { profile });
      localStorage.removeItem("elo-pending-logout");
      announce();
      await refresh();
      notify("Perfil de demonstração conectado.");
    } catch (e) {
      await refresh().catch(() => {});
      throw e;
    }
  };
  const logout = async () => {
    localStorage.setItem("elo-pending-logout", "1");
    clearIdentity();
    try {
      await api("/session", { method: "DELETE" });
      localStorage.removeItem("elo-pending-logout");
      announce();
      notify("Você saiu. Seus registros pessoais estão protegidos.");
    } catch {
      notify(
        "Você saiu deste aparelho. A sessão será encerrada no servidor quando a conexão voltar.",
      );
    }
  };
  return (
    <Context.Provider
      value={{
        me,
        church,
        churches,
        setChurch: (id) => {
          setActive(id);
          setWorshipCode(null);
          localStorage.setItem("elo-church", id);
        },
        worshipCode,
        setWorshipCode,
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
