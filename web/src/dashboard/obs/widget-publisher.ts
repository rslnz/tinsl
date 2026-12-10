import { type EditorAppState, type EditorWidget, isRecord, localAssetIds } from "@tinsl/shared";
import { sanitizeForExport, widgetSize } from "../widget-snapshot.js";
import { LiveAssets } from "./live-assets.js";
import { type Binding, nextRevision, widgetUrl } from "./obs-bindings.js";
import { emitEnvelope, makeEnvelope } from "./obs-publish.js";
import type { ObsSession } from "./use-obs-connection.js";

interface Target {
  binding: Binding;
  inputName: string;
}

interface Update {
  widget: EditorWidget;
  app: EditorAppState;
  target: Target;
}

function sameUpdate(previous: Update | undefined, next: Update): boolean {
  return (
    previous?.widget.config === next.widget.config &&
    previous.target.binding.id === next.target.binding.id &&
    previous.target.inputName === next.target.inputName &&
    previous.app.size.w === next.app.size.w &&
    previous.app.size.h === next.app.size.h &&
    previous.app.allowOverflow === next.app.allowOverflow
  );
}

export class WidgetPublisher {
  private assets = new LiveAssets();
  private latest?: Update;
  private pending?: Update;
  private full = false;
  private sending = false;
  private timer?: number;
  private retries: number[] = [];
  private assetSignature?: string;
  private dimensions?: string;
  private closed = false;

  constructor(
    private session: ObsSession,
    private report: (message: string) => void,
  ) {}

  queue(update: Update, full = false): void {
    if (!full && sameUpdate(this.latest, update)) return;

    this.latest = update;
    this.pending = update;
    this.full ||= full;
    this.schedule();
  }

  close(): void {
    this.closed = true;
    window.clearTimeout(this.timer);
    this.clearRetries();
  }

  private schedule(): void {
    if (this.closed || this.sending || this.timer !== undefined || !this.pending) return;

    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      void this.flush();
    }, 50);
  }

  private async flush(): Promise<void> {
    const update = this.pending;
    if (!update || this.closed) return;

    this.pending = undefined;
    this.sending = true;
    const full = this.full;
    this.full = false;

    try {
      await this.publish(update, full);
      if (!this.closed) this.report("Sent to OBS");
    } catch (cause) {
      this.latest = undefined;
      if (!this.closed)
        this.report(cause instanceof Error ? cause.message : "Unable to send widget");
    } finally {
      this.sending = false;
      this.schedule();
    }
  }

  private async publish({ widget, app, target }: Update, full: boolean): Promise<void> {
    const { client, address } = this.session;
    const { pads, width, height } = widgetSize(widget.config, app);
    const snapshot = sanitizeForExport(widget.config, pads);

    const assets = localAssetIds(snapshot);
    const signature = JSON.stringify(assets.slice().sort());
    const includeImages = full || signature !== this.assetSignature;
    const images = includeImages ? await this.assets.forSnapshot(assets) : undefined;

    if (this.closed) return;

    const binding = nextRevision(address, widget.id, target.binding.id);
    if (!binding) throw new Error("Widget binding changed. Reconnect the source.");

    const envelope = await makeEnvelope(binding, snapshot, images);
    if (this.closed) return;

    const dimensions = JSON.stringify([target.inputName, width, height]);
    if (dimensions !== this.dimensions) {
      const { inputSettings } = await client.request("GetInputSettings", {
        inputName: target.inputName,
      });

      if (this.closed) return;
      if (!isRecord(inputSettings) || inputSettings.url !== widgetUrl(binding)) {
        throw new Error("OBS source changed. Reconnect the widget.");
      }

      await client.request("SetInputSettings", {
        inputName: target.inputName,
        inputSettings: { width, height },
        overlay: true,
      });
      this.dimensions = dimensions;
    }

    const send = () => emitEnvelope(client, envelope, () => !this.closed);
    await send();
    if (this.closed || !includeImages) return;

    this.assetSignature = signature;
    this.clearRetries();
    this.retries = [1000, 3000, 6000].map((delay) =>
      window.setTimeout(() => void send().catch(() => {}), delay),
    );
  }

  private clearRetries(): void {
    for (const timer of this.retries) window.clearTimeout(timer);
    this.retries = [];
  }
}
