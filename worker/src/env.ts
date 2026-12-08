import type { ChannelObject } from "./channel-object";

export interface Env {
  ALLOWED_ORIGINS: string;
  CHANNEL: DurableObjectNamespace<ChannelObject>;
}
