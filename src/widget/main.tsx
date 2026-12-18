import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { WidgetPage } from "./widget-page.js";

const root = document.getElementById("root");
if (!root) throw new Error("Root element #root not found");

createRoot(root).render(
  <StrictMode>
    <WidgetPage />
  </StrictMode>,
);
