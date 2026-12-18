import {
  type EditorWidget,
  isRecord,
  localAssetIds,
  type WidgetConfig,
} from "../../shared/index.js";
import { normalizeWidgetUrl } from "../../shared/routes.js";
import { sanitizeForExport, widgetSize } from "../widget-snapshot.js";
import { type Binding, loadBindings, saveBinding, widgetUrl } from "./bindings.js";
import { LiveAssets } from "./live-assets.js";
import { emitEnvelope, makeEnvelope } from "./publish.js";
import type { ObsSession } from "./use-obs-connection.js";

export function missingAssets(ids: string[], previous: ReadonlySet<string>): string[] {
  return ids.filter((id) => !previous.has(id));
}

export class WidgetPublisher {
  private readonly assets = new LiveAssets();
  private sent = new Set<string>();
  private readonly retries = new Set<number>();
  private replay?: () => Promise<void>;
  private closed = false;

  constructor(private readonly session: ObsSession) {}

  close(): void {
    this.closed = true;
    for (const timer of this.retries) window.clearTimeout(timer);
    this.retries.clear();
    this.replay = undefined;
  }

  async restore(binding: Binding, widget: WidgetConfig): Promise<void> {
    await this.deliver(binding, widget, false);
  }

  async publish(
    widget: EditorWidget,
    target: Binding,
    fresh: boolean,
    move?: { from: string; prefix: string },
  ): Promise<Binding> {
    const { client, address } = this.session;
    const { pads, width, height } = widgetSize(widget);
    const inputName = target.inputName;
    if (!inputName || this.closed) throw Error("OBS source unavailable.");

    const { inputSettings } = await client.request("GetInputSettings", { inputName });
    if (!isRecord(inputSettings) || normalizeWidgetUrl(inputSettings.url) !== widgetUrl(target))
      throw Error("OBS source changed. Refresh scenes first.");

    if (inputSettings.width !== width || inputSettings.height !== height)
      await client.request("SetInputSettings", {
        inputName,
        inputSettings: { width, height },
        overlay: true,
      });

    const current = loadBindings(address)[move?.from ?? widget.id];
    if (current?.id !== target.id) throw Error("Widget binding changed. Refresh scenes first.");

    const binding = { ...current, revision: current.revision + 1, pending: undefined };
    await this.deliver(binding, sanitizeForExport(widget.config, pads), fresh);
    // Persist the destination before archiving, so a retry reuses this input.
    saveBinding(address, widget.id, { ...binding, pending: true }, move?.prefix);
    return binding;
  }

  private async deliver(binding: Binding, snapshot: WidgetConfig, full: boolean) {
    const ids = localAssetIds(snapshot);
    const missing = full ? ids : missingAssets(ids, this.sent);
    const images = await this.assets.forSnapshot(missing);
    const envelope = await makeEnvelope(binding, snapshot, images);

    await emitEnvelope(this.session.client, envelope, () => !this.closed);
    if (this.closed) throw Error("OBS is disconnected.");

    this.sent = new Set(ids);
    if (full && !this.retries.size) this.schedule();
    if (!this.retries.size) return;

    // OBS may accept events before the Browser Source is listening. Keep the
    // original deadlines while replacing the replay with the latest full state.
    let complete = missing.length === ids.length ? envelope : undefined;
    const replay = async () => {
      complete ??= await makeEnvelope(binding, snapshot, await this.assets.forSnapshot(ids));
      await emitEnvelope(
        this.session.client,
        complete,
        () => !this.closed && this.replay === replay,
      );
    };

    this.replay = replay;
  }

  private schedule() {
    for (const delay of [1000, 3000, 6000]) {
      const timer = window.setTimeout(async () => {
        try {
          await this.replay?.();
        } catch {
          // A later retry or reconnect can deliver the full snapshot.
        } finally {
          this.retries.delete(timer);
          if (!this.retries.size) this.replay = undefined;
        }
      }, delay);
      this.retries.add(timer);
    }
  }
}
