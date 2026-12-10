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

async function observePermission(
  targetAddressSpace: AddressSpace,
  startTimeout: () => void,
): Promise<PermissionStatus | undefined> {
  try {
    const name = targetAddressSpace === "loopback" ? "loopback-network" : "local-network";
    const permission = await navigator.permissions.query({ name: name as PermissionName });

    if (permission.state === "prompt") {
      permission.addEventListener("change", startTimeout);
    } else {
      startTimeout();
    }

    return permission;
  } catch {
    startTimeout();
    return undefined;
  }
}

export async function requestObsNetworkAccess(
  url: URL,
  signal?: AbortSignal,
): Promise<string | undefined> {
  const targetAddressSpace = addressSpace(url.hostname);
  if (
    window.location.protocol !== "https:" ||
    !targetAddressSpace ||
    !("targetAddressSpace" in Request.prototype)
  ) {
    return;
  }

  const controller = new AbortController();
  const probe = probeAddress(
    url,
    targetAddressSpace,
    signal ? AbortSignal.any([controller.signal, signal]) : controller.signal,
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const startTimeout = () => {
    if (timer === undefined) timer = setTimeout(() => controller.abort(), 15000);
  };

  const permission = await observePermission(targetAddressSpace, startTimeout);
  try {
    const reached = await probe;

    if (!reached && permission?.state === "denied") {
      return "Local access is blocked. Allow access to apps on this device or the local network in browser site settings.";
    }

    if (!reached && permission?.state === "prompt") {
      return "Cannot reach OBS or request local access. Check OBS is running and content blockers allow this connection.";
    }
  } finally {
    permission?.removeEventListener("change", startTimeout);
    if (timer !== undefined) clearTimeout(timer);
  }
}
