import { useEffect, useState } from "react";
import { Link } from "react-router";
import { GitMerge, GitPullRequest, GitPullRequestClosed, MessageSquare } from "lucide-react";
import type { PullSummary } from "../../shared/types";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { formatRelativeTime } from "../lib/i18n";
import { useRepoContext } from "./RepoLayout";

export function PullsListPage() {
  const { repo } = useRepoContext();
  const { lang, t, ssrData } = useApp();

  const [stateFilter, setStateFilter] = useState<"open" | "closed">("open");
  const ssrKey = `${repo.name.toLowerCase()}:${stateFilter}`;
  const initialPulls = ssrData?.pulls?.key === ssrKey ? ssrData.pulls.data : null;

  const [pulls, setPulls] = useState<PullSummary[]>(() => initialPulls ?? []);
  const [loading, setLoading] = useState(!initialPulls);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialPulls && pulls === initialPulls) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getPulls(repo.name, stateFilter)
      .then((res) => {
        if (active) setPulls(res.pulls);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load pull requests");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repo.name, stateFilter]);

  const base = `/${encodeURIComponent(repo.name)}`;

  return (
    <div
      className="rounded-lg border overflow-hidden"
      style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
    >
      <div
        className="px-4 py-2.5 border-b flex items-center gap-4 text-[13px]"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)" }}
      >
        <button
          type="button"
          onClick={() => setStateFilter("open")}
          className="inline-flex items-center gap-1.5 cursor-pointer"
          style={{
            color: stateFilter === "open" ? "var(--fg-default)" : "var(--fg-muted)",
            fontWeight: stateFilter === "open" ? 600 : 400,
          }}
        >
          <GitPullRequest className="w-4 h-4" />
          <span>{t("open")}</span>
        </button>
        <button
          type="button"
          onClick={() => setStateFilter("closed")}
          className="inline-flex items-center gap-1.5 cursor-pointer"
          style={{
            color: stateFilter === "closed" ? "var(--fg-default)" : "var(--fg-muted)",
            fontWeight: stateFilter === "closed" ? 600 : 400,
          }}
        >
          <GitMerge className="w-4 h-4" />
          <span>{t("closed")}</span>
        </button>
      </div>

      {error ? (
        <div className="p-6 text-sm" style={{ color: "var(--signal-closed)" }}>
          {error}
        </div>
      ) : loading ? (
        <div className="p-10 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
          {t("loading")}
        </div>
      ) : pulls.length === 0 ? (
        <div className="p-10 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
          {t("noPulls")}
        </div>
      ) : (
        pulls.map((pr) => (
          <div
            key={pr.number}
            className="px-4 py-3 border-b last:border-b-0 flex items-start justify-between gap-3"
            style={{ borderColor: "var(--border-muted)" }}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className="mt-0.5 shrink-0"
                style={{
                  color:
                    pr.state === "merged"
                      ? "var(--signal-merged)"
                      : pr.state === "closed"
                      ? "var(--signal-closed)"
                      : "var(--signal-open)",
                }}
              >
                {pr.state === "merged" ? (
                  <GitMerge className="w-4 h-4" />
                ) : pr.state === "closed" ? (
                  <GitPullRequestClosed className="w-4 h-4" />
                ) : (
                  <GitPullRequest className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Link
                    to={`${base}/pull/${pr.number}`}
                    className="font-semibold text-sm no-underline hover:underline"
                    style={{ color: "var(--fg-default)" }}
                  >
                    {pr.title}
                  </Link>
                  {pr.draft && (
                    <span className="px-2 py-0.5 rounded-full border text-[11px]" style={{ borderColor: "var(--border-default)", color: "var(--fg-muted)" }}>
                      Draft
                    </span>
                  )}
                  {pr.labels.map((lb) => (
                    <span
                      key={lb.name}
                      className="px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                      style={{ color: lb.color, borderColor: lb.color }}
                    >
                      {lb.name}
                    </span>
                  ))}
                </div>
                <div className="text-xs mt-1" style={{ color: "var(--fg-muted)" }}>
                  #{pr.number} opened {formatRelativeTime(pr.createdAt, lang)} by {pr.authorLogin} ·{" "}
                  <span className="font-mono">
                    {pr.baseRef} ← {pr.headRef}
                  </span>
                </div>
              </div>
            </div>
            <div className="inline-flex items-center gap-1 text-xs shrink-0" style={{ color: "var(--fg-muted)" }}>
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="tabular-nums">{pr.commentsCount}</span>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
