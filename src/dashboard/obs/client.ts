import { isRecord } from "../../shared/index.js";
import { type NetworkIssue, requestObsNetworkAccess } from "./network.js";
import type { ObsArgs, ObsListener, ObsReply, ObsRequest } from "./protocol.js";

const OBS_EVENTS = 1 | (1 << 1) | (1 << 2) | (1 << 3) | (1 << 6) | (1 << 7) | (1 << 19); // Include scene item transforms.

export class ObsNetworkError extends Error {
  constructor(readonly code: NetworkIssue = "unreachable") {
    super(code);
  }
}

export class ObsPasswordError extends Error {
  constructor() {
    super("Incorrect OBS WebSocket password");
  }
}

type ObsObject = Record<string, unknown>;
type RawListener = (type: string, data: ObsObject) => void;

interface PendingRequest {
  resolve: (value: ObsObject) => void;
  reject: (reason: Error) => void;
  timer: number;
}

function asObject(value: unknown): ObsObject {
  return isRecord(value) ? value : {};
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

async function authentication(password: string, salt: string, challenge: string): Promise<string> {
  return sha256((await sha256(password + salt)) + challenge);
}

async function identifyToken(data: ObsObject, password: string): Promise<string | undefined> {
  const auth = asObject(data.authentication);
  if (typeof auth.salt !== "string" || typeof auth.challenge !== "string") return undefined;
  return authentication(password, auth.salt, auth.challenge);
}

export function parseAddress(address: string): URL {
  const input = address.trim();
  const url = URL.canParse(input) ? new URL(input) : null;

  if (!url || !["ws:", "wss:"].includes(url.protocol)) {
    throw new Error("Enter an OBS WebSocket address starting with ws:// or wss://.");
  }

  if (url.username || url.password || url.href.includes("#") || url.port === "0") {
    throw new Error("Use a WebSocket address without credentials or a fragment, and a valid port.");
  }

  return url;
}

export class ObsClient {
  readonly id = crypto.randomUUID();
  onCustom?: (event: unknown) => void;
  private socket: WebSocket | null = null;
  private pending = new Map<string, PendingRequest>();
  private removedInputs = new Map<string, string | undefined>();
  private onDisconnect: (() => void) | null = null;
  private probe: AbortController | null = null;

  async connect(
    address: string,
    password: string,
    onDisconnect: () => void,
    onEvent: ObsListener = () => {},
  ): Promise<void> {
    const url = parseAddress(address);
    this.close();

    const probe = new AbortController();
    this.probe = probe;
    const accessIssue = await requestObsNetworkAccess(url, probe.signal);
    probe.signal.throwIfAborted();
    this.probe = null;

    const socket = new WebSocket(url, "obswebsocket.json");
    this.socket = socket;

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        socket.close();
        reject(new ObsNetworkError(accessIssue));
      }, 10000);

      socket.onerror = () => reject(new ObsNetworkError(accessIssue));

      socket.onclose = (event) => {
        window.clearTimeout(timer);
        if (this.socket === socket) {
          this.socket = null;
          this.rejectPending();
          this.onDisconnect?.();
        }

        const message =
          event.code === 4009 ? new ObsPasswordError() : new ObsNetworkError(accessIssue);
        reject(message);
      };

      socket.onmessage = (event: MessageEvent<string>) => {
        void this.identify(socket, event.data, password)
          .then((identified) => {
            if (!identified || this.socket !== socket) return;

            this.onDisconnect = onDisconnect;
            window.clearTimeout(timer);
            socket.onmessage = (reply: MessageEvent<string>) =>
              this.receiveMessage(socket, reply.data, onEvent);
            resolve();
          })
          .catch((error: unknown) => {
            socket.close();
            reject(error instanceof Error ? error : new Error("Invalid OBS response"));
          });
      };
    });
  }

  request<T extends ObsRequest>(type: T, ...args: ObsArgs<T>): ObsReply<T>;
  request(type: string, data: ObsObject = {}): Promise<unknown> {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error("OBS is disconnected"));
    }

    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`OBS request timed out: ${type}`));
      }, 10000);

      this.pending.set(id, { resolve, reject, timer });
      try {
        socket.send(
          JSON.stringify({ op: 6, d: { requestType: type, requestId: id, requestData: data } }),
        );
      } catch (error) {
        window.clearTimeout(timer);
        this.pending.delete(id);
        reject(error instanceof Error ? error : new Error("Failed to send OBS request"));
      }
    });
  }

  close(): void {
    this.probe?.abort();
    this.probe = null;

    const socket = this.socket;
    this.socket = null;
    this.onDisconnect = null;
    this.removedInputs.clear();

    socket?.close();
    this.rejectPending();
  }

  inputWasRemoved(name: string, uuid?: string): boolean {
    if (!this.removedInputs.has(name)) return false;

    const removedUuid = this.removedInputs.get(name);
    return !uuid || !removedUuid || uuid === removedUuid;
  }

  private async identify(socket: WebSocket, raw: string, password: string): Promise<boolean> {
    const message = asObject(JSON.parse(raw));
    if (message.op === 2) return true;
    if (message.op !== 0) return false;

    const token = await identifyToken(asObject(message.d), password);
    socket.send(
      JSON.stringify({
        op: 1,
        d: { rpcVersion: 1, authentication: token, eventSubscriptions: OBS_EVENTS },
      }),
    );
    return false;
  }

  private receiveMessage(socket: WebSocket, raw: string, onEvent: ObsListener): void {
    try {
      const message = asObject(JSON.parse(raw));
      if (this.socket !== socket) return;

      const data = asObject(message.d);
      if (message.op === 7) this.receive(data);
      if (message.op === 5 && typeof data.eventType === "string") {
        const event = asObject(data.eventData);
        if (data.eventType === "CustomEvent") this.onCustom?.(event.tinsl);
        this.trackInputEvent(data.eventType, event);
        // Newer hosts can send unfamiliar events. Leave payload validation to the consumers.
        (onEvent as RawListener)(data.eventType, event);
      }
    } catch {
      socket.close();
    }
  }

  private trackInputEvent(type: string, data: ObsObject): void {
    if (type === "CurrentSceneCollectionChanged") this.removedInputs.clear();

    const { inputName, inputUuid } = data;
    if (typeof inputName !== "string") return;

    if (type === "InputRemoved") {
      // OBS can keep returning an input after announcing its removal.
      this.removedInputs.set(inputName, typeof inputUuid === "string" ? inputUuid : undefined);
    }

    if (type === "InputCreated") this.removedInputs.delete(inputName);
  }

  private receive(data: ObsObject): void {
    if (typeof data.requestId !== "string") return;
    const pending = this.pending.get(data.requestId);
    if (!pending) return;

    this.pending.delete(data.requestId);
    window.clearTimeout(pending.timer);

    const status = asObject(data.requestStatus);
    if (status.result !== true) {
      pending.reject(
        new Error(typeof status.comment === "string" ? status.comment : "OBS request failed"),
      );
      return;
    }

    pending.resolve(asObject(data.responseData));
  }

  private rejectPending(): void {
    for (const pending of this.pending.values()) {
      window.clearTimeout(pending.timer);
      pending.reject(new Error("OBS is disconnected"));
    }

    this.pending.clear();
  }
}
