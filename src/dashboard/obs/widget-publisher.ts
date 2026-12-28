import { encryptLiveWidget, importLiveWidgetKey } from "../../live/crypto.js";
import { versioned } from "../../shared/decoration-format.js";
import {
  LIVE_CHUNK_SIZE,
  LIVE_MAX_CHUNKS,
  LIVE_WIDGET_EVENT,
  LIVE_WIDGET_VERSION,
  type LiveWidgetEnvelope,
  localAssetIds,
  type WidgetConfig,
} from "../../shared/index.js";
import type { Box } from "../../shared/scene/scene.js";
import { snapshotImages } from "../state/project-files.js";
import { sanitizeForExport } from "../widget-snapshot.js";
import { type Binding, bindingAt, saveBinding } from "./bindings.js";
import type { ObsClient } from "./client.js";
import { requests } from "./features.js";
import { verifyInput } from "./sources.js";
import type { ObsSession } from "./use-obs-connection.js";

async function emitEnvelope(
  client: ObsClient,
  envelope: Readonly<LiveWidgetEnvelope>,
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

async function makeEnvelope(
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

export class WidgetPublisher {
  private sent = new Set<string>();
  private timer?: number;
  private replay?: () => Promise<void>;
  private closed = false;

  constructor(
    private readonly session: ObsSession,
    private refresh = false,
  ) {}

  close(): void {
    this.closed = true;
    window.clearTimeout(this.timer);
    this.replay = undefined;
  }

  async restore(binding: Binding, widget: WidgetConfig): Promise<void> {
    // Reconnecting cancels the previous retries even if the browser is still loading.
    await this.deliver(binding, widget, true);
  }

  async publish(
    { key, box, config }: { key: string; box: Box; config: WidgetConfig },
    target: Binding,
    fresh: boolean,
    move?: { from: string; prefix: string },
  ): Promise<Binding> {
    const { client, address } = this.session;
    const [, , width, height] = box;
    const inputName = target.inputName;
    if (!inputName || this.closed) throw Error("OBS source unavailable.");

    const inputSettings = await verifyInput(client, inputName, target);
    if (inputSettings.width !== width || inputSettings.height !== height)
      await client.request("SetInputSettings", {
        inputName,
        inputSettings: { width, height },
        overlay: true,
      });

    const current = await bindingAt(address, move?.from ?? key);
    if (current?.id !== target.id) throw Error("Widget binding changed. Refresh scenes first.");

    const binding = { ...current, revision: current.revision + 1, pending: undefined };
    await this.deliver(binding, sanitizeForExport(config, [0, 0, 0, 0]), fresh);
    // Persist the destination before archiving, so a retry reuses this input.
    await saveBinding(address, key, { ...binding, pending: true }, move?.prefix);
    return binding;
  }

  private async deliver(binding: Binding, snapshot: WidgetConfig, full: boolean) {
    if (this.refresh && binding.inputName) {
      await this.refreshPlayer(binding.inputName);
      full = true;
    }

    const ids = localAssetIds(snapshot);
    const missing = full ? ids : ids.filter((id) => !this.sent.has(id));
    const images = await snapshotImages(missing);
    const envelope = await makeEnvelope(binding, snapshot, images);

    await emitEnvelope(this.session.client, envelope, () => !this.closed);
    if (this.closed) throw Error("OBS is disconnected.");

    this.sent = new Set(ids);
    if (full && this.timer === undefined) this.schedule(1);
    if (this.timer === undefined) return;

    // A late player may have missed earlier image deltas. Rebuild from the latest edit.
    let complete = missing.length === ids.length ? envelope : undefined;
    const replay = async () => {
      complete ??= await makeEnvelope(binding, snapshot, await snapshotImages(ids));
      await emitEnvelope(
        this.session.client,
        complete,
        () => !this.closed && this.replay === replay,
      );
    };

    this.replay = replay;
  }

  private async refreshPlayer(inputName: string) {
    const { client } = this.session;
    // An already running v1 player silently rejects v2 snapshots.
    if ((await requests(client)).has("PressInputPropertiesButton") && !this.closed)
      await client.request("PressInputPropertiesButton", {
        inputName,
        propertyName: "refreshnocache",
      });

    this.refresh = false;
  }

  // OBS accepts events while its browser is still loading. Space out full snapshots
  // and wait for each transfer to finish before starting the next interval.
  private schedule(attempt: number) {
    this.timer = window.setTimeout(async () => {
      try {
        await this.replay?.();
      } catch {
        // A later replay can still deliver the complete state.
      }

      if (this.closed) return;
      if (attempt < 10) this.schedule(attempt + 1);
      else {
        this.timer = undefined;
        this.replay = undefined;
      }
    }, attempt * 1000);
  }
}
