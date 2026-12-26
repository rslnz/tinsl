export function moveItem<T>(list: readonly T[], from: number, to: number): T[] | null {
  if (from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) return null;

  const next = list.slice();
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return null;
  next.splice(to, 0, moved);

  return next;
}
