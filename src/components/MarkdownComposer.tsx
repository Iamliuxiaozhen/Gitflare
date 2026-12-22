import React, { useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { MarkdownRenderer } from "./MarkdownRenderer";

export function MarkdownComposer({
  value,
  onChange,
  placeholder,
  repoName,
  minHeight = 120,
  actions,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  repoName?: string;
  minHeight?: number;
  actions: React.ReactNode;
}) {
  const { user, site, t, toast } = useApp();
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadsEnabled = site.features.uploads;

  async function handleFileUpload(file: File) {
    if (!uploadsEnabled) {
      toast(t("uploadDisabledHint"));
      return;
    }
    if (!user) {
      toast(t("loginRequired"));
      return;
    }
    setUploading(true);
    try {
      const res = await api.uploadImageToR2(file);
      const alt = file.name.replace(/[\[\]()]/g, "").slice(0, 60) || "image";
      const snippet = `${value && !value.endsWith("\n") ? "\n" : ""}![${alt}](${res.url})\n`;
      onChange(value + snippet);
      toast(`Uploaded to R2: ${res.url}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void handleFileUpload(file);
          return;
        }
      }
    }
  }

  function handleDrop(e: React.DragEvent<HTMLTextAreaElement>) {
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith("image/")) {
      e.preventDefault();
      void handleFileUpload(file);
    }
  }

  return (
    <div
      className="rounded-lg border overflow-hidden"
      style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
    >
      <div
        className="flex items-center justify-between px-3 pt-1.5 border-b"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)" }}
      >
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTab("write")}
            className="px-3 py-1.5 text-xs font-medium rounded-t-md border border-b-0 cursor-pointer"
            style={{
              background: tab === "write" ? "var(--bg-canvas)" : "transparent",
              borderColor: tab === "write" ? "var(--border-muted)" : "transparent",
              color: tab === "write" ? "var(--fg-default)" : "var(--fg-muted)",
              marginBottom: tab === "write" ? "-1px" : 0,
            }}
          >
            {t("write")}
          </button>
          <button
            type="button"
            onClick={() => setTab("preview")}
            className="px-3 py-1.5 text-xs font-medium rounded-t-md border border-b-0 cursor-pointer"
            style={{
              background: tab === "preview" ? "var(--bg-canvas)" : "transparent",
              borderColor: tab === "preview" ? "var(--border-muted)" : "transparent",
              color: tab === "preview" ? "var(--fg-default)" : "var(--fg-muted)",
              marginBottom: tab === "preview" ? "-1px" : 0,
            }}
          >
            {t("preview")}
          </button>
        </div>
        <span className="font-mono text-[11px] pb-1.5" style={{ color: "var(--fg-subtle)" }}>
          {uploadsEnabled ? "GFM · R2" : "GFM"}
        </span>
      </div>

      <div className="p-3">
        {tab === "write" ? (
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onPaste={handlePaste}
            onDrop={handleDrop}
            placeholder={placeholder}
            style={{
              minHeight,
              background: "var(--bg-canvas)",
              borderColor: "var(--border-default)",
              color: "var(--fg-default)",
            }}
            className="w-full rounded-md border px-3 py-2 text-[13px] leading-relaxed resize-y outline-none"
          />
        ) : (
          <div style={{ minHeight }} className="px-1 py-1">
            {value.trim() ? (
              <MarkdownRenderer content={value} repoName={repoName} />
            ) : (
              <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                Nothing to preview
              </span>
            )}
          </div>
        )}
      </div>

      <div
        className="flex items-center justify-between gap-3 px-3 py-2 border-t flex-wrap"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)" }}
      >
        <div className="flex items-center gap-2 text-xs flex-wrap" style={{ color: "var(--fg-muted)" }}>
          {uploadsEnabled ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFileUpload(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="h-6 px-2 rounded border inline-flex items-center gap-1 text-xs cursor-pointer"
                style={{
                  background: "var(--bg-canvas)",
                  borderColor: "var(--border-default)",
                  color: "var(--fg-default)",
                }}
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                <span>{uploading ? t("uploading") : t("uploadImage")}</span>
              </button>
              <span className="text-[11px]" style={{ color: "var(--fg-subtle)" }}>
                {t("uploadHint")}
              </span>
            </>
          ) : (
            <span className="text-[11px]" style={{ color: "var(--fg-subtle)" }}>
              {t("uploadDisabledHint")}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">{actions}</div>
      </div>
    </div>
  );
}
