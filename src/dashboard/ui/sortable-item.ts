// dnd-kit leaves accessibility attributes on detached activators. An inactive row still
// contains working buttons and must not announce dragging or disable its descendants.
function clearDragAttributes(element: Element | null) {
  element?.removeAttribute("aria-describedby");
  element?.removeAttribute("aria-roledescription");
  element?.removeAttribute("aria-grabbed");
  element?.removeAttribute("aria-disabled");
}

export function sortableItem(ref: (element: Element | null) => void, enabled: boolean) {
  return {
    ref: enabled ? ref : clearDragAttributes,
    role: "listitem",
    tabIndex: enabled ? 0 : undefined,
  };
}
