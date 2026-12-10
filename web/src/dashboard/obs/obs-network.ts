type AddressSpace = "local" | "loopback";

function addressSpace(hostname: string): AddressSpace | null {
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

export function isLocalObsAddress(address: string): boolean {
  const input = address.trim();
  if (!URL.canParse(input)) return false;
  const url = new URL(input);
  return (url.protocol === "ws:" || url.protocol === "wss:") && addressSpace(url.hostname) !== null;
}

export function needsSecureDomainHint(address: string): boolean {
  const input = address.trim();
  if (!URL.canParse(input)) return false;
  const url = new URL(input);
  return url.protocol === "ws:" && addressSpace(url.hostname) === null;
}

export async function requestObsNetworkAccess(url: URL): Promise<void> {
  const targetAddressSpace = addressSpace(url.hostname);
  if (
    window.location.protocol !== "https:" ||
    !targetAddressSpace ||
    !("targetAddressSpace" in Request.prototype)
  ) {
    return;
  }

  const httpUrl = new URL(url);
  httpUrl.protocol = url.protocol === "wss:" ? "https:" : "http:";

  const controller = new AbortController();
  const probe = fetch(httpUrl, {
    method: "GET",
    mode: "no-cors",
    cache: "no-store",
    signal: controller.signal,
    targetAddressSpace,
  } as RequestInit & { targetAddressSpace: AddressSpace }).catch(() => {
    // OBS may reject HTTP after the browser has requested permission.
  });

  let timer: number | undefined;
  const startTimeout = () => {
    if (timer === undefined) timer = setTimeout(() => controller.abort(), 15000);
  };

  let permission: PermissionStatus | undefined;
  try {
    const name = targetAddressSpace === "loopback" ? "loopback-network" : "local-network";
    permission = await navigator.permissions.query({ name: name as PermissionName });
    if (permission.state === "prompt") {
      permission.addEventListener("change", startTimeout);
    } else {
      startTimeout();
    }
  } catch {
    startTimeout();
  }

  try {
    await probe;
  } finally {
    permission?.removeEventListener("change", startTimeout);
    if (timer !== undefined) clearTimeout(timer);
  }
}
