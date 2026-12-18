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
  private retries: number[] = [];
  private closed = false;

  constructor(private readonly session: ObsSession) {}

  close(): void {
    this.closed = true;
    this.clearRetries();
  }

  private clearRetries() {
    for (const timer of this.retries) window.clearTimeout(timer);

    this.retries = [];
  }

  async restore(binding: Binding, widget: WidgetConfig): Promise<void> {
    await this.deliver(binding, widget, false);
  }

  async publish(widget: EditorWidget, target: Binding, fresh: boolean): Promise<Binding> {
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

    const current = loadBindings(address)[widget.id];
    if (current?.id !== target.id) throw Error("Widget binding changed. Refresh scenes first.");

    const binding = { ...current, revision: current.revision + 1 };
    await this.deliver(binding, sanitizeForExport(widget.config, pads), fresh);
    saveBinding(address, widget.id, binding);
    return binding;
  }

  private async deliver(binding: Binding, snapshot: WidgetConfig, full: boolean) {
    this.clearRetries();
    const ids = localAssetIds(snapshot);
    const images = await this.assets.forSnapshot(full ? ids : missingAssets(ids, this.sent));
    const envelope = await makeEnvelope(binding, snapshot, images);

    const send = () => emitEnvelope(this.session.client, envelope, () => !this.closed);
    await send();
    if (this.closed) throw Error("OBS is disconnected.");

    this.sent = new Set(ids);

    // A new browser source may still be loading when OBS accepts the first event.
    if (full) {
      this.retries = [1000, 3000, 6000].map((delay) =>
        window.setTimeout(() => void send().catch(() => {}), delay),
      );
    }
  }
}
