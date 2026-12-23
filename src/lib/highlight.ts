import { createHighlighterCore, type HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

type SupportedLang =
  | "typescript"
  | "tsx"
  | "javascript"
  | "jsx"
  | "json"
  | "jsonc"
  | "markdown"
  | "css"
  | "html"
  | "xml"
  | "python"
  | "rust"
  | "go"
  | "c"
  | "cpp"
  | "bash"
  | "yaml"
  | "toml"
  | "sql"
  | "dockerfile";

const EXT_TO_LANG: Record<string, SupportedLang> = {
  ts: "typescript",
  tsx: "tsx",
  js: "javascript",
  jsx: "jsx",
  mjs: "javascript",
  cjs: "javascript",
  json: "json",
  jsonc: "jsonc",
  md: "markdown",
  css: "css",
  html: "html",
  xml: "xml",
  svg: "xml",
  py: "python",
  rs: "rust",
  go: "go",
  c: "c",
  h: "c",
  cpp: "cpp",
  hpp: "cpp",
  cc: "cpp",
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  yml: "yaml",
  yaml: "yaml",
  toml: "toml",
  sql: "sql",
  dockerfile: "dockerfile",
};

const LANG_LOADERS: Record<SupportedLang, () => Promise<{ default: unknown }>> = {
  typescript: () => import("shiki/langs/typescript.mjs"),
  tsx: () => import("shiki/langs/tsx.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  jsx: () => import("shiki/langs/jsx.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  jsonc: () => import("shiki/langs/jsonc.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  xml: () => import("shiki/langs/xml.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  rust: () => import("shiki/langs/rust.mjs"),
  go: () => import("shiki/langs/go.mjs"),
  c: () => import("shiki/langs/c.mjs"),
  cpp: () => import("shiki/langs/cpp.mjs"),
  bash: () => import("shiki/langs/bash.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  dockerfile: () => import("shiki/langs/dockerfile.mjs"),
};

let highlighterPromise: Promise<HighlighterCore> | null = null;
const loadedLangs = new Set<string>();

export function detectLanguageFromPath(filePath: string): SupportedLang | "text" {
  const lower = filePath.toLowerCase();
  const base = lower.split("/").pop() || "";
  if (base === "dockerfile") return "dockerfile";
  const ext = base.includes(".") ? base.split(".").pop() || "" : "";
  return EXT_TO_LANG[ext] || "text";
}

async function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = Promise.all([
      import("shiki/themes/github-dark-default.mjs"),
      import("shiki/themes/github-light-default.mjs"),
    ]).then(([darkTheme, lightTheme]) =>
      createHighlighterCore({
        themes: [darkTheme.default, lightTheme.default],
        langs: [],
        engine: createJavaScriptRegexEngine({ forgiving: true }),
      })
    );
  }
  return highlighterPromise;
}

export async function highlightCodeLines(
  code: string,
  filePath: string,
  theme: "dark" | "light"
): Promise<string[] | null> {
  const lang = detectLanguageFromPath(filePath);
  if (lang === "text") return null;

  try {
    const hl = await getHighlighter();
    if (!loadedLangs.has(lang)) {
      const mod = await LANG_LOADERS[lang]();
      await hl.loadLanguage(mod.default as never);
      loadedLangs.add(lang);
    }
    const shikiTheme = theme === "dark" ? "github-dark-default" : "github-light-default";
    const tokens = hl.codeToTokensBase(code, { lang, theme: shikiTheme });
    return tokens.map((line) =>
      line
        .map((tok) => {
          const escaped = tok.content
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
          return tok.color ? `<span style="color:${tok.color}">${escaped}</span>` : escaped;
        })
        .join("")
    );
  } catch {
    return null;
  }
}
