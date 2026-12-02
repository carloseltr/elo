// Transformações puras dos projetos nativos (testadas em tests/mobile.test.ts).
const HOST =
  /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const APP_ID = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/;
export const validHost = (h) => HOST.test(h);
export const validAppId = (id) => APP_ID.test(id);

const START = "<!-- elo-app-links:start -->";
const END = "<!-- elo-app-links:end -->";
/** Android App Links para https://host/culto (verificação automática). */
export function androidWithAppLinks(manifest, host) {
  const block = `${START}
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="${host}" android:pathPrefix="/culto" />
                <data android:scheme="https" android:host="${host}" android:pathPrefix="/convite" />
            </intent-filter>
            ${END}`;
  const cleaned = manifest.replace(
    new RegExp(`\\s*${START}[\\s\\S]*?${END}`),
    "",
  );
  const i = cleaned.indexOf("        </activity>");
  if (i < 0)
    throw new Error("Atividade principal não encontrada no AndroidManifest.");
  return (
    cleaned.slice(0, i) + "            " + block + "\n\n" + cleaned.slice(i)
  );
}

export function iosEntitlements(host) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>com.apple.developer.associated-domains</key>
	<array>
		<string>applinks:${host}</string>
	</array>
</dict>
</plist>
`;
}

/** Aponta o alvo App para o arquivo de entitlements (Debug e Release). */
export function pbxprojWithEntitlements(pbx) {
  return pbx.replace(
    /(\n(\t+))(PRODUCT_BUNDLE_IDENTIFIER = [^;]+;)/g,
    (match, nl, indent, setting, offset) => {
      const before = pbx.slice(Math.max(0, offset - 600), offset);
      return before.includes("CODE_SIGN_ENTITLEMENTS")
        ? match
        : `${nl}CODE_SIGN_ENTITLEMENTS = App/App.entitlements;${nl}${setting}`;
    },
  );
}

/** Troca o identificador publicado (iOS bundle id / Android applicationId). */
export function withAppId({ pbx, gradle }, appId) {
  return {
    pbx: pbx.replace(
      /PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g,
      `PRODUCT_BUNDLE_IDENTIFIER = ${appId};`,
    ),
    // O namespace Java permanece; apenas o identificador publicado muda.
    gradle: gradle.replace(/applicationId "[^"]+"/, `applicationId "${appId}"`),
  };
}
