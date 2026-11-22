import { useEffect, useState } from "react";
import type { WorshipState } from "../../shared/contracts";
export function useWorshipStream(id: string | undefined) {
  const [state, setState] = useState<WorshipState | null>(null),
    [connection, setConnection] = useState<
      "connecting" | "connected" | "offline"
    >("connecting");
  useEffect(() => {
    setState(null);
    if (!id) return;
    setConnection("connecting");
    const source = new EventSource("/api/worship/" + id + "/events");
    source.addEventListener("state", (e) => {
      setState(JSON.parse((e as MessageEvent).data));
      setConnection("connected");
    });
    source.onopen = () => setConnection("connected");
    source.onerror = () => setConnection("offline");
    return () => source.close();
  }, [id]);
  return { state, connection };
}
