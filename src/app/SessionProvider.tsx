import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, send } from "../shared/api";
import { nativeBuild } from "../shared/platform";
import {
  clearRevocation,
  forgetAll,
  loadToken,
  pendingRevocation,
  retireToken,
  saveToken,
} from "../shared/authToken";
import type { Me, Church, Role } from "../shared/contracts";
type Session = {
  me: Me;
  church: Church;
  churches: Church[];
  setChurch: (id: string) => void;
  worshipCode: string | null;
  setWorshipCode: (code: string | null, churchId?: string) => void;
  can: (...roles: Role[]) => boolean;
  login: (profile: string) => Promise<void>;
  startEmail: (email: string) => Promise<void>;
  /** Retorna true quando a conta ainda precisa de um nome de exibição. */
  verifyEmail: (email: string, code: string) => Promise<boolean>;
  updateName: (displayName: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Recarrega o diretório (após criar a igreja ou aceitar um convite). */
  reloadChurches: () => Promise<Church[]>;
  notify: (message: string) => void;
  busy: boolean;
};
const Context = createContext<Session | null>(null);
// Exibido apenas antes de conhecer as igrejas (primeiro acesso sem rede).
const fallback: Church = {
  id: "",
  name: "Elo",
  city: "",
  description: "Sua igreja, a Palavra e a vida em comunidade.",
  initials: "E",
};
function readCachedChurches(): Church[] {
  try {
    const list = JSON.parse(localStorage.getItem("elo-churches") || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
function readLastWorship(churchId: string): string | null {
  try {
    const saved = JSON.parse(
      localStorage.getItem("elo-last-worship") || "null",
    );
    return saved?.churchId === churchId && typeof saved.code === "string"
      ? saved.code
      : null;
  } catch {
    return null;
  }
}
const anonymous: Me = { user: null, memberships: [], demoMode: true };
export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me>(anonymous),
    [churches, setChurches] = useState<Church[]>(readCachedChurches),
    [active, setActive] = useState(
      () => localStorage.getItem("elo-church") || "",
    ),
    [worshipCode, setWorshipCodeState] = useState<string | null>(() =>
      readLastWorship(localStorage.getItem("elo-church") || ""),
    ),
    [busy, setBusy] = useState(true),
    [message, notify] = useState("");
  const epoch = useRef(0);
  const clearIdentity = () => {
    epoch.current++;
    setMe(anonymous);
  };
  const announce = () =>
    localStorage.setItem("elo-session-version", crypto.randomUUID());
  // Revoga no servidor sessões encerradas sem rede (cookie no web, token retirado no app).
  const revokePending = async () => {
    if (localStorage.getItem("elo-pending-logout")) {
      await api("/session", { method: "DELETE" });
      localStorage.removeItem("elo-pending-logout");
    }
    const retired = await pendingRevocation();
    if (retired) {
      await api("/session", {
        method: "DELETE",
        headers: { Authorization: "Bearer " + retired },
      });
      await clearRevocation();
    }
  };
  const refresh = async () => {
    const version = epoch.current;
    // No web o cookie continua válido até a revogação: não consultar /me antes dela.
    const webPending = !!localStorage.getItem("elo-pending-logout");
    if (webPending) setMe(anonymous);
    try {
      await revokePending();
    } catch {
      if (webPending) return;
    }
    const m = await api<Me>("/me");
    if (version === epoch.current) setMe(m);
  };
  useEffect(() => {
    // O diretório depende da conta (igrejas da pessoa): carregar após o token.
    loadToken()
      .then(() => Promise.all([refresh(), reloadChurches()]))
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
  // O código do culto é público; lembrá-lo permite voltar ao culto ao reabrir o app.
  const setWorshipCode = (code: string | null, churchId = active) => {
    setWorshipCodeState(code);
    try {
      if (code)
        localStorage.setItem(
          "elo-last-worship",
          JSON.stringify({ churchId, code }),
        );
    } catch {}
  };
  const church =
      churches.find((c) => c.id === active) || churches[0] || fallback,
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
      await reloadChurches().catch(() => {});
      notify("Perfil de demonstração conectado.");
    } catch (e) {
      await refresh().catch(() => {});
      throw e;
    }
  };
  async function reloadChurches() {
    const list = await api<Church[]>("/churches");
    setChurches(list);
    // Igrejas da pessoa e diretório público: guardados para abrir o app sem rede.
    localStorage.setItem("elo-churches", JSON.stringify(list));
    return list;
  }
  const startEmail = async (email: string) => {
    await send("/auth/email/start", { email });
  };
  const verifyEmail = async (email: string, code: string) => {
    clearIdentity();
    try {
      const result = await send<{ token?: string; needsProfile: boolean }>(
        "/auth/email/verify",
        { email, code, client: nativeBuild ? "native" : "web" },
      );
      if (result.token) await saveToken(result.token);
      localStorage.removeItem("elo-pending-logout");
      announce();
      await refresh();
      await reloadChurches().catch(() => {});
      return result.needsProfile;
    } catch (e) {
      await refresh().catch(() => {});
      throw e;
    }
  };
  const updateName = async (displayName: string) => {
    await send("/me", { displayName }, "PATCH");
    await refresh();
  };
  // Ao sair, igrejas privadas da pessoa não podem continuar visíveis no aparelho.
  const forgetPrivateChurches = () =>
    reloadChurches().catch(() => {
      setChurches([]);
      localStorage.removeItem("elo-churches");
    });
  const deleteAccount = async () => {
    await send("/me", { confirm: true }, "DELETE");
    await forgetAll();
    localStorage.removeItem("elo-pending-logout");
    clearIdentity();
    announce();
    await forgetPrivateChurches();
    notify("Sua conta e seus registros pessoais foram excluídos.");
  };
  const logout = async () => {
    if (nativeBuild) await retireToken();
    else localStorage.setItem("elo-pending-logout", "1");
    clearIdentity();
    try {
      await revokePending();
      await forgetPrivateChurches();
      announce();
      notify("Você saiu. Seus registros pessoais estão protegidos.");
    } catch {
      setChurches([]);
      localStorage.removeItem("elo-churches");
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
          setWorshipCodeState(readLastWorship(id));
          localStorage.setItem("elo-church", id);
        },
        worshipCode,
        setWorshipCode,
        can,
        login,
        startEmail,
        verifyEmail,
        updateName,
        deleteAccount,
        logout,
        refresh,
        reloadChurches,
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
