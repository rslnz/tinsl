export function scrollListItem(container: HTMLElement, item: Element): void {
  const top = container.getBoundingClientRect().top + container.clientTop;
  const bottom = top + container.clientHeight;
  const bounds = item.getBoundingClientRect();

  if (bounds.top < top) {
    container.scrollTop += bounds.top - top;
  } else if (bounds.bottom > bottom) {
    container.scrollTop += bounds.bottom - bottom;
  }
}
