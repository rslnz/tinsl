import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";

const DashboardPage = lazy(() =>
  import("./dashboard/dashboard-page").then((mod) => ({ default: mod.DashboardPage })),
);

const WidgetPage = lazy(() =>
  import("./widget/widget-page").then((mod) => ({ default: mod.WidgetPage })),
);

function isWidgetRoute(pathname: string): boolean {
  return pathname === "/w" || pathname.startsWith("/w/");
}

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element #root not found");
}

const Page = isWidgetRoute(window.location.pathname) ? WidgetPage : DashboardPage;

createRoot(rootElement).render(
  <StrictMode>
    <Suspense fallback={null}>
      <Page />
    </Suspense>
  </StrictMode>,
);
