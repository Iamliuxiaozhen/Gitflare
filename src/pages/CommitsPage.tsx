import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import type { CommitSummary } from "../../shared/types";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { formatRelativeTime } from "../lib/i18n";
import { useRepoContext } from "./RepoLayout";

export function CommitsPage() {
  const { repo } = useRepoContext();
  const { ref: refParam } = useParams();
  const ref = refParam || repo.defaultBranch || "main";
  const { lang, t, ssrData } = useApp();

  const [page, setPage] = useState(1);
  const ssrKey = `${repo.name.toLowerCase()}:${ref}:${page}`;
  const initialCommits = ssrData?.commits?.key === ssrKey ? ssrData.commits.data : null;

  const [commits, setCommits] = useState<CommitSummary[]>(() => initialCommits ?? []);
  const [loading, setLoading] = useState(!initialCommits);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialCommits && commits === initialCommits) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getCommits(repo.name, ref, page)
      .then((res) => {
        if (active) setCommits(res.commits);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load commits");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repo.name, ref, page]);

  const base = `/${encodeURIComponent(repo.name)}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold m-0">
          {t("commits")} · <span className="font-mono text-sm">{ref}</span>
        </h2>
        <Link to={`${base}/tree/${encodeURIComponent(ref)}`} className="text-xs no-underline hover:underline">
          ← {t("code")}
        </Link>
      </div>

      {error ? (
        <div className="rounded-lg border p-4 text-sm" style={{ borderColor: "var(--signal-closed)", color: "var(--signal-closed)" }}>
          {error}
        </div>
      ) : loading ? (
        <div className="py-12 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
          {t("loading")}
        </div>
      ) : (
        <div
          className="rounded-lg border overflow-hidden"
          style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
        >
          {commits.map((c) => (
            <div
              key={c.sha}
              className="px-4 py-3 border-b last:border-b-0 flex items-center justify-between gap-4"
              style={{ borderColor: "var(--border-muted)" }}
            >
              <div className="min-w-0">
                <Link
                  to={`${base}/commit/${c.sha}`}
                  className="font-semibold text-sm no-underline hover:underline block truncate"
                  style={{ color: "var(--fg-default)" }}
                >
                  {c.message}
                </Link>
                <div className="text-xs mt-1 flex items-center gap-2" style={{ color: "var(--fg-muted)" }}>
                  {c.authorAvatarUrl && <img src={c.authorAvatarUrl} alt={c.authorName} className="w-4 h-4 rounded-full" />}
                  <span>{c.authorLogin || c.authorName}</span>
                  <span>·</span>
                  <span>{formatRelativeTime(c.date, lang)}</span>
                </div>
              </div>
              <Link
                to={`${base}/commit/${c.sha}`}
                className="px-2.5 py-1 rounded-md border font-mono text-xs no-underline shrink-0"
                style={{
                  background: "var(--bg-surface)",
                  borderColor: "var(--border-default)",
                  color: "var(--fg-default)",
                }}
              >
                {c.shortSha}
              </Link>
            </div>
          ))}
        </div>
      )}

      <div className="flex justify-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          className="h-8 px-3 rounded-md border text-xs cursor-pointer disabled:opacity-40"
          style={{ borderColor: "var(--border-default)" }}
        >
          Previous
        </button>
        <button
          type="button"
          disabled={commits.length < 30}
          onClick={() => setPage((p) => p + 1)}
          className="h-8 px-3 rounded-md border text-xs cursor-pointer disabled:opacity-40"
          style={{ borderColor: "var(--border-default)" }}
        >
          Next
        </button>
      </div>
    </div>
  );
}
