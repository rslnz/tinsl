import { isRecord } from "../../shared/index.js";
import { parseAddress } from "./obs-client.js";

const ADDRESS_KEY = "tinsl-obs-address";
const PASSWORDS_KEY = "tinsl-obs-passwords";
const RESUME_KEY = "tinsl-obs-resume";
const TAB_SESSION_KEY = "tinsl-obs-tab-session";
export const DEFAULT_OBS_ADDRESS = "ws://127.0.0.1:4455";

export function savedAddress(): string {
  try {
    const address = localStorage.getItem(ADDRESS_KEY);
    return address ? parseAddress(address).href : DEFAULT_OBS_ADDRESS;
  } catch {
    return DEFAULT_OBS_ADDRESS;
  }
}

function passwords(): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PASSWORDS_KEY) ?? "{}");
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

  try {
    localStorage.setItem(PASSWORDS_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota or privacy restrictions.
  }
}

export function saveAddress(address: string): void {
  try {
    localStorage.setItem(ADDRESS_KEY, address);
  } catch {
    // Ignore storage quota or privacy restrictions.
  }
}

export function saveConnection(address: string, resume: boolean): void {
  try {
    localStorage.setItem(ADDRESS_KEY, address);
    localStorage.setItem(RESUME_KEY, resume ? address : "");
  } catch {
    // Ignore storage quota or privacy restrictions.
  }
}

export function saveTabSession(address: string, password: string): void {
  try {
    sessionStorage.setItem(TAB_SESSION_KEY, JSON.stringify({ address, password }));
  } catch {
    // Ignore storage quota or privacy restrictions.
  }
}

export function clearTabSession(): void {
  try {
    sessionStorage.removeItem(TAB_SESSION_KEY);
  } catch {
    // Ignore storage quota or privacy restrictions.
  }
}

export function tabSession(): { address: string; password: string } | null {
  try {
    const raw = sessionStorage.getItem(TAB_SESSION_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || typeof value.address !== "string" || typeof value.password !== "string")
      return null;

    return { address: parseAddress(value.address).href, password: value.password };
  } catch {
    return null;
  }
}

export function resumeAddress(): string | null {
  try {
    return localStorage.getItem(RESUME_KEY) || null;
  } catch {
    return null;
  }
}

export function resumeCredentials(): {
  address: string;
  password: string;
  remember: boolean;
} | null {
  const address = resumeAddress();
  if (address) {
    const password = savedPassword(address);
    if (password !== undefined) return { address, password, remember: true };
  }

  const active = tabSession();
  return active ? { ...active, remember: false } : null;
}
