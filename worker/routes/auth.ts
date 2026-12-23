import { Hono } from "hono";
import type { AuthMeResponse } from "../../shared/types";
import { ApiError, GITFLARE_USER_AGENT, getSiteConfig, sanitizeReturnTo } from "../lib/constants";
import type { AppEnv } from "../lib/env";
import {
  clearSessionCookie,
  readAndClearOAuthStateCookie,
  setOAuthStateCookie,
  setSessionCookie,
} from "../lib/session";

const auth = new Hono<AppEnv>();

auth.get("/me", (c) => {
  const session = c.get("session");
  c.header("Cache-Control", "no-store");
  c.header("Vary", "Cookie");
  const body: AuthMeResponse = {
    authenticated: Boolean(session),
    user: session?.user ?? null,
    site: getSiteConfig(c.env),
  };
  return c.json(body);
});

auth.get("/login", async (c) => {
  if (!c.env.GITHUB_APP_CLIENT_ID || !c.env.GITHUB_APP_CLIENT_SECRET || !c.env.SESSION_SECRET) {
    throw new ApiError(503, "GitHub App OAuth is not configured. Visit /_setup for configuration instructions.");
  }
  const returnTo = sanitizeReturnTo(c.req.query("returnTo"));
  const state = crypto.randomUUID();
  await setOAuthStateCookie(c, { state, returnTo });

  const origin = new URL(c.req.url).origin;
  const redirectUri = `${origin}/api/auth/callback`;
  const authUrl = new URL("https://github.com/login/oauth/authorize");
  authUrl.searchParams.set("client_id", c.env.GITHUB_APP_CLIENT_ID);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("state", state);

  return c.redirect(authUrl.toString(), 302);
});

auth.get("/callback", async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state");
  const oauthError = c.req.query("error");

  const saved = await readAndClearOAuthStateCookie(c);
  if (oauthError) {
    return c.redirect(`/?authError=${encodeURIComponent(oauthError)}`, 302);
  }
  if (!code || !state || !saved || saved.state !== state) {
    throw new ApiError(400, "Invalid or expired OAuth state");
  }

  const origin = new URL(c.req.url).origin;
  const redirectUri = `${origin}/api/auth/callback`;

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": GITFLARE_USER_AGENT,
    },
    body: JSON.stringify({
      client_id: c.env.GITHUB_APP_CLIENT_ID,
      client_secret: c.env.GITHUB_APP_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri,
    }),
  });

  if (!tokenRes.ok) {
    throw new ApiError(502, "Failed to exchange GitHub OAuth code");
  }

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!tokenData.access_token || tokenData.error) {
    throw new ApiError(400, tokenData.error_description || tokenData.error || "OAuth exchange failed");
  }

  const userRes = await fetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": GITFLARE_USER_AGENT,
    },
  });

  if (!userRes.ok) {
    throw new ApiError(502, "Failed to fetch GitHub user profile");
  }

  const ghUser = (await userRes.json()) as {
    id: number;
    login: string;
    name: string | null;
    avatar_url: string;
  };

  await setSessionCookie(c, {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token ?? null,
    expiresAt: tokenData.expires_in ? Date.now() + tokenData.expires_in * 1000 : null,
    user: {
      id: ghUser.id,
      login: ghUser.login,
      name: ghUser.name,
      avatarUrl: ghUser.avatar_url,
    },
  });

  return c.redirect(sanitizeReturnTo(saved.returnTo), 302);
});

auth.post("/logout", (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});

export default auth;
