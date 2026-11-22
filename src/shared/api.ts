import { useEffect, useState, useCallback } from "react";
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (options.method && options.method !== "GET" && !navigator.onLine)
    throw new Error(
      "Sem conexão. Seu texto continua nesta tela; conecte-se para salvar.",
    );
  const response = await fetch("/api" + path, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
    cache: "no-store",
  });
  const body = await response.json();
  if (!response.ok)
    throw new Error(
      body.error?.message || "Não foi possível concluir esta ação.",
    );
  return body as T;
}
export const send = <T>(path: string, body: unknown = {}, method = "POST") =>
  api<T>(path, { method, body: JSON.stringify(body) });
export function useData<T>(path: string | null, initial: T) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    path: string | null;
    revision: number;
    data: T;
    loading: boolean;
    error: string;
  }>({ path: null, revision: -1, data: initial, loading: !!path, error: "" });
  useEffect(() => {
    let active = true;
    setResult({ path, revision, data: initial, loading: !!path, error: "" });
    if (!path) return;
    api<T>(path)
      .then((data) => {
        if (active)
          setResult({ path, revision, data, loading: false, error: "" });
      })
      .catch((error) => {
        if (active)
          setResult({
            path,
            revision,
            data: initial,
            loading: false,
            error: error.message,
          });
      });
    return () => {
      active = false;
    };
  }, [path, revision]);
  const reload = useCallback(() => setRevision((v) => v + 1), []);
  const current =
    result.path === path && result.revision === revision
      ? result
      : { data: initial, loading: !!path, error: "" };
  return {
    data: current.data,
    loading: current.loading,
    error: current.error,
    reload,
  };
}
export function dateLabel(value?: string) {
  if (!value) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value + "T12:00:00-03:00"));
}
