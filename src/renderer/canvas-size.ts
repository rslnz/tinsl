// OBS already supplies the physical output resolution through its browser viewport.
export function canvasPixelRatio(view: Window): number {
  return "obsstudio" in view ? 1 : Math.min(2, view.devicePixelRatio || 1);
}
