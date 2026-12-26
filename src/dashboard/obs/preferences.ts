import { isRecord } from "../../shared/index.js";
import { parseAddress } from "./client.js";

const ADDRESS_KEY = "tinsl-obs-address";
const PASSWORDS_KEY = "tinsl-obs-passwords";
const RESUME_KEY = "tinsl-obs-resume";
const TAB_SESSION_KEY = "tinsl-obs-tab-session";
export const DEFAULT_OBS_ADDRESS = "ws://127.0.0.1:4455";

function readItem(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeItem(storage: Storage, key: string, value?: string): void {
  try {
    if (value === undefined) storage.removeItem(key);
    else storage.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy restrictions.
  }
}

export function savedAddress(): string {
  try {
    const address = readItem(localStorage, ADDRESS_KEY);
    return address ? parseAddress(address).href : DEFAULT_OBS_ADDRESS;
  } catch {
    return DEFAULT_OBS_ADDRESS;
  }
}

function passwords(): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(readItem(localStorage, PASSWORDS_KEY) ?? "{}");
    return isRecord(value) ? value : {};
  } catch {
    return {};
  }
}

export function savedPassword(address: string): string | undefined {
  try {
    const value = passwords()[parseAddress(address).href];
    return typeof value === "string" ? value : undefined;
  } catch {
    return undefined;
  }
}

export function savePassword(address: string, password?: string): void {
  const entries = passwords();
  const key = parseAddress(address).href;

  if (password === undefined) delete entries[key];
  else entries[key] = password;

  writeItem(localStorage, PASSWORDS_KEY, JSON.stringify(entries));
}

export function saveAddress(address: string): void {
  writeItem(localStorage, ADDRESS_KEY, address);
}

export function saveConnection(address: string, resume: boolean): void {
  writeItem(localStorage, ADDRESS_KEY, address);
  writeItem(localStorage, RESUME_KEY, resume ? address : "");
}

export function saveTabSession(address: string, password: string): void {
  writeItem(sessionStorage, TAB_SESSION_KEY, JSON.stringify({ address, password }));
}

export function clearTabSession(): void {
  writeItem(sessionStorage, TAB_SESSION_KEY);
}

function tabSession(): { address: string; password: string } | null {
  try {
    const raw = readItem(sessionStorage, TAB_SESSION_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || typeof value.address !== "string" || typeof value.password !== "string")
      return null;

    return { address: parseAddress(value.address).href, password: value.password };
  } catch {
    return null;
  }
}

export function resumeCredentials(): {
  address: string;
  password: string;
  remember: boolean;
} | null {
  const address = readItem(localStorage, RESUME_KEY) || null;
  if (address) {
    const password = savedPassword(address);
    if (password !== undefined) return { address, password, remember: true };
  }

  const active = tabSession();
  return active ? { ...active, remember: false } : null;
}
