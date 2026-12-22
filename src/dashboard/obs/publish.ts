import { encryptLiveWidget, importLiveWidgetKey } from "../../live/crypto.js";
import { versioned } from "../../shared/decoration-format.js";
import {
  LIVE_CHUNK_SIZE,
  LIVE_MAX_CHUNKS,
  LIVE_WIDGET_EVENT,
  LIVE_WIDGET_VERSION,
  type LiveWidgetEnvelope,
  type WidgetConfig,
} from "../../shared/index.js";
import type { Binding } from "./bindings.js";
import type { ObsClient } from "./client.js";

export async function emitEnvelope(
  client: ObsClient,
  envelope: LiveWidgetEnvelope,
  active: () => boolean,
): Promise<void> {
  const total = Math.ceil(envelope.ciphertext.length / LIVE_CHUNK_SIZE);
  if (total > LIVE_MAX_CHUNKS) throw new Error("Widget images are too large to send to OBS");

  const transfer = crypto.randomUUID();
  for (let index = 0; index < total; index += 1) {
    if (!active()) return;

    const eventData =
      total === 1
        ? envelope
        : {
            id: envelope.id,
            iv: envelope.iv,
            transfer,
            index,
            total,
            data: envelope.ciphertext.slice(index * LIVE_CHUNK_SIZE, (index + 1) * LIVE_CHUNK_SIZE),
          };

    await client.request("CallVendorRequest", {
      vendorName: "obs-browser",
      requestType: "emit_event",
      requestData: { event_name: LIVE_WIDGET_EVENT, event_data: eventData },
    });
  }
}

export async function makeEnvelope(
  binding: Binding,
  widget: WidgetConfig,
  images: Record<string, string> | undefined,
): Promise<LiveWidgetEnvelope> {
  return encryptLiveWidget(await importLiveWidgetKey(binding.key), {
    version: LIVE_WIDGET_VERSION,
    id: binding.id,
    revision: binding.revision,
    widget: versioned(widget),
    images,
  });
}
