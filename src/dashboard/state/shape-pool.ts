export function resolveOrderedTokens(
  shapes: readonly string[],
  assets: readonly string[],
  poolOrder?: readonly string[],
): string[] {
  const valid = [...shapes.map((s) => `s:${s}`), ...assets.map((a) => `a:${a}`)];
  const validSet = new Set(valid);
  const out: string[] = [];

  if (Array.isArray(poolOrder)) {
    for (const tok of poolOrder) {
      if (validSet.has(tok) && !out.includes(tok)) out.push(tok);
    }
  }

  for (const tok of valid) {
    if (!out.includes(tok)) out.push(tok);
  }

  return out;
}

export function replacePoolToken(tokens: readonly string[], previous: string, next: string) {
  return tokens.map((token) => (token === previous ? next : token === next ? previous : token));
}

export function splitPool(order: string[]) {
  return {
    shapes: order.filter((token) => token.startsWith("s:")).map((token) => token.slice(2)),
    assets: order.filter((token) => token.startsWith("a:")).map((token) => token.slice(2)),
    poolOrder: order,
  };
}
