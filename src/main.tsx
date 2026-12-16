import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { isWidgetPathname } from "./shared/routes.js";

const DashboardPage = lazy(() =>
  import("./dashboard/dashboard-page").then((mod) => ({ default: mod.DashboardPage })),
);

const WidgetPage = lazy(() =>
  import("./widget/widget-page").then((mod) => ({ default: mod.WidgetPage })),
);

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element #root not found");
}

const widgetRoute = isWidgetPathname(window.location.pathname);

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
