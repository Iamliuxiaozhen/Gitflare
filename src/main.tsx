import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import type { SsrInitialData } from "../shared/types";
import { App } from "./App";
import "./index.css";

function readInitialData(): SsrInitialData | null {
  const el = document.getElementById("__INITIAL_DATA__");
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as SsrInitialData;
  } catch {
    return null;
  }
}

const container = document.getElementById("root")!;
const initialData = readInitialData();
const app = (
  <StrictMode>
    <App initialData={initialData} />
  </StrictMode>
);

const hasSsrMarkup = container.firstElementChild !== null;
if (hasSsrMarkup) {
  hydrateRoot(container, app);
} else {
  createRoot(container).render(app);
}
