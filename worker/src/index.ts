import type { HealthResponse } from "@tinsl/shared";
import { buildCorsHeaders } from "./cors";
import type { Env } from "./env";

export { ChannelObject } from "./channel-object";

function jsonResponse(body: unknown, status: number, corsHeaders: Headers): Response {
  const headers = new Headers(corsHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");

  return new Response(JSON.stringify(body), { status, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const corsHeaders = buildCorsHeaders(request, env.ALLOWED_ORIGINS);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      const payload: HealthResponse = {
        ok: true,
        service: "tinsl-worker",
        timestamp: Date.now(),
      };

      return jsonResponse(payload, 200, corsHeaders);
    }

    return jsonResponse({ error: "Not Found" }, 404, corsHeaders);
  },
} satisfies ExportedHandler<Env>;
