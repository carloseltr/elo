import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
describe("service worker privacy boundary", () => {
  async function dispatch(path: string) {
    const handlers: Record<string, (event: unknown) => void> = {};
    let intercepted = false;
    let stored = false;
    const response = {
      ok: true,
      clone() {
        return this;
      },
    };
    const self = {
      location: { origin: "http://elo.local" },
      addEventListener: (name: string, handler: (event: unknown) => void) => {
        handlers[name] = handler;
      },
      skipWaiting() {},
      clients: { claim() {} },
    };
    runInNewContext(
      readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"),
      {
        self,
        URL,
        fetch: async () => response,
        caches: {
          open: async () => ({
            put() {
              stored = true;
            },
            match: async () => null,
          }),
          match: async () => null,
          keys: async () => [],
        },
        console,
      },
    );
    let result: Promise<unknown> | null = null;
    handlers.fetch({
      request: { url: "http://elo.local" + path, method: "GET", mode: "cors" },
      respondWith(p: Promise<unknown>) {
        intercepted = true;
        result = p;
      },
      waitUntil() {},
    });
    if (result) await result;
    return { intercepted, stored };
  }
  it("never intercepts private API requests for offline caching", async () => {
    expect((await dispatch("/api/me/notes")).intercepted).toBe(false);
    expect(
      (await dispatch("/api/churches/esperanca/prayers")).intercepted,
    ).toBe(false);
  });
  it("stores only public catalog data for offline reading", async () => {
    const result = await dispatch("/api/library/items/joao-15-5");
    expect(result.intercepted).toBe(true);
    expect(result.stored).toBe(true);
  });
});
