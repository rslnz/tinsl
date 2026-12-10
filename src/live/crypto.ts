import {
  isLiveWidgetSnapshot,
  type LiveWidgetEnvelope,
  type LiveWidgetSnapshot,
} from "../shared/index.js";

function encodeBytes(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }

  return btoa(binary);
}

function decodeBytes(encoded: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
}

export async function createLiveWidgetKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

export async function exportLiveWidgetKey(key: CryptoKey): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.exportKey("raw", key));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function importLiveWidgetKey(encoded: string): Promise<CryptoKey> {
  const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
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
    iv: encodeBytes(iv),
    ciphertext: encodeBytes(new Uint8Array(ciphertext)),
  };
}

export async function decryptLiveWidget(
  key: CryptoKey,
  envelope: LiveWidgetEnvelope,
): Promise<LiveWidgetSnapshot | null> {
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: decodeBytes(envelope.iv) },
      key,
      decodeBytes(envelope.ciphertext),
    );
    const value: unknown = JSON.parse(new TextDecoder().decode(plaintext));
    return isLiveWidgetSnapshot(value) && value.id === envelope.id ? value : null;
  } catch {
    return null;
  }
}
