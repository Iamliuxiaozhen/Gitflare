import type { Context } from "hono";
import type { SiteConfig } from "../../shared/types";
import type { AppEnv } from "./env";

export const DEFAULT_SITE_NAME = "Gitflare";
export const GITFLARE_USER_AGENT = "Gitflare/0.1 (Cloudflare Workers)";
export const OWNER_NAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
export const REPO_NAME_RE = /^[A-Za-z0-9._-]+$/;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getOwner(env: AppEnv["Bindings"]): string {
  return (env.GITHUB_OWNER || "").trim();
}

export function isConfigured(env: AppEnv["Bindings"]): boolean {
  const owner = getOwner(env);
  return Boolean(owner && OWNER_NAME_RE.test(owner));
}

export function requireOwner(env: AppEnv["Bindings"]): string {
  const owner = getOwner(env);
  if (!owner || !OWNER_NAME_RE.test(owner)) {
    throw new ApiError(503, "Gitflare is not configured yet: set GITHUB_OWNER in wrangler.jsonc or .dev.vars");
  }
  return owner;
}

export function getSiteName(env: AppEnv["Bindings"]): string {
  return (env.SITE_NAME || DEFAULT_SITE_NAME).trim() || DEFAULT_SITE_NAME;
}

export function getR2PublicOrigin(env: AppEnv["Bindings"]): string {
  return (env.R2_PUBLIC_ORIGIN || "").trim().replace(/\/+$/, "");
}

export function getSiteConfig(env: AppEnv["Bindings"]): SiteConfig {
  const owner = getOwner(env);
  const r2PublicOrigin = getR2PublicOrigin(env);
  return {
    owner,
    siteName: getSiteName(env),
    r2PublicOrigin,
    configured: isConfigured(env),
    features: {
      oauth: Boolean(
        env.GITHUB_APP_CLIENT_ID?.trim() &&
          env.GITHUB_APP_CLIENT_SECRET?.trim() &&
          env.SESSION_SECRET?.trim()
      ),
      uploads: Boolean(env.UPLOADS && r2PublicOrigin),
      publicReadToken: Boolean(env.GITHUB_PUBLIC_READ_TOKEN?.trim()),
    },
  };
}

export function validateRepoName(raw: string, stripGitSuffix = false): string {
  const cleaned = stripGitSuffix ? raw.replace(/\.git$/i, "") : raw;
  if (!cleaned || cleaned === "." || cleaned === ".." || !REPO_NAME_RE.test(cleaned)) {
    throw new ApiError(400, "Invalid repository name");
  }
  return cleaned;
}

export function sanitizeReturnTo(raw: string | undefined | null): string {
  if (!raw) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/";
  }
  return raw;
}

export function assertSafeMutationRequest(c: Context<AppEnv>): void {
  const reqHeader = c.req.header("x-requested-with");
  if (reqHeader !== "fetch") {
    throw new ApiError(403, "Missing required X-Requested-With header");
  }

  const origin = c.req.header("origin");
  if (!origin) return;

  const requestOrigin = new URL(c.req.url).origin;
  const configuredOrigin = c.env.APP_ORIGIN?.trim() ? new URL(c.env.APP_ORIGIN).origin : requestOrigin;
  if (origin !== requestOrigin && origin !== configuredOrigin) {
    throw new ApiError(403, "Cross-origin mutation rejected");
  }
}
