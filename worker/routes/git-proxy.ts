import type { Context } from "hono";
import { ApiError, getSiteName, requireOwner, validateRepoName } from "../lib/constants";
import type { AppEnv } from "../lib/env";

/**
 * Read-only Git Smart HTTP v2 streaming proxy for `git clone`, `git fetch`, and `git pull`.
 * Intentionally omits all cookies and auth tokens so private repos can never be cloned.
 */
export async function handleGitSmartHttp(c: Context<AppEnv>): Promise<Response> {
  const owner = requireOwner(c.env);
  const routeOwner = c.req.param("owner");
  if (routeOwner && routeOwner.toLowerCase() !== owner.toLowerCase()) {
    return c.text("Not found", 404);
  }

  const rawRepo = c.req.param("repo") ?? "";
  const repo = validateRepoName(rawRepo, true);

  const service = c.req.query("service");
  const pathname = new URL(c.req.url).pathname;

  if (service === "git-receive-pack" || pathname.endsWith("/git-receive-pack")) {
    return c.text(
      `Read-only mirror: pushing is disabled on ${getSiteName(c.env)}. Push directly to https://github.com/${owner}/${repo}.git`,
      403
    );
  }

  const isUploadPack = pathname.endsWith("/git-upload-pack");
  const isInfoRefs = pathname.endsWith("/info/refs");

  if (!isUploadPack && !isInfoRefs) {
    throw new ApiError(404, "Unsupported Git endpoint");
  }

  if (isInfoRefs && service && service !== "git-upload-pack") {
    return c.text("Only git-upload-pack is permitted on this read-only mirror", 403);
  }

  const suffix = isUploadPack
    ? "git-upload-pack"
    : `info/refs${service ? `?service=${encodeURIComponent(service)}` : ""}`;

  const upstreamUrl = `https://github.com/${owner}/${repo}.git/${suffix}`;

  const headers = new Headers();
  for (const key of ["git-protocol", "content-type", "accept", "accept-encoding", "user-agent"]) {
    const val = c.req.header(key);
    if (val) headers.set(key, val);
  }
  if (!headers.has("user-agent")) {
    headers.set("user-agent", "git/2.45.0 (Gitflare)");
  }

  const upstream = await fetch(upstreamUrl, {
    method: c.req.method,
    headers,
    body: c.req.method === "POST" ? c.req.raw.body : undefined,
    redirect: "follow",
  });

  const respHeaders = new Headers();
  for (const key of ["content-type", "cache-control", "pragma", "expires"]) {
    const val = upstream.headers.get(key);
    if (val) respHeaders.set(key, val);
  }
  if (!respHeaders.has("cache-control")) {
    respHeaders.set("cache-control", "no-cache");
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: respHeaders,
  });
}
