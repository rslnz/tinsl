import styles from "./color-editor.module.css";

export function poolDragPreview(list: HTMLUListElement, source: number, x: number, y: number) {
  const cells = Array.from(list.querySelectorAll<HTMLElement>(":scope > li[data-move]"));
  const cell = cells[source];
  const button = cell?.querySelector("button");
  if (!cell || !button) return;

  const rect = button.getBoundingClientRect();
  const tile = button.cloneNode(true) as HTMLButtonElement;
  tile.className += ` ${styles.floatingTile}`;
  tile.setAttribute("aria-hidden", "true");
  tile.inert = true;

  Object.assign(tile.style, {
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    left: `${rect.left}px`,
    top: `${rect.top}px`,
  });

  document.body.append(tile);
  cell.dataset.lifted = "";

  const bounds = cells.map((item) => item.getBoundingClientRect());
  let lastTarget = source;

  return {
    update(clientX: number, clientY: number, target: number) {
      tile.style.transform = `translate(${clientX - x}px, ${clientY - y}px)`;

      if (lastTarget === target) return;

      lastTarget = target;

      cells.forEach((item, i) => {
        let dest = i;

        if (source < i && i <= target) dest--;
        if (target <= i && i < source) dest++;

        const origin = bounds[i];
        const end = bounds[dest];
        if (!origin || !end) return;

        item.style.setProperty("--slot-x", `${end.left - origin.left}px`);
        item.style.setProperty("--slot-y", `${end.top - origin.top}px`);
      });
    },
    clear() {
      tile.remove();
      delete cell.dataset.lifted;

      for (const item of cells) {
        item.style.removeProperty("--slot-x");
        item.style.removeProperty("--slot-y");
      }

      delete list.dataset.reordering;
    },
  };
}
