import { fromBase64, fromBase64Url, toBase64, toBase64Url } from "../shared/base64url.js";
import {
  isLiveWidgetSnapshot,
  type LiveWidgetEnvelope,
  type LiveWidgetSnapshot,
} from "../shared/index.js";

export async function createLiveWidgetKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

export async function exportLiveWidgetKey(key: CryptoKey): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.exportKey("raw", key));
  return toBase64Url(bytes);
}

export async function importLiveWidgetKey(encoded: string): Promise<CryptoKey> {
  const bytes = fromBase64Url(encoded);
  if (!bytes) throw new Error("Invalid live widget key");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptLiveWidget(
  key: CryptoKey,
  snapshot: LiveWidgetSnapshot,
): Promise<LiveWidgetEnvelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(snapshot));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  return {
    id: snapshot.id,
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptLiveWidget(
  key: CryptoKey,
  envelope: LiveWidgetEnvelope,
): Promise<LiveWidgetSnapshot | null> {
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(envelope.iv) },
      key,
      fromBase64(envelope.ciphertext),
    );
    const value: unknown = JSON.parse(new TextDecoder().decode(plaintext));
    return isLiveWidgetSnapshot(value) && value.id === envelope.id ? value : null;
  } catch {
    return null;
  }
}
