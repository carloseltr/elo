import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { App } from "@capacitor/app";
import { isNative, linkBase } from "../shared/platform";
import { routeFromUrl } from "../shared/links";
import { RESUME_EVENT } from "../features/worship/useWorshipStream";

/** Integra o app ao sistema: links do culto, botão voltar do Android e retomada. */
export function NativeBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!isNative) return;
    const open = (url?: string) => {
      const route = url ? routeFromUrl(url, linkBase) : null;
      if (route) navigate(route);
    };
    App.getLaunchUrl()
      .then((launch) => open(launch?.url))
      .catch(() => {});
    const handles = [
      App.addListener("appUrlOpen", ({ url }) => open(url)),
      App.addListener("backButton", ({ canGoBack }) => {
        const dialog = document.querySelector("dialog[open]");
        if (dialog) dialog.dispatchEvent(new Event("cancel"));
        else if (canGoBack) window.history.back();
        else App.minimizeApp().catch(() => {});
      }),
      App.addListener("resume", () =>
        window.dispatchEvent(new Event(RESUME_EVENT)),
      ),
    ];
    return () => {
      handles.forEach((h) => h.then((x) => x.remove()).catch(() => {}));
    };
  }, []);
  return null;
}
