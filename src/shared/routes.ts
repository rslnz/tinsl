function normalizeBase(base: string): string {
  const withLeading = base.startsWith("/") ? base : `/${base}`;
  return withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
}

export function basePath(): string {
  // Node test runs compile with tsc without Vite, so import.meta.env is undefined at runtime.
  const env = import.meta.env as { BASE_URL?: string } | undefined;
  return normalizeBase(env?.BASE_URL ?? "/");
}

// A downloaded dock still controls the hosted Browser Sources created by Studio.
export function widgetOrigin(site: Pick<Location, "origin" | "protocol"> = location): string {
  return site.protocol === "file:" ? "https://rslnz.github.io" : site.origin;
}

export function widgetPath(base = basePath()): string {
  return `${normalizeBase(base)}w/`;
}

export function isWidgetPathname(pathname: string, base = basePath()): boolean {
  const target = widgetPath(base);
  return pathname === target.slice(0, -1) || pathname === target;
}

// OBS keeps the original URL in its input settings even after a directory redirect.
export function normalizeWidgetUrl(
  value: unknown,
  origin = widgetOrigin(),
  base = basePath(),
): string {
  if (typeof value !== "string") return "";
  const path = origin + widgetPath(base);
  const previous = path.slice(0, -1);
  return value.startsWith(`${previous}#live=`) ? path + value.slice(previous.length) : value;
}
