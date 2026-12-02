import { describe, it, expect } from "vitest";
import { routeFromUrl, worshipLink } from "../src/shared/links";
import { localLibrary } from "../src/shared/api";
// @ts-expect-error módulo JavaScript do build, sem tipos
import { nativeBuildEnv } from "../scripts/native-env.mjs";

const base = "https://elo.example";
describe("worship links", () => {
  it("builds public links only with a configured domain", () => {
    expect(worshipLink(base, "elo123")).toBe(
      "https://elo.example/culto/ELO123",
    );
    expect(worshipLink("", "ELO123")).toBeNull();
    expect(worshipLink(base, "../x")).toBeNull();
  });
  it("opens only known routes from the configured https domain", () => {
    expect(routeFromUrl("https://elo.example/culto/abc123", base)).toBe(
      "/culto/ABC123",
    );
    expect(routeFromUrl("https://elo.example/culto/", base)).toBe("/culto");
    expect(routeFromUrl("https://elo.example/", base)).toBe("/");
    expect(routeFromUrl("https://evil.example/culto/ABC123", base)).toBeNull();
    expect(routeFromUrl("http://elo.example/culto/ABC123", base)).toBeNull();
    expect(routeFromUrl("https://elo.example/painel", base)).toBeNull();
    expect(
      routeFromUrl("https://elo.example/culto/ABC%2F..%2Fpainel", base),
    ).toBeNull();
    expect(routeFromUrl("elo://culto/ABC123", base)).toBeNull();
    expect(routeFromUrl("https://elo.example/culto/ABC123", "")).toBeNull();
  });
});
describe("bundled public catalog", () => {
  it("answers library reads without network", () => {
    expect(
      (localLibrary("/library/items/joao-15-5") as { reference: string })
        .reference,
    ).toMatch(/João 15/);
    expect(
      (localLibrary("/library/search?q=salmos%2023") as unknown[]).length,
    ).toBeGreaterThan(0);
    expect(localLibrary("/library/licenses")).toBeTruthy();
    expect(() => localLibrary("/library/items/inexistente")).toThrow();
    expect(localLibrary("/me/notes")).toBeUndefined();
  });
});
describe("native build configuration", () => {
  it("requires an https API and never targets localhost silently", () => {
    expect(nativeBuildEnv({}).problems).toHaveLength(1);
    expect(
      nativeBuildEnv({ VITE_API_BASE_URL: "http://127.0.0.1:4173" }).problems,
    ).toHaveLength(1);
    const approved = JSON.stringify({ approved: true, values: { A: "x" } });
    const production = {
      VITE_API_BASE_URL: "https://api.elo.example/",
      ELO_CHANNEL: "production",
      VITE_SUPPORT_EMAIL: "suporte@elo.example",
    };
    // A política versionada ainda é rascunho: o build de produção é recusado.
    expect(nativeBuildEnv(production).problems.join(" ")).toMatch(/rascunho/);
    expect(
      nativeBuildEnv({
        ...production,
        VITE_SUPPORT_EMAIL: "",
        ELO_POLICY_OVERRIDE: approved,
      }).problems.join(" "),
    ).toMatch(/VITE_SUPPORT_EMAIL/);
    const ok = nativeBuildEnv({ ...production, ELO_POLICY_OVERRIDE: approved });
    expect(ok.problems).toEqual([]);
    expect(ok.vite.VITE_API_BASE_URL).toBe("https://api.elo.example");
    expect(ok.vite.VITE_ELO_TARGET).toBe("native");
  });
  it("allows insecure local API only for development builds", () => {
    const dev = nativeBuildEnv({
      VITE_API_BASE_URL: "http://10.0.2.2:4173",
      ELO_ALLOW_INSECURE_API: "1",
    });
    expect(dev.problems).toEqual([]);
    expect(dev.vite.VITE_ELO_CHANNEL).toBe("development");
    expect(
      nativeBuildEnv({
        VITE_API_BASE_URL: "http://10.0.2.2:4173",
        ELO_ALLOW_INSECURE_API: "1",
        ELO_CHANNEL: "production",
      }).problems.length,
    ).toBeGreaterThan(0);
    expect(
      nativeBuildEnv({
        VITE_API_BASE_URL: "https://api.elo.example",
        VITE_PUBLIC_LINK_BASE: "http://elo.example",
      }).problems,
    ).toHaveLength(1);
  });
});

describe("native project identity", async () => {
  // @ts-expect-error módulo JavaScript do build, sem tipos
  const m = await import("../scripts/native-identity.mjs");
  const { readFileSync } = await import("node:fs");
  const manifest = readFileSync(
    "android/app/src/main/AndroidManifest.xml",
    "utf8",
  );
  const pbx = readFileSync("ios/App/App.xcodeproj/project.pbxproj", "utf8");
  const gradle = readFileSync("android/app/build.gradle", "utf8");
  it("adds verified Android app links once, replacing previous hosts", () => {
    const once = m.androidWithAppLinks(manifest, "a.example.org");
    const twice = m.androidWithAppLinks(once, "b.example.org");
    expect(twice).toContain('android:host="b.example.org"');
    expect(twice).not.toContain("a.example.org");
    expect(twice.match(/autoVerify/g)).toHaveLength(1);
    expect(twice).toContain("android.intent.category.LAUNCHER");
  });
  it("links the iOS target to associated domains entitlements idempotently", () => {
    const once = m.pbxprojWithEntitlements(pbx);
    expect(once.match(/CODE_SIGN_ENTITLEMENTS/g)).toHaveLength(2);
    expect(m.pbxprojWithEntitlements(once)).toBe(once);
    expect(m.iosEntitlements("a.example.org")).toContain(
      "<string>applinks:a.example.org</string>",
    );
  });
  it("changes the published identifiers and validates inputs", () => {
    const next = m.withAppId({ pbx, gradle }, "br.com.igreja.elo");
    expect(next.pbx).not.toContain("app.elo.igreja;");
    expect(next.gradle).toContain('applicationId "br.com.igreja.elo"');
    expect(next.gradle).toContain('namespace = "app.elo.igreja"');
    expect(m.validAppId("Elo")).toBe(false);
    expect(m.validHost("localhost")).toBe(false);
    expect(m.validHost("api.elo.example")).toBe(true);
  });
});

describe("privacy policy", async () => {
  const { renderPolicy, policyProblems } = await import("../src/shared/legal");
  it("fills the contact and marks missing owner decisions", () => {
    const policy = renderPolicy("suporte@elo.example");
    const text = JSON.stringify(policy);
    expect(text).toContain("suporte@elo.example");
    expect(text).not.toMatch(/\{\{/);
    expect(policy.draft).toBe(true);
    expect(policyProblems(null).join(" ")).toMatch(/e-mail de suporte/);
  });
});

describe("invite links", async () => {
  const { inviteLink } = await import("../src/shared/links");
  it("opens invites only for valid codes on the configured domain", () => {
    expect(routeFromUrl("https://elo.example/convite/abcd2345", base)).toBe(
      "/convite/ABCD2345",
    );
    expect(routeFromUrl("https://elo.example/convite/ABC", base)).toBeNull();
    expect(
      routeFromUrl("https://elo.example/convite/ABCD0101", base),
    ).toBeNull();
    expect(inviteLink(base, "abcd2345")).toBe(
      "https://elo.example/convite/ABCD2345",
    );
    expect(inviteLink("", "ABCD2345")).toBeNull();
  });
});
