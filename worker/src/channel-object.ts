import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env";

export class ChannelObject extends DurableObject<Env> {
  async fetch(): Promise<Response> {
    return new Response("Not Implemented", { status: 501 });
  }
}
