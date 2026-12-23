import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { SessionUser, SiteConfig } from "../../shared/types";
import { api } from "../lib/api";
import { type I18nKey, type Lang, translate } from "../lib/i18n";

export type ThemeMode = "dark" | "light";

const DEFAULT_SITE_CONFIG: SiteConfig = {
  owner: "",
  siteName: "Gitflare",
  r2PublicOrigin: "",
  configured: false,
  features: {
    oauth: false,
    uploads: false,
    publicReadToken: false,
  },
};

interface ToastItem {
  id: number;
  message: string;
}

interface AppContextValue {
  user: SessionUser | null;
  site: SiteConfig;
  origin: string;
  authLoading: boolean;
  refreshAuth: () => Promise<void>;
  signIn: (returnTo?: string) => void;
  signOut: () => Promise<void>;
  theme: ThemeMode;
  toggleTheme: () => void;
  lang: Lang;
  toggleLang: () => void;
  t: (key: I18nKey) => string;
  toast: (message: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem("forge_theme");
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // ignore
  }
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function getInitialLang(): Lang {
  try {
    const saved = localStorage.getItem("forge_lang");
    if (saved === "zh" || saved === "en") return saved;
  } catch {
    // ignore
  }
  return "zh";
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [site, setSite] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [authLoading, setAuthLoading] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("forge_theme", theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    try {
      localStorage.setItem("forge_lang", lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const toast = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3000);
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await api.getAuthMe();
      setUser(res.user);
      if (res.site) setSite(res.site);
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const signIn = useCallback(
    (returnTo?: string) => {
      if (!site.features.oauth) {
        toast(translate(lang, "oauthNotConfigured"));
        return;
      }
      const target = returnTo || `${window.location.pathname}${window.location.search}`;
      window.location.href = `/api/auth/login?returnTo=${encodeURIComponent(target)}`;
    },
    [lang, site.features.oauth, toast]
  );

  const signOut = useCallback(async () => {
    try {
      await api.logout();
      setUser(null);
      toast(lang === "zh" ? "已退出登录" : "Signed out");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Logout failed");
    }
  }, [lang, toast]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const toggleLang = useCallback(() => {
    setLang((prev) => (prev === "zh" ? "en" : "zh"));
  }, []);

  const t = useCallback((key: I18nKey) => translate(lang, key), [lang]);

  return (
    <AppContext.Provider
      value={{ user, site, origin, authLoading, refreshAuth, signIn, signOut, theme, toggleTheme, lang, toggleLang, t, toast }}
    >
      {children}
      <div
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            className="px-3.5 py-2 rounded-md text-[13px] font-medium shadow-lg"
            style={{ background: "var(--fg-default)", color: "var(--bg-canvas)" }}
          >
            {item.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
