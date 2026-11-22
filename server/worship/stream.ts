import type { Response } from "express";
import type { WorshipState } from "../../src/shared/contracts";
export function createStreams() {
  const listeners = new Map<string, Set<Response>>();
  return {
    subscribe(id: string, res: Response, state: WorshipState) {
      res.set({
        "Content-Type": "text/event-stream",
        Connection: "keep-alive",
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
      });
      res.flushHeaders();
      res.write(`event: state\ndata: ${JSON.stringify(state)}\n\n`);
      const set = listeners.get(id) || new Set<Response>();
      set.add(res);
      listeners.set(id, set);
      const timer = setInterval(() => res.write(": heartbeat\n\n"), 15000);
      res.on("close", () => {
        clearInterval(timer);
        set.delete(res);
        if (!set.size) listeners.delete(id);
      });
    },
    publish(state: WorshipState) {
      for (const res of listeners.get(state.id) || [])
        res.write(`event: state\ndata: ${JSON.stringify(state)}\n\n`);
    },
  };
}
