import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { isWidgetPathname } from "./shared/routes.js";

const DashboardPage = lazy(() =>
  import("./dashboard/dashboard-page").then((mod) => ({ default: mod.DashboardPage })),
);

const WidgetPage = lazy(() =>
  import("./widget/widget-page").then((mod) => ({ default: mod.WidgetPage })),
);

function hasWidgetParam(search: string, hash: string): boolean {
  const fromHash = new URLSearchParams(hash.replace(/^#/, "")).has("w");
  return fromHash || new URLSearchParams(search).has("w");
}

function isWidgetRoute(location: Location): boolean {
  const { pathname, search, hash } = location;
  return isWidgetPathname(pathname) || hasWidgetParam(search, hash);
}

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element #root not found");
}

const widgetRoute = isWidgetRoute(window.location);

if (widgetRoute) {
  const robots = document.createElement("meta");
  robots.name = "robots";
  robots.content = "noindex, nofollow";
  document.head.appendChild(robots);
}

const Page = widgetRoute ? WidgetPage : DashboardPage;

createRoot(rootElement).render(
  <StrictMode>
    <Suspense fallback={null}>
      <Page />
    </Suspense>
  </StrictMode>,
);
