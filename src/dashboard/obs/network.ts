type AddressSpace = "local" | "loopback";

export type NetworkIssue = "access-denied" | "unreachable";

export function addressSpace(hostname: string): AddressSpace | null {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "[::1]" ||
    /^127\./.test(host)
  ) {
    return "loopback";
  }

  if (
    host.endsWith(".local") ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^\[(fc|fd|fe8|fe9|fea|feb)/.test(host)
  ) {
    return "local";
  }

  return null;
}

function probeAddress(url: URL, targetAddressSpace: AddressSpace, signal: AbortSignal) {
  const httpUrl = new URL(url);
  httpUrl.protocol = url.protocol === "wss:" ? "https:" : "http:";

  return fetch(httpUrl, {
    method: "GET",
    mode: "no-cors",
    cache: "no-store",
    signal,
    targetAddressSpace,
  } as RequestInit & { targetAddressSpace: AddressSpace }).then(
    () => true,
    () => false,
  );
}

async function localPermission(space: AddressSpace): Promise<PermissionStatus | undefined> {
  try {
    const name = space === "loopback" ? "loopback-network" : "local-network";
    return await navigator.permissions.query({ name: name as PermissionName });
  } catch {
    return undefined;
  }
}

export async function requestObsNetworkAccess(
  url: URL,
  signal?: AbortSignal,
): Promise<NetworkIssue | undefined> {
  const targetAddressSpace = addressSpace(url.hostname);
  if (
    window.location.protocol !== "https:" ||
    !targetAddressSpace ||
    !("targetAddressSpace" in Request.prototype)
  ) {
    return;
  }

  const permission = await localPermission(targetAddressSpace);
  const initial = permission?.state;
  if (signal?.aborted || initial === "granted") return;
  if (initial === "denied") return "access-denied";

  // The HTTP request only prompts for permission. OBS itself speaks WebSocket.
  // A blocked prompt may never produce a permission change event.
  const controller = new AbortController();
  const timeout = AbortSignal.timeout(permission ? 30000 : 15000);
  const signals = [controller.signal, timeout];
  if (signal) signals.push(signal);
  const finish = () => controller.abort();
  permission?.addEventListener("change", finish);
  try {
    const reached = await probeAddress(url, targetAddressSpace, AbortSignal.any(signals));
    const state = permission?.state;
    if (state === "denied") return "access-denied";
    if (!reached && state === "prompt") return "unreachable";
  } finally {
    permission?.removeEventListener("change", finish);
  }
}
