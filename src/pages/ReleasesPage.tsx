import { useEffect, useState } from "react";
import { ExternalLink, Tag } from "lucide-react";
import type { ReleaseItem } from "../../shared/types";
import { MarkdownRenderer } from "../components/MarkdownRenderer";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { formatBytes, formatRelativeTime } from "../lib/i18n";
import { useRepoContext } from "./RepoLayout";

export function ReleasesPage() {
  const { repo } = useRepoContext();
  const { lang, t, ssrData } = useApp();
  const ssrKey = repo.name.toLowerCase();
  const initialReleases = ssrData?.releases?.key === ssrKey ? ssrData.releases.data : null;

  const [releases, setReleases] = useState<ReleaseItem[]>(() => initialReleases ?? []);
  const [loading, setLoading] = useState(!initialReleases);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialReleases && releases === initialReleases) return;
    let active = true;
    setLoading(true);
    api
      .getReleases(repo.name)
      .then((res) => {
        if (active) setReleases(res.releases);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load releases");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repo.name]);

  if (error) {
    return (
      <div className="rounded-lg border p-4 text-sm" style={{ borderColor: "var(--signal-closed)", color: "var(--signal-closed)" }}>
        {error}
      </div>
    );
  }
  if (loading) {
    return (
      <div className="py-12 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
        {t("loading")}
      </div>
    );
  }
  if (!releases.length) {
    return (
      <div
        className="rounded-lg border p-10 text-center text-sm"
        style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)", color: "var(--fg-muted)" }}
      >
        {t("noReleases")}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {releases.map((rel, idx) => (
        <article
          key={rel.id}
          className="rounded-lg border overflow-hidden"
          style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
        >
          <div
            className="px-4 py-3 border-b flex items-center justify-between gap-3 flex-wrap"
            style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)" }}
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <span
                className="px-2.5 py-0.5 rounded-full font-mono text-xs font-semibold inline-flex items-center gap-1"
                style={{ background: "var(--signal-open-bg)", color: "var(--signal-open)" }}
              >
                <Tag className="w-3.5 h-3.5" />
                {rel.tagName}
              </span>
              <strong className="text-[15px]">{rel.name}</strong>
              {idx === 0 && !rel.prerelease && (
                <span className="px-2 py-0.5 rounded-full text-[11px] border" style={{ borderColor: "var(--signal-open)", color: "var(--signal-open)" }}>
                  Latest
                </span>
              )}
              {rel.prerelease && (
                <span className="px-2 py-0.5 rounded-full text-[11px] border" style={{ borderColor: "var(--signal-pending)", color: "var(--signal-pending)" }}>
                  Pre-release
                </span>
              )}
            </div>
            <span className="text-xs" style={{ color: "var(--fg-muted)" }}>
              {rel.authorLogin} · {formatRelativeTime(rel.publishedAt, lang)}
            </span>
          </div>

          <div className="p-5">
            {rel.body && <MarkdownRenderer content={rel.body} repoName={repo.name} refName={rel.tagName} />}

            <div className="mt-4 pt-3 border-t" style={{ borderColor: "var(--border-muted)" }}>
              <div className="text-xs font-semibold mb-2" style={{ color: "var(--fg-muted)" }}>
                Assets (GitHub direct download)
              </div>
              <div className="flex flex-col gap-1.5">
                {rel.assets.map((asset) => (
                  <a
                    key={asset.id}
                    href={asset.browserDownloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 rounded-md border flex items-center justify-between text-xs no-underline hover:underline"
                    style={{ borderColor: "var(--border-muted)", color: "var(--fg-default)" }}
                  >
                    <span className="font-mono">{asset.name}</span>
                    <span className="inline-flex items-center gap-2 tabular-nums" style={{ color: "var(--fg-muted)" }}>
                      <span>{formatBytes(asset.size)}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </span>
                  </a>
                ))}
                <a
                  href={rel.zipballUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 rounded-md border flex items-center justify-between text-xs no-underline hover:underline"
                  style={{ borderColor: "var(--border-muted)", color: "var(--fg-default)" }}
                >
                  <span className="font-mono">Source code (zip)</span>
                  <ExternalLink className="w-3.5 h-3.5" style={{ color: "var(--fg-muted)" }} />
                </a>
                <a
                  href={rel.tarballUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 rounded-md border flex items-center justify-between text-xs no-underline hover:underline"
                  style={{ borderColor: "var(--border-muted)", color: "var(--fg-default)" }}
                >
                  <span className="font-mono">Source code (tar.gz)</span>
                  <ExternalLink className="w-3.5 h-3.5" style={{ color: "var(--fg-muted)" }} />
                </a>
              </div>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
