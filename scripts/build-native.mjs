// Compila a interface para os apps das lojas e sincroniza os projetos nativos.
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { nativeBuildEnv } from "./native-env.mjs";

const { problems, vite } = nativeBuildEnv(process.env);
if (problems.length) {
  console.error("Build nativo recusado:\n- " + problems.join("\n- "));
  process.exit(1);
}
const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run("npx", ["tsc", "--noEmit"]);
run("npx", ["vite", "build", "--outDir", "dist-native", "--emptyOutDir"], vite);
// O app não usa service worker nem manifesto PWA.
for (const f of ["sw.js", "manifest.webmanifest"])
  rmSync(`dist-native/${f}`, { force: true });
const platforms = ["ios", "android"].filter((p) => existsSync(p));
if (platforms.length && process.argv.includes("--sync"))
  run("npx", ["cap", "sync"]);
console.log(
  `Interface do app compilada em dist-native (canal ${vite.VITE_ELO_CHANNEL}, API ${vite.VITE_API_BASE_URL}).`,
);
