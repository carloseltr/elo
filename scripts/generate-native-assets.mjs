// Gera ícones e telas de abertura dos apps a partir da marca (vetor + fonte Lora local).
// PROVISÓRIO: substituir pela arte definitiva antes do envio às lojas.
// Uso: node scripts/generate-native-assets.mjs
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const BG = "#183d4d",
  INK = "#f6f1e7",
  DOT = "#d9bd84";
const font = readFileSync(
  "node_modules/@fontsource/lora/files/lora-latin-400-normal.woff2",
).toString("base64");

// mark: tamanho do logotipo em relação ao menor lado; round: máscara circular; transparent: só o desenho.
const html = ({ w, h, mark, round = false, transparent = false }) => {
  const size = Math.min(w, h) * mark;
  return `<!doctype html><html><head><style>
@font-face{font-family:Lora;src:url(data:font/woff2;base64,${font}) format("woff2")}
html,body{margin:0;width:${w}px;height:${h}px;background:transparent;overflow:hidden}
.c{width:100%;height:100%;display:flex;align-items:center;justify-content:center;
background:${transparent ? "transparent" : BG};${round ? "border-radius:50%;" : ""}}
.t{font-family:Lora;color:${INK};font-size:${size * 0.42}px;line-height:1;position:relative;letter-spacing:-0.01em;transform:translateY(-4%)}
.d{position:absolute;width:${size * 0.06}px;height:${size * 0.06}px;border-radius:50%;background:${DOT};right:${-size * 0.105}px;bottom:${size * 0.01}px}
</style></head><body><div class="c"><span class="t">elo<span class="d"></span></span></div></body></html>`;
};

const browser = await chromium.launch({ channel: "chrome" });
const render = async (file, opts) => {
  const page = await browser.newPage({
    viewport: { width: opts.w, height: opts.h },
  });
  await page.setContent(html(opts));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: file,
    omitBackground: !!(opts.round || opts.transparent),
  });
  await page.close();
};
const dims = (file) => {
  const out = execFileSync("sips", [
    "-g",
    "pixelWidth",
    "-g",
    "pixelHeight",
    file,
  ]).toString();
  return {
    w: +/pixelWidth: (\d+)/.exec(out)[1],
    h: +/pixelHeight: (\d+)/.exec(out)[1],
  };
};

// iOS: ícone único 1024 px, sem transparência.
await render(
  "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png",
  { w: 1024, h: 1024, mark: 1 },
);
// Ícone mestre para as lojas (Google Play pede 512 px).
await render("public/icons/icon-1024.png", { w: 1024, h: 1024, mark: 1 });
await render("public/icons/icon-512.png", { w: 512, h: 512, mark: 1 });
await render("public/icons/icon-192.png", { w: 192, h: 192, mark: 1 });

// Android: ícone tradicional, redondo e camada frontal do ícone adaptativo (zona segura ~61%).
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(densities)) {
  const dir = `android/app/src/main/res/mipmap-${d}`;
  await render(`${dir}/ic_launcher.png`, { w: 48 * k, h: 48 * k, mark: 1 });
  await render(`${dir}/ic_launcher_round.png`, {
    w: 48 * k,
    h: 48 * k,
    mark: 1,
    round: true,
  });
  await render(`${dir}/ic_launcher_foreground.png`, {
    w: 108 * k,
    h: 108 * k,
    mark: 0.61,
    transparent: true,
  });
}
writeFileSync(
  "android/app/src/main/res/values/ic_launcher_background.xml",
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG.toUpperCase()}</color>\n</resources>\n`,
);

// Telas de abertura: mesmas dimensões dos arquivos existentes.
const splashes = execFileSync("sh", [
  "-c",
  "ls android/app/src/main/res/drawable*/splash.png ios/App/App/Assets.xcassets/Splash.imageset/*.png",
])
  .toString()
  .trim()
  .split("\n");
for (const file of splashes) await render(file, { ...dims(file), mark: 0.45 });
await browser.close();
console.log(
  `Ícones e ${splashes.length} telas de abertura gerados (provisórios).`,
);
