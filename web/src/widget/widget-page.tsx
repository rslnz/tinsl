import type { WidgetParams } from "@tinsl/shared";
import { WidgetCanvas } from "../renderer/widget-canvas";

function readToken(pathname: string): string {
  const segment = pathname.replace(/^\/w\/?/, "").split("/")[0];

  return segment ? decodeURIComponent(segment) : "preview";
}

export function WidgetPage() {
  const token = readToken(window.location.pathname);

  const params: WidgetParams = {
    label: `tinsl · ${token}`,
    accentColor: "#60a5fa",
  };

  return <WidgetCanvas params={params} />;
}
