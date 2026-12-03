import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/lora/400.css";
import "@fontsource/lora/500.css";
import { SessionProvider } from "./app/SessionProvider";
import { NativeBridge } from "./app/NativeBridge";
import { App } from "./App";
import { PANEL_BASE, nativeBuild, panelMode } from "./shared/platform";
import "./app/styles.css";
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter basename={panelMode ? PANEL_BASE : undefined}>
      <NativeBridge />
      <SessionProvider>
        <App />
      </SessionProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

// Service worker apenas na versão web local; o app leva os arquivos no pacote.
if (import.meta.env.PROD && !nativeBuild && !panelMode && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .catch(() => console.info("Modo offline indisponível neste navegador."));
  });
}
