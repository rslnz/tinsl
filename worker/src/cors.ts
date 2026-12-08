function parseOrigins(raw: string): string[] {
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function buildCorsHeaders(request: Request, allowedOrigins: string): Headers {
  const headers = new Headers();
  const origin = request.headers.get("Origin");

  if (!origin) {
    return headers;
  }

  const allowlist = parseOrigins(allowedOrigins);

  if (!allowlist.includes(origin)) {
    return headers;
  }

  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  headers.set("Vary", "Origin");

  return headers;
}
