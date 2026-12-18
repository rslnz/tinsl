import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DockPage } from "./dock.js";

const root = document.getElementById("root");
if (!root) throw new Error("Root element #root not found");

createRoot(root).render(
  <StrictMode>
    <DockPage />
  </StrictMode>,
);
