import { useEffect, useState } from "react";
import type { WorshipState } from "../../shared/contracts";
import { apiUrl } from "../../shared/platform";

/** Evento disparado quando o app volta ao primeiro plano (ver NativeBridge). */
export const RESUME_EVENT = "elo:resume";

export function useWorshipStream(id: string | undefined) {
  const [state, setState] = useState<WorshipState | null>(null),
    [connection, setConnection] = useState<
      "connecting" | "connected" | "offline"
    >("connecting"),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const reconnect = () => setAttempt((v) => v + 1);
    window.addEventListener(RESUME_EVENT, reconnect);
    window.addEventListener("online", reconnect);
    return () => {
      window.removeEventListener(RESUME_EVENT, reconnect);
      window.removeEventListener("online", reconnect);
    };
  }, []);
  useEffect(() => {
    setState(null);
  }, [id]);
  useEffect(() => {
    if (!id) return;
    setConnection("connecting");
    // Um novo EventSource recebe primeiro o estado atual (snapshot), sem repetir comandos antigos.
    const source = new EventSource(apiUrl("/worship/" + id + "/events"));
    source.addEventListener("state", (e) => {
      setState(JSON.parse((e as MessageEvent).data));
      setConnection("connected");
    });
    source.onopen = () => setConnection("connected");
    source.onerror = () => setConnection("offline");
    return () => source.close();
  }, [id, attempt]);
  return { state, connection };
}
