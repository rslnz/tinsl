import { type EditorWidget, isRecord, localAssetIds } from "../../shared/index.js";
import { sanitizeForExport, widgetSize } from "../widget-snapshot.js";
import { LiveAssets } from "./live-assets.js";
import { type Binding, nextRevision, widgetUrl } from "./obs-bindings.js";
import { emitEnvelope, makeEnvelope } from "./obs-publish.js";
import type { ObsSession } from "./use-obs-connection.js";

interface Target {
  binding: Binding;
  inputName: string;
}

export interface WidgetUpdate {
  widget: EditorWidget;
  target: Target;
}

interface Receipt {
  resolve: () => void;
  reject: (error: Error) => void;
}

function sameUpdate(previous: WidgetUpdate | undefined, next: WidgetUpdate): boolean {
  return (
    previous?.widget.config === next.widget.config &&
    previous.target.binding.id === next.target.binding.id &&
    previous.target.inputName === next.target.inputName &&
    previous.widget.size.w === next.widget.size.w &&
    previous.widget.size.h === next.widget.size.h &&
    previous.widget.allowOverflow === next.widget.allowOverflow
  );
}

export class WidgetPublisher {
  private assets = new LiveAssets();
  private latest?: WidgetUpdate;
  private pending?: WidgetUpdate;
  private full = false;
  private receipts: Receipt[] = [];
  private sending = false;
  private timer?: number;
  private retries: number[] = [];
  private assetSignature?: string;
  private dimensions?: string;
  private closed = false;

  constructor(
    private session: ObsSession,
    private report: (error?: string) => void,
  ) {}

  queue(update: WidgetUpdate, full = false): void {
    if (!full && sameUpdate(this.latest, update)) return;

    this.latest = update;
    this.pending = update;
    this.full ||= full;
    this.schedule();
  }

  resend(update: WidgetUpdate): Promise<void> {
    if (this.closed) return Promise.reject(new Error("OBS is disconnected."));

    return new Promise((resolve, reject) => {
      this.receipts.push({ resolve, reject });
      this.queue(update, true);
    });
  }

  close(): void {
    this.closed = true;
    window.clearTimeout(this.timer);
    this.clearRetries();
    for (const receipt of this.receipts) receipt.reject(new Error("OBS is disconnected."));
    this.receipts = [];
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
    const receipts = this.receipts;
    this.receipts = [];

    try {
      await this.publish(update, full);
      if (this.closed) throw new Error("OBS is disconnected.");

      this.report();
      for (const receipt of receipts) receipt.resolve();
    } catch (cause) {
      this.latest = undefined;
      const error = cause instanceof Error ? cause : new Error("Unable to send widget.");
      if (!this.closed && !receipts.length) this.report(error.message);
      for (const receipt of receipts) receipt.reject(error);
    } finally {
      this.sending = false;
      this.schedule();
    }
  }

  private async publish({ widget, target }: WidgetUpdate, full: boolean): Promise<void> {
    const { client, address } = this.session;
    const { pads, width, height } = widgetSize(widget);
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
