// Uso:
//   node scripts/configure-native.mjs --links api.seudominio.com   (Universal Links / App Links)
//   node scripts/configure-native.mjs --app-id br.com.suaigreja.elo (identificador definitivo)
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  androidWithAppLinks,
  iosEntitlements,
  pbxprojWithEntitlements,
  validAppId,
  validHost,
  withAppId,
} from "./native-identity.mjs";

const { values } = parseArgs({
  options: { links: { type: "string" }, "app-id": { type: "string" } },
});
const PBX = "ios/App/App.xcodeproj/project.pbxproj";
const GRADLE = "android/app/build.gradle";
const MANIFEST = "android/app/src/main/AndroidManifest.xml";
if (!values.links && !values["app-id"]) {
  console.error("Informe --links <domínio> e/ou --app-id <identificador>.");
  process.exit(1);
}
if (values.links) {
  const host = values.links.toLowerCase();
  if (!validHost(host)) {
    console.error("Domínio inválido: " + host);
    process.exit(1);
  }
  writeFileSync(
    MANIFEST,
    androidWithAppLinks(readFileSync(MANIFEST, "utf8"), host),
  );
  writeFileSync("ios/App/App/App.entitlements", iosEntitlements(host));
  writeFileSync(PBX, pbxprojWithEntitlements(readFileSync(PBX, "utf8")));
  console.log(
    `Links configurados para https://${host}/culto. Na API, defina APPLE_APP_IDS e ANDROID_* e confirme a capacidade Associated Domains no Apple Developer.`,
  );
}
if (values["app-id"]) {
  const appId = values["app-id"];
  if (!validAppId(appId)) {
    console.error("Identificador inválido (ex.: br.com.igreja.elo): " + appId);
    process.exit(1);
  }
  const next = withAppId(
    { pbx: readFileSync(PBX, "utf8"), gradle: readFileSync(GRADLE, "utf8") },
    appId,
  );
  writeFileSync(PBX, next.pbx);
  writeFileSync(GRADLE, next.gradle);
  console.log(
    `Identificador ${appId} aplicado. Use ELO_APP_ID=${appId} nos próximos builds (capacitor.config.ts).`,
  );
}
