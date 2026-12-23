import type { Context } from "hono";
import type { SessionUser } from "../../shared/types";
import { ApiError, GITFLARE_USER_AGENT } from "./constants";
import type { AppEnv } from "./env";

export interface SessionData {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number | null; // epoch ms
  user: SessionUser;
}

const SESSION_COOKIE_NAME = "forge_session";
const OAUTH_STATE_COOKIE_NAME = "forge_oauth_state";
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  const encoded = new TextEncoder().encode(secret);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptJson<T>(payload: T, secret: string): Promise<string> {
  const key = await deriveAesKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext));
  const combined = new Uint8Array(iv.length + ciphertext.length);
  combined.set(iv, 0);
  combined.set(ciphertext, iv.length);
  return toBase64Url(combined);
}

export async function decryptJson<T>(token: string, secret: string): Promise<T | null> {
  try {
    const combined = fromBase64Url(token);
    if (combined.length < 13) return null;
    const iv = combined.subarray(0, 12);
    const ciphertext = combined.subarray(12);
    const key = await deriveAesKey(secret);
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    return JSON.parse(new TextDecoder().decode(plaintext)) as T;
  } catch {
    return null;
  }
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function buildCookieString(name: string, value: string, maxAgeSec: number, isHttps: boolean): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

function isHttpsRequest(c: Context<AppEnv>): boolean {
  return new URL(c.req.url).protocol === "https:";
}

export async function setSessionCookie(c: Context<AppEnv>, session: SessionData): Promise<void> {
  if (!c.env.SESSION_SECRET) {
    throw new ApiError(503, "SESSION_SECRET is not configured");
  }
  const encrypted = await encryptJson(session, c.env.SESSION_SECRET);
  const maxAge = 60 * 60 * 24 * 30; // 30 days (tokens inside refresh automatically)
  c.header("Set-Cookie", buildCookieString(SESSION_COOKIE_NAME, encrypted, maxAge, isHttpsRequest(c)), { append: true });
}

export function clearSessionCookie(c: Context<AppEnv>): void {
  c.header("Set-Cookie", buildCookieString(SESSION_COOKIE_NAME, "", 0, isHttpsRequest(c)), { append: true });
}

export async function setOAuthStateCookie(
  c: Context<AppEnv>,
  data: { state: string; returnTo: string }
): Promise<void> {
  if (!c.env.SESSION_SECRET) {
    throw new ApiError(503, "SESSION_SECRET is not configured");
  }
  const encrypted = await encryptJson(data, c.env.SESSION_SECRET);
  c.header("Set-Cookie", buildCookieString(OAUTH_STATE_COOKIE_NAME, encrypted, 600, isHttpsRequest(c)), { append: true });
}

export async function readAndClearOAuthStateCookie(
  c: Context<AppEnv>
): Promise<{ state: string; returnTo: string } | null> {
  const cookies = parseCookieHeader(c.req.header("cookie"));
  const raw = cookies[OAUTH_STATE_COOKIE_NAME];
  c.header("Set-Cookie", buildCookieString(OAUTH_STATE_COOKIE_NAME, "", 0, isHttpsRequest(c)), { append: true });
  if (!raw || !c.env.SESSION_SECRET) return null;
  return decryptJson<{ state: string; returnTo: string }>(raw, c.env.SESSION_SECRET);
}

async function refreshGitHubUserToken(
  c: Context<AppEnv>,
  session: SessionData
): Promise<SessionData | null> {
  if (!session.refreshToken || !c.env.GITHUB_APP_CLIENT_ID || !c.env.GITHUB_APP_CLIENT_SECRET) {
    return null;
  }
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": GITFLARE_USER_AGENT,
    },
    body: JSON.stringify({
      client_id: c.env.GITHUB_APP_CLIENT_ID,
      client_secret: c.env.GITHUB_APP_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: session.refreshToken,
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!data.access_token || data.error) return null;
  return {
    ...session,
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? session.refreshToken,
    expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : null,
  };
}

export async function resolveSession(c: Context<AppEnv>): Promise<SessionData | null> {
  if (!c.env.SESSION_SECRET) return null;
  const cookies = parseCookieHeader(c.req.header("cookie"));
  const raw = cookies[SESSION_COOKIE_NAME];
  if (!raw) return null;

  const session = await decryptJson<SessionData>(raw, c.env.SESSION_SECRET);
  if (!session) {
    clearSessionCookie(c);
    return null;
  }

  if (session.expiresAt && Date.now() >= session.expiresAt - REFRESH_MARGIN_MS) {
    const refreshed = await refreshGitHubUserToken(c, session);
    if (!refreshed) {
      clearSessionCookie(c);
      return null;
    }
    await setSessionCookie(c, refreshed);
    return refreshed;
  }

  return session;
}
