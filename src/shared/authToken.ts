import {
  SecureStorage,
  KeychainAccess,
} from "@aparajita/capacitor-secure-storage";
import { nativeBuild } from "./platform";

// No app, a sessão é um token no Keychain (iOS) / Keystore (Android).
// Na versão web local, a sessão é um cookie httpOnly e nada fica aqui.
const ACTIVE = "elo.session";
const REVOKE = "elo.session.revoke";
let token: string | null = null;

const read = async (key: string) => {
  const value = await SecureStorage.get(key).catch(() => null);
  return typeof value === "string" ? value : null;
};

export async function loadToken() {
  if (nativeBuild) token = await read(ACTIVE);
}
export const authHeader = (): Record<string, string> =>
  token ? { Authorization: "Bearer " + token } : {};

export async function saveToken(value: string) {
  token = value;
  await SecureStorage.set(
    ACTIVE,
    value,
    false,
    false,
    KeychainAccess.whenUnlockedThisDeviceOnly,
  );
}

/** Para de usar o token imediatamente; guarda-o apenas para revogar no servidor. */
export async function retireToken() {
  const current = token;
  token = null;
  if (!nativeBuild || !current) return;
  await SecureStorage.set(
    REVOKE,
    current,
    false,
    false,
    KeychainAccess.whenUnlockedThisDeviceOnly,
  ).catch(() => {});
  await SecureStorage.remove(ACTIVE).catch(() => {});
}
export async function pendingRevocation() {
  return nativeBuild ? read(REVOKE) : null;
}
export async function clearRevocation() {
  if (nativeBuild) await SecureStorage.remove(REVOKE).catch(() => {});
}
/** Exclusão de conta: nada de sessão permanece no aparelho. */
export async function forgetAll() {
  token = null;
  if (!nativeBuild) return;
  await SecureStorage.remove(ACTIVE).catch(() => {});
  await SecureStorage.remove(REVOKE).catch(() => {});
}
