import { versioned } from "../decoration-format.js";
import type { WidgetConfig } from "./schema.js";
import { isRecord, isWidgetConfig } from "./validation.js";

export const LIVE_WIDGET_EVENT = "tinsl:widget";
export const LIVE_WIDGET_VERSION = 1;

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

function isNonemptyString(value: unknown, maxLength = Infinity): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength;
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function isIv(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9+/]{16}$/.test(value);
}

export interface LiveWidgetSnapshot {
  version: typeof LIVE_WIDGET_VERSION;
  id: string;
  revision: number;
  widget: WidgetConfig;
  images?: Record<string, string>;
}

export function validImages(value: unknown): value is Record<string, string> | undefined {
  return (
    value === undefined ||
    (isRecord(value) && Object.values(value).every((image) => typeof image === "string"))
  );
}

export function isLiveWidgetSnapshot(value: unknown): value is LiveWidgetSnapshot {
  if (!isRecord(value)) return false;

  return (
    value.version === LIVE_WIDGET_VERSION &&
    isNonemptyString(value.id) &&
    isIntegerInRange(value.revision, 0, Number.MAX_SAFE_INTEGER) &&
    isWidgetConfig(value.widget) &&
    validImages(value.images)
  );
}

export function readLiveWidget(value: unknown, id: string): LiveWidgetSnapshot | null {
  if (!isLiveWidgetSnapshot(value) || value.id !== id) return null;
  return { ...value, widget: versioned(value.widget) };
}

export interface LiveWidgetEnvelope {
  id: string;
  iv: string;
  ciphertext: string;
}

export function isLiveWidgetEnvelope(value: unknown): value is LiveWidgetEnvelope {
  if (!isRecord(value)) return false;
  return (
    isNonemptyString(value.id) &&
    isIv(value.iv) &&
    typeof value.ciphertext === "string" &&
    value.ciphertext.length >= 24 &&
    value.ciphertext.length % 4 === 0 &&
    BASE64.test(value.ciphertext)
  );
}

export const LIVE_CHUNK_SIZE = 65536;
export const LIVE_MAX_CHUNKS = 512;

export interface LiveWidgetChunk {
  id: string;
  transfer: string;
  iv: string;
  index: number;
  total: number;
  data: string;
}

export function isLiveWidgetChunk(value: unknown): value is LiveWidgetChunk {
  if (!isRecord(value)) return false;
  return (
    isNonemptyString(value.id) &&
    isNonemptyString(value.transfer, 64) &&
    isIv(value.iv) &&
    isIntegerInRange(value.total, 1, LIVE_MAX_CHUNKS) &&
    isIntegerInRange(value.index, 0, value.total - 1) &&
    isNonemptyString(value.data, LIVE_CHUNK_SIZE) &&
    BASE64.test(value.data)
  );
}
