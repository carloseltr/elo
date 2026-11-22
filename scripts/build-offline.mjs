import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const files = (await readdir("dist/assets"))
  .filter((f) => /\.(js|css|woff2)$/.test(f))
  .map((f) => "/assets/" + f);
const version = createHash("sha256")
  .update(files.join("|"))
  .digest("hex")
  .slice(0, 12);
let sw = await readFile("public/sw.js", "utf8");
sw = sw
  .replace(/"elo-public-v1"|'elo-public-v1'/, `'elo-public-${version}'`)
  .replace(
    /const PRECACHE\s*=\s*\[[\s\S]*?\];/,
    `const PRECACHE=${JSON.stringify(["/", "/manifest.webmanifest", "/community.jpg", "/icons/icon-192.png", "/icons/icon-512.png", ...files])};`,
  );
await writeFile("dist/sw.js", sw);
console.log("Cache público offline preparado; APIs privadas excluídas.");
