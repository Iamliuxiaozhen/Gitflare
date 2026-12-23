import { Hono } from "hono";
import { ApiError, assertSafeMutationRequest, getSiteName, isConfigured } from "./lib/constants";
import type { AppEnv } from "./lib/env";
import { resolveSession } from "./lib/session";
import authRoutes from "./routes/auth";
import { handleGitSmartHttp } from "./routes/git-proxy";
import issuesRoutes from "./routes/issues";
import profileRoutes from "./routes/profile";
import pullsRoutes from "./routes/pulls";
import reposRoutes from "./routes/repos";
import { handleSsrRequest } from "./routes/ssr";
import uploadsRoutes from "./routes/uploads";

const app = new Hono<AppEnv>();

// Read-only Git Smart HTTP v2 proxy (supports both /{repo}[.git] and /{owner}/{repo}[.git])
app.all("/:repo/info/refs", handleGitSmartHttp);
app.post("/:repo/git-upload-pack", handleGitSmartHttp);
app.all("/:repo/git-receive-pack", handleGitSmartHttp);
app.all("/:owner/:repo/info/refs", handleGitSmartHttp);
app.post("/:owner/:repo/git-upload-pack", handleGitSmartHttp);
app.all("/:owner/:repo/git-receive-pack", handleGitSmartHttp);

// Session resolution & CSRF protection for /api/*
app.use("/api/*", async (c, next) => {
  const session = await resolveSession(c);
  c.set("session", session);

  const method = c.req.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    assertSafeMutationRequest(c);
  }

  await next();
});

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    service: getSiteName(c.env),
    configured: isConfigured(c.env),
  })
);

app.route("/api/auth", authRoutes);
app.route("/api/uploads", uploadsRoutes);
app.route("/api/profile", profileRoutes);
app.route("/api/repos", reposRoutes);
app.route("/api/repos", issuesRoutes);
app.route("/api/repos", pullsRoutes);

// SSR handler for all GET HTML page routes (static /_static/* is served directly by Cloudflare Assets)
app.get("*", async (c) => {
  if (c.req.path.startsWith("/api/")) {
    return c.json({ error: "API route not found" }, 404);
  }
  const cookieHeader = c.req.header("cookie");
  const internalFetch = (apiPath: string) => {
    const internalUrl = new URL(apiPath, c.req.url);
    const headers = new Headers();
    if (cookieHeader) headers.set("cookie", cookieHeader);
    const req = new Request(internalUrl.toString(), { method: "GET", headers });
    let execCtx: Parameters<typeof app.fetch>[2];
    try {
      execCtx = c.executionCtx;
    } catch {
      execCtx = undefined;
    }
    return Promise.resolve(app.fetch(req, c.env, execCtx));
  };
  return handleSsrRequest(c, internalFetch);
});

app.onError((err, c) => {
  if (err instanceof ApiError) {
    return c.json({ error: err.message }, err.status as 400);
  }
  console.error("Unhandled worker error:", err);
  return c.json({ error: "Internal server error" }, 500);
});

app.notFound((c) => {
  if (c.req.path.startsWith("/api/")) {
    return c.json({ error: "API route not found" }, 404);
  }
  return c.text("Not found", 404);
});

export default app;
