import {
  isLiveWidgetEnvelope,
  type LiveWidgetChunk,
  type LiveWidgetEnvelope,
} from "../shared/index.js";

interface Transfer {
  id: string;
  iv: string;
  parts: Array<string | undefined>;
  received: number;
  updated: number;
}

export class LiveChunks {
  private transfers = new Map<string, Transfer>();

  accept(chunk: LiveWidgetChunk): LiveWidgetEnvelope | null {
    const now = Date.now();
    for (const [key, transfer] of this.transfers) {
      if (now - transfer.updated > 30000) this.transfers.delete(key);
    }

    let transfer = this.transfers.get(chunk.transfer);
    if (!transfer) {
      if (this.transfers.size >= 4) {
        const oldest = [...this.transfers].reduce((a, b) => (a[1].updated <= b[1].updated ? a : b));
        this.transfers.delete(oldest[0]);
      }

      transfer = {
        id: chunk.id,
        iv: chunk.iv,
        parts: new Array<string | undefined>(chunk.total),
        received: 0,
        updated: now,
      };
      this.transfers.set(chunk.transfer, transfer);
    }

    if (
      transfer.id !== chunk.id ||
      transfer.iv !== chunk.iv ||
      transfer.parts.length !== chunk.total
    ) {
      return null;
    }

    transfer.updated = now;
    if (transfer.parts[chunk.index] === undefined) {
      transfer.parts[chunk.index] = chunk.data;
      transfer.received += 1;
    }

    if (transfer.received !== transfer.parts.length) return null;

    this.transfers.delete(chunk.transfer);
    const envelope = { id: transfer.id, iv: transfer.iv, ciphertext: transfer.parts.join("") };
    return isLiveWidgetEnvelope(envelope) ? envelope : null;
  }
}
