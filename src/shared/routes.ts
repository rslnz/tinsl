function normalizeBase(base: string): string {
  const withLeading = base.startsWith("/") ? base : `/${base}`;
  return withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
}

export function basePath(): string {
  // Node test runs compile with tsc without Vite, so import.meta.env is undefined at runtime.
  const env = import.meta.env as { BASE_URL?: string } | undefined;
  return normalizeBase(env?.BASE_URL ?? "/");
}

export function widgetPath(base = basePath()): string {
  return `${normalizeBase(base)}w`;
}

export function isWidgetPathname(pathname: string, base = basePath()): boolean {
  const target = widgetPath(base);
  return pathname === target || pathname.startsWith(`${target}/`);
}
