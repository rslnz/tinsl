import { isRecord } from "../../shared/index.js";
import { parseAddress } from "./obs-client.js";

const ADDRESS_KEY = "tinsl-obs-address";
const PASSWORDS_KEY = "tinsl-obs-passwords";
const RESUME_KEY = "tinsl-obs-resume";
export const DEFAULT_OBS_ADDRESS = "ws://127.0.0.1:4455";

export function savedAddress(): string {
  return localStorage.getItem(ADDRESS_KEY) ?? DEFAULT_OBS_ADDRESS;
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

  localStorage.setItem(PASSWORDS_KEY, JSON.stringify(entries));
}

export function saveConnection(address: string, resume: boolean): void {
  localStorage.setItem(ADDRESS_KEY, address);
  localStorage.setItem(RESUME_KEY, resume ? address : "");
}

export function resumeAddress(): string | null {
  return localStorage.getItem(RESUME_KEY) || null;
}
