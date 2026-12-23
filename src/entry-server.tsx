import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router";
import type { SsrInitialData } from "../shared/types";
import { AppRoutes } from "./App";
import { AppProvider } from "./context/AppContext";

export function renderAppHtml(location: string, initialData: SsrInitialData): string {
  return renderToString(
    <AppProvider initialData={initialData}>
      <StaticRouter location={location}>
        <AppRoutes />
      </StaticRouter>
    </AppProvider>
  );
}
