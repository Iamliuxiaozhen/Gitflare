import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { CheckCircle2, CircleDot, MessageSquare } from "lucide-react";
import type { IssueSummary } from "../../shared/types";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { formatRelativeTime } from "../lib/i18n";
import { useRepoContext } from "./RepoLayout";

export function IssuesListPage() {
  const { repo } = useRepoContext();
  const { user, lang, t, toast, ssrData } = useApp();

  const [stateFilter, setStateFilter] = useState<"open" | "closed">("open");
  const ssrKey = `${repo.name.toLowerCase()}:${stateFilter}`;
  const initialIssues = ssrData?.issues?.key === ssrKey ? ssrData.issues.data : null;

  const [search, setSearch] = useState("");
  const [issues, setIssues] = useState<IssueSummary[]>(() => initialIssues ?? []);
  const [loading, setLoading] = useState(!initialIssues);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialIssues && issues === initialIssues) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getIssues(repo.name, stateFilter)
      .then((res) => {
        if (active) setIssues(res.issues);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load issues");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repo.name, stateFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return issues;
    return issues.filter(
      (i) => i.title.toLowerCase().includes(q) || String(i.number).includes(q) || i.authorLogin.toLowerCase().includes(q)
    );
  }, [issues, search]);

  const base = `/${encodeURIComponent(repo.name)}`;

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center gap-2 flex-wrap">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter issues by title, #number, or author..."
          className="h-8 px-2.5 rounded-md border text-[13px] flex-1 min-w-[200px] outline-none"
          style={{
            background: "var(--bg-canvas)",
            borderColor: "var(--border-default)",
            color: "var(--fg-default)",
          }}
        />
        {user ? (
          <Link
            to={`${base}/issues/new`}
            className="h-8 px-3 rounded-md text-[13px] font-medium inline-flex items-center no-underline"
            style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
          >
            {t("newIssue")}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => toast(t("loginRequired"))}
            className="h-8 px-3 rounded-md text-[13px] font-medium inline-flex items-center cursor-pointer"
            style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
          >
            {t("newIssue")}
          </button>
        )}
      </div>

      {error ? (
        <div className="rounded-lg border p-4 text-sm" style={{ borderColor: "var(--signal-closed)", color: "var(--signal-closed)" }}>
          {error}
        </div>
      ) : (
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
              <CircleDot className="w-4 h-4" />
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
              <CheckCircle2 className="w-4 h-4" />
              <span>{t("closed")}</span>
            </button>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
              {t("loading")}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
              {t("noIssues")}
            </div>
          ) : (
            filtered.map((iss) => (
              <div
                key={iss.number}
                className="px-4 py-3 border-b last:border-b-0 flex items-start justify-between gap-3"
                style={{ borderColor: "var(--border-muted)" }}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className="mt-0.5 shrink-0"
                    style={{ color: iss.state === "open" ? "var(--signal-open)" : "var(--signal-closed)" }}
                  >
                    {iss.state === "open" ? <CircleDot className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Link
                        to={`${base}/issues/${iss.number}`}
                        className="font-semibold text-sm no-underline hover:underline"
                        style={{ color: "var(--fg-default)" }}
                      >
                        {iss.title}
                      </Link>
                      {iss.labels.map((lb) => (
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
                      #{iss.number} opened {formatRelativeTime(iss.createdAt, lang)} by {iss.authorLogin}
                    </div>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 text-xs shrink-0" style={{ color: "var(--fg-muted)" }}>
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{iss.commentsCount}</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
