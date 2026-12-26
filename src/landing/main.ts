import { drawWidget } from "../renderer/draw-widget.js";
import { createRenderCache } from "../renderer/render-cache.js";
import { logoSnow, preview } from "./themes.js";

function element<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing ${selector}`);
  return node;
}

function context(id: string): CanvasRenderingContext2D {
  const ctx = element<HTMLCanvasElement>(id).getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  return ctx;
}

const main = element<HTMLElement>("main");
const logo = element<SVGSVGElement>("#logo");
const effects = context("#effects");
const caps = context("#caps");
const pause = element<HTMLButtonElement>("#pause");
const pauseIcon = element<SVGPathElement>("#pause path");
const nav = element<HTMLElement>("nav");
const buttons = nav.querySelectorAll("button");
const intro = element<HTMLParagraphElement>(".copy p");
const descriptions = document.querySelectorAll<HTMLParagraphElement>(".copy p");
let theme = "Christmas";
let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let frame = 0;
let seconds = 18;

function fit(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const ratio = Math.min(devicePixelRatio, 2);
  ctx.canvas.width = Math.round(width * ratio);
  ctx.canvas.height = Math.round(height * ratio);
  ctx.scale(ratio, ratio);
}

const cache = createRenderCache();
const logoCache = createRenderCache();

function decorateLogo(): void {
  const size = logoSnow.referenceSize;
  if (!size || (theme !== "Christmas" && theme !== "Winter")) return;
  const bounds = logo.getBoundingClientRect();
  caps.save();
  caps.translate(bounds.x + scrollX, bounds.y + scrollY);
  caps.scale(bounds.width / size.w, bounds.height / size.h);
  drawWidget(caps, logoSnow, size.w, size.h, 0, {}, logoCache);
  caps.restore();
}

function render(): void {
  cancelAnimationFrame(frame);
  const width = main.clientWidth;
  const height = main.clientHeight;
  fit(effects, width, height);
  fit(caps, width, height);
  decorateLogo();
  const widget = preview(theme, width, height);
  let last = 0;

  function tick(now: number): void {
    if (playing) frame = requestAnimationFrame(tick);
    if (last && now - last < 33) return;
    if (last) seconds += Math.min(0.08, (now - last) / 1000);
    last = now;
    effects.clearRect(0, 0, width, height);
    drawWidget(effects, widget, width, height, seconds, {}, cache);
  }

  tick(performance.now());
}

function showTheme(name: string): void {
  theme = name;
  document.body.dataset.theme = theme;
  for (const button of buttons)
    button.setAttribute("aria-pressed", String(button.getAttribute("aria-controls") === name));
  render();
}

function updatePause(): void {
  pause.title = playing ? "Pause animation" : "Play animation";
  pause.setAttribute("aria-label", pause.title);
  pauseIcon.setAttribute("d", playing ? "M9 6v12M15 6v12" : "M7 4l12 8-12 8z");
}

for (const button of buttons) {
  const name = button.getAttribute("aria-controls");
  const description = name && document.getElementById(name);
  if (!name || !description) continue;
  button.onclick = () => {
    const next = description.hidden ? description : intro;
    for (const p of descriptions) p.hidden = p !== next;
    if (theme !== name) showTheme(name);
  };
}

pause.onclick = () => {
  playing = !playing;
  updatePause();
  render();
};

nav.hidden = false;
pause.hidden = false;
updatePause();
showTheme(theme);
window.addEventListener("resize", render);
window.addEventListener("pagehide", () => cancelAnimationFrame(frame));
window.addEventListener("pageshow", (event) => {
  if (event.persisted) render();
});
