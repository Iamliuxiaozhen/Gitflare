import { useState } from "react";
import { Check, ChevronDown, Code2, Copy } from "lucide-react";
import { useApp } from "../context/AppContext";

export function ClonePopover({ repoName }: { repoName: string }) {
  const { site, origin, t, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [compat, setCompat] = useState(false);
  const [copied, setCopied] = useState(false);

  const ownerSlug = site.owner || "owner";
  const baseOrigin = origin || (typeof window !== "undefined" ? window.location.origin : "");
  const url = compat ? `${baseOrigin}/${ownerSlug}/${repoName}.git` : `${baseOrigin}/${repoName}.git`;
  const cmd = `git clone ${url}`;

  async function copyCmd() {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopied(true);
      toast(t("copied"));
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast(cmd);
    }
  }

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-8 px-3 rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
        style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
      >
        <Code2 className="w-4 h-4" />
        <span>{t("cloneBtn")}</span>
        <ChevronDown className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          className="absolute right-0 top-[calc(100%+6px)] w-[370px] max-w-[calc(100vw-32px)] rounded-lg border p-3.5 z-50 shadow-xl"
          style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[13px] font-semibold">{t("cloneTitle")}</span>
            <span
              className="px-2 py-0.5 text-[11px] rounded-full border"
              style={{ borderColor: "var(--border-default)", color: "var(--fg-muted)" }}
            >
              Read-only
            </span>
          </div>

          <div
            className="flex items-center rounded-md border overflow-hidden"
            style={{ background: "var(--bg-surface)", borderColor: "var(--border-default)" }}
          >
            <input
              type="text"
              readOnly
              value={cmd}
              className="flex-1 bg-transparent border-none px-2.5 py-1.5 font-mono text-xs min-w-0 outline-none"
            />
            <button
              type="button"
              onClick={() => void copyCmd()}
              className="px-2.5 py-1.5 border-l cursor-pointer"
              style={{ borderColor: "var(--border-default)", color: "var(--fg-muted)" }}
              title="Copy"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          <label
            className="flex items-center gap-2 mt-2.5 text-xs cursor-pointer"
            style={{ color: "var(--fg-muted)" }}
          >
            <input
              type="checkbox"
              checked={compat}
              onChange={(e) => setCompat(e.target.checked)}
            />
            <span>
              {t("compatUrl")} (/{ownerSlug}/{repoName}.git)
            </span>
          </label>

          <p className="mt-2.5 mb-0 text-xs leading-relaxed" style={{ color: "var(--fg-subtle)" }}>
            {t("cloneNote")}
          </p>
        </div>
      )}
    </div>
  );
}
