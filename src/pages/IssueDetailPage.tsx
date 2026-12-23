import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { CheckCircle2, CircleDot } from "lucide-react";
import type { IssueDetail, ReactionSummary } from "../../shared/types";
import { MarkdownComposer } from "../components/MarkdownComposer";
import { MarkdownRenderer } from "../components/MarkdownRenderer";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { formatRelativeTime } from "../lib/i18n";
import { useRepoContext } from "./RepoLayout";

const QUICK_REACTIONS: Array<{ key: ReactionSummary["content"]; label: string }> = [
  { key: "+1", label: "+1" },
  { key: "heart", label: "Heart" },
  { key: "rocket", label: "Rocket" },
  { key: "eyes", label: "Eyes" },
];

export function IssueDetailPage() {
  const { repo } = useRepoContext();
  const { number } = useParams();
  const issueNum = Number(number);
  const { user, site, lang, t, toast, ssrData } = useApp();

  const ssrKey = `${repo.name.toLowerCase()}:${issueNum}`;
  const initialIssue = ssrData?.issueDetail?.key === ssrKey ? ssrData.issueDetail.data : null;

  const [issue, setIssue] = useState<IssueDetail | null>(initialIssue);
  const [replyBody, setReplyBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!Number.isInteger(issueNum) || issueNum <= 0) return;
    try {
      setError(null);
      const res = await api.getIssueDetail(repo.name, issueNum);
      setIssue(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load issue");
    }
  }, [repo.name, issueNum]);

  useEffect(() => {
    if (initialIssue && issue === initialIssue) return;
    void load();
  }, [load]);

  async function postComment() {
    if (!user) {
      toast(t("loginRequired"));
      return;
    }
    if (!replyBody.trim()) return;
    setBusy(true);
    try {
      await api.createIssueComment(repo.name, issueNum, replyBody.trim());
      setReplyBody("");
      toast("Comment posted");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to comment");
    } finally {
      setBusy(false);
    }
  }

  async function toggleState() {
    if (!user || !issue) {
      toast(t("loginRequired"));
      return;
    }
    setBusy(true);
    try {
      const next = issue.state === "open" ? "closed" : "open";
      await api.updateIssueState(repo.name, issueNum, next);
      toast(`Issue #${issueNum} marked ${next}`);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update issue state");
    } finally {
      setBusy(false);
    }
  }

  async function toggleReaction(content: ReactionSummary["content"]) {
    if (!user) {
      toast(t("loginRequired"));
      return;
    }
    try {
      await api.toggleIssueReaction(repo.name, issueNum, content);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to toggle reaction");
    }
  }

  if (error) {
    return (
      <div className="rounded-lg border p-4 text-sm" style={{ borderColor: "var(--signal-closed)", color: "var(--signal-closed)" }}>
        {error}
      </div>
    );
  }
  if (!issue) {
    return (
      <div className="py-12 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
        {t("loading")}
      </div>
    );
  }

  const base = `/${encodeURIComponent(repo.name)}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="pb-3.5 border-b" style={{ borderColor: "var(--border-muted)" }}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <h1 className="text-[22px] font-semibold leading-snug m-0">
            {issue.title} <span style={{ color: "var(--fg-muted)", fontWeight: 400 }}>#{issue.number}</span>
          </h1>
          <Link
            to={`${base}/issues`}
            className="h-7 px-3 rounded-md border text-xs inline-flex items-center no-underline"
            style={{ borderColor: "var(--border-default)", color: "var(--fg-default)" }}
          >
            All issues
          </Link>
        </div>
        <div className="flex items-center gap-2.5 mt-2 text-[13px] flex-wrap" style={{ color: "var(--fg-muted)" }}>
          <span
            className="px-2.5 py-0.5 rounded-full text-xs font-medium inline-flex items-center gap-1"
            style={{
              background: issue.state === "open" ? "var(--signal-open-bg)" : "var(--signal-closed-bg)",
              color: issue.state === "open" ? "var(--signal-open)" : "var(--signal-closed)",
            }}
          >
            {issue.state === "open" ? <CircleDot className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            {issue.state === "open" ? t("open") : t("closed")}
          </span>
          <span>
            <strong style={{ color: "var(--fg-default)" }}>{issue.authorLogin}</strong> opened{" "}
            {formatRelativeTime(issue.createdAt, lang)} · {issue.comments.length} comments
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_260px] gap-6 items-start">
        <div className="flex flex-col gap-4 min-w-0">
          <article
            className="rounded-lg border overflow-hidden"
            style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
          >
            <div
              className="px-3.5 py-2 border-b flex items-center justify-between text-xs"
              style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)", color: "var(--fg-muted)" }}
            >
              <div className="flex items-center gap-2">
                {issue.authorAvatarUrl && <img src={issue.authorAvatarUrl} alt={issue.authorLogin} className="w-5 h-5 rounded-full" />}
                <strong style={{ color: "var(--fg-default)" }}>{issue.authorLogin}</strong>
                <span>commented {formatRelativeTime(issue.createdAt, lang)}</span>
              </div>
              {issue.authorAssociation && issue.authorAssociation !== "NONE" && (
                <span className="px-2 py-0.5 rounded-full border text-[11px]" style={{ borderColor: "var(--border-default)" }}>
                  {issue.authorAssociation}
                </span>
              )}
            </div>
            <div className="p-4">
              {issue.body ? (
                <MarkdownRenderer content={issue.body} repoName={repo.name} />
              ) : (
                <span className="text-xs italic" style={{ color: "var(--fg-subtle)" }}>
                  No description provided.
                </span>
              )}
            </div>
            <div className="px-4 pb-3 flex items-center gap-1.5 flex-wrap">
              {QUICK_REACTIONS.map((item) => {
                const stat = issue.reactions.find((r) => r.content === item.key);
                const count = stat?.count ?? 0;
                const active = Boolean(stat?.viewerReacted);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => void toggleReaction(item.key)}
                    className="h-6 px-2.5 rounded-full border text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      background: active ? "var(--accent-primary-bg)" : "var(--bg-surface)",
                      borderColor: active ? "var(--accent-primary)" : "var(--border-default)",
                      color: active ? "var(--accent-primary)" : "var(--fg-muted)",
                    }}
                  >
                    <span>{item.label}</span>
                    {count > 0 && <span className="tabular-nums">{count}</span>}
                  </button>
                );
              })}
            </div>
          </article>

          {issue.comments.map((cm) => (
            <article
              key={cm.id}
              className="rounded-lg border overflow-hidden"
              style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
            >
              <div
                className="px-3.5 py-2 border-b flex items-center justify-between text-xs"
                style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)", color: "var(--fg-muted)" }}
              >
                <div className="flex items-center gap-2">
                  {cm.authorAvatarUrl && <img src={cm.authorAvatarUrl} alt={cm.authorLogin} className="w-5 h-5 rounded-full" />}
                  <strong style={{ color: "var(--fg-default)" }}>{cm.authorLogin}</strong>
                  <span>commented {formatRelativeTime(cm.createdAt, lang)}</span>
                </div>
              </div>
              <div className="p-4">
                <MarkdownRenderer content={cm.body} repoName={repo.name} />
              </div>
            </article>
          ))}

          <MarkdownComposer
            value={replyBody}
            onChange={setReplyBody}
            placeholder="Leave a comment (synced to GitHub)..."
            repoName={repo.name}
            actions={
              <>
                {user && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void toggleState()}
                    className="h-8 px-3 rounded-md border text-[13px] cursor-pointer"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    {issue.state === "open" ? t("closeIssue") : t("reopenIssue")}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || !replyBody.trim()}
                  onClick={() => void postComment()}
                  className="h-8 px-3.5 rounded-md text-[13px] font-medium cursor-pointer disabled:opacity-50"
                  style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
                >
                  {t("comment")}
                </button>
              </>
            }
          />
        </div>

        <aside className="flex flex-col gap-4 text-[13px]">
          <div className="pb-3 border-b" style={{ borderColor: "var(--border-muted)" }}>
            <div className="text-xs font-semibold mb-2" style={{ color: "var(--fg-muted)" }}>
              Labels
            </div>
            <div className="flex flex-wrap gap-1.5">
              {issue.labels.length ? (
                issue.labels.map((lb) => (
                  <span
                    key={lb.name}
                    className="px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                    style={{ color: lb.color, borderColor: lb.color }}
                  >
                    {lb.name}
                  </span>
                ))
              ) : (
                <span style={{ color: "var(--fg-subtle)" }}>None</span>
              )}
            </div>
          </div>
          {site.owner && (
            <div>
              <div className="text-xs font-semibold mb-1.5" style={{ color: "var(--fg-muted)" }}>
                GitHub Sync
              </div>
              <a
                href={`https://github.com/${encodeURIComponent(site.owner)}/${encodeURIComponent(repo.name)}/issues/${issue.number}`}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-xs break-all"
              >
                github.com/{site.owner}/{repo.name}/issues/{issue.number}
              </a>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
