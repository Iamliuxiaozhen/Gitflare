import React from "react";
import { Link, useLocation } from "react-router";
import { Globe, Lock, LogOut, Moon, Sun } from "lucide-react";
import { useApp } from "../context/AppContext";

export function BrandMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="4.5" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="8.5" cy="7.5" r="1.8" fill="currentColor" />
      <circle cx="8.5" cy="16.5" r="1.8" fill="currentColor" />
      <circle cx="15.5" cy="10.5" r="1.8" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M8.5 9.3V14.7M8.5 14.5C8.5 12.2 10.5 10.5 13.7 10.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Layout({
  repoName,
  children,
}: {
  repoName?: string;
  children: React.ReactNode;
}) {
  const { user, site, authLoading, signIn, signOut, theme, toggleTheme, lang, toggleLang, t } = useApp();
  const location = useLocation();
  const owner = site.owner;

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--bg-canvas)", color: "var(--fg-default)" }}>
      <header
        className="sticky top-0 z-40 border-b"
        style={{ background: "var(--bg-header)", borderColor: "var(--border-default)" }}
      >
        <div className="max-w-[1280px] mx-auto px-5 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-1.5 py-1 rounded-md font-mono text-[13px] font-semibold no-underline hover:no-underline transition-colors"
              style={{ color: "var(--fg-default)" }}
            >
              <BrandMark />
              <span className="hidden sm:inline">{site.siteName}</span>
            </Link>
            {owner && (
              <>
                <span style={{ color: "var(--fg-subtle)" }}>/</span>
                <Link
                  to={`/${encodeURIComponent(owner)}`}
                  className="px-1.5 py-0.5 rounded text-sm no-underline hover:underline truncate"
                  style={{ color: "var(--fg-default)" }}
                >
                  @{owner}
                </Link>
              </>
            )}
            {repoName && (
              <>
                <span style={{ color: "var(--fg-subtle)" }}>/</span>
                <Link
                  to={`/${encodeURIComponent(repoName)}`}
                  className="px-1.5 py-0.5 rounded text-sm font-semibold no-underline hover:underline truncate"
                  style={{ color: "var(--fg-default)" }}
                >
                  {repoName}
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                background: "var(--bg-surface)",
                borderColor: "var(--border-default)",
                color: "var(--fg-muted)",
              }}
              title="Switch language"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === "zh" ? "中文" : "EN"}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="h-7 w-7 rounded-md border inline-flex items-center justify-center cursor-pointer transition-colors"
              style={{
                background: "var(--bg-surface)",
                borderColor: "var(--border-default)",
                color: "var(--fg-muted)",
              }}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {authLoading ? (
              <div
                className="h-7 w-24 rounded-md border animate-pulse"
                style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)" }}
              />
            ) : user ? (
              <div className="flex items-center gap-1.5">
                <div
                  className="h-7 px-2 rounded-md border inline-flex items-center gap-1.5 text-xs font-medium"
                  style={{
                    background: "var(--bg-surface)",
                    borderColor: "var(--border-default)",
                    color: "var(--fg-default)",
                  }}
                >
                  <img
                    src={user.avatarUrl}
                    alt={user.login}
                    className="w-4 h-4 rounded-full"
                    loading="lazy"
                  />
                  <span className="hidden sm:inline">@{user.login}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="h-7 px-2 rounded-md border inline-flex items-center gap-1 text-xs cursor-pointer"
                  style={{
                    background: "var(--bg-surface)",
                    borderColor: "var(--border-default)",
                    color: "var(--fg-muted)",
                  }}
                  title={t("signOut")}
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => signIn(`${location.pathname}${location.search}`)}
                className="h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{t("signIn")}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {!authLoading && !user && site.configured && (
        <div
          className="border-b px-5 py-1.5 text-center text-xs"
          style={{
            background: "var(--bg-surface)",
            borderColor: "var(--border-muted)",
            color: "var(--fg-muted)",
          }}
        >
          {t("visitorBanner")}
        </div>
      )}

      <div className="flex-1">{children}</div>

      <footer
        className="border-t px-5 py-5 mt-10 text-xs"
        style={{ borderColor: "var(--border-muted)", color: "var(--fg-subtle)" }}
      >
        <div className="max-w-[1280px] mx-auto flex items-center justify-between gap-3 flex-wrap">
          <span>
            {site.siteName}
            {owner ? ` · Public repositories of @${owner}` : ""}
            {" · Powered by Cloudflare Workers & GitHub API"}
          </span>
          <div className="flex items-center gap-3 flex-wrap">
            <span>Read-only git clone · Synced with github.com</span>
            <Link to="/_setup" className="no-underline hover:underline" style={{ color: "var(--fg-muted)" }}>
              {t("setupGuide")}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
