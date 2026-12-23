import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  ChevronDown,
  FileDiff,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  MessageSquare,
} from "lucide-react";
import type { CommitFileChange, PullDetail } from "../../shared/types";
import { DiffViewer } from "../components/DiffViewer";
import { MarkdownComposer } from "../components/MarkdownComposer";
import { MarkdownRenderer } from "../components/MarkdownRenderer";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { formatRelativeTime } from "../lib/i18n";
import { useRepoContext } from "./RepoLayout";

export function PullDetailPage({
  initialTab = "conversation",
}: {
  initialTab?: "conversation" | "commits" | "files";
}) {
  const { repo } = useRepoContext();
  const { number } = useParams();
  const prNum = Number(number);
  const navigate = useNavigate();
  const { user, lang, t, toast, ssrData } = useApp();

  const ssrKey = `${repo.name.toLowerCase()}:${prNum}`;
  const initialPull = ssrData?.pullDetail?.key === ssrKey ? ssrData.pullDetail.data : null;
  const initialFiles = ssrData?.pullFiles?.key === ssrKey ? ssrData.pullFiles.data : null;

  const [pr, setPr] = useState<PullDetail | null>(initialPull);
  const [files, setFiles] = useState<CommitFileChange[] | null>(initialFiles);
  const [diffMode, setDiffMode] = useState<"unified" | "split">("unified");
  const [commentBody, setCommentBody] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewSummary, setReviewSummary] = useState("");
  const [reviewEvent, setReviewEvent] = useState<"COMMENT" | "APPROVE" | "REQUEST_CHANGES">("COMMENT");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPull = useCallback(async () => {
    if (!Number.isInteger(prNum) || prNum <= 0) return;
    try {
      setError(null);
      const data = await api.getPullDetail(repo.name, prNum);
      setPr(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load pull request");
    }
  }, [repo.name, prNum]);

  useEffect(() => {
    if (initialPull && pr === initialPull) return;
    void loadPull();
  }, [loadPull]);

  useEffect(() => {
    if (initialTab !== "files" || files !== null || !Number.isInteger(prNum)) return;
    let active = true;
    api
      .getPullFiles(repo.name, prNum)
      .then((res) => {
        if (active) setFiles(res.files);
      })
      .catch((err) => {
        if (active) toast(err instanceof Error ? err.message : "Failed to load diff files");
      });
    return () => {
      active = false;
    };
  }, [initialTab, files, repo.name, prNum, toast]);

  async function postGeneralComment() {
    if (!user) {
      toast(t("loginRequired"));
      return;
    }
    if (!commentBody.trim()) return;
    setBusy(true);
    try {
      await api.createIssueComment(repo.name, prNum, commentBody.trim());
      setCommentBody("");
      toast("Comment posted");
      await loadPull();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to post comment");
    } finally {
      setBusy(false);
    }
  }

  async function submitReview() {
    if (!user || !pr) {
      toast(t("loginRequired"));
      return;
    }
    setBusy(true);
    try {
      await api.submitPullReview(repo.name, pr.number, {
        pullRequestId: pr.nodeId,
        pendingReviewId: pr.pendingReviewId,
        event: reviewEvent,
        body: reviewSummary,
      });
      setReviewSummary("");
      setReviewOpen(false);
      toast(`Review submitted (${reviewEvent})`);
      await loadPull();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to submit review");
    } finally {
      setBusy(false);
    }
  }

  async function discardPending() {
    if (!user || !pr?.pendingReviewId) return;
    setBusy(true);
    try {
      await api.discardPendingReview(repo.name, pr.number, pr.pendingReviewId);
      setReviewOpen(false);
      toast("Pending review discarded");
      await loadPull();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to discard pending review");
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <div className="rounded-lg border p-4 text-sm" style={{ borderColor: "var(--signal-closed)", color: "var(--signal-closed)" }}>
        {error}
      </div>
    );
  }
  if (!pr) {
    return (
      <div className="py-12 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
        {t("loading")}
      </div>
    );
  }

  const base = `/${encodeURIComponent(repo.name)}/pull/${pr.number}`;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[22px] font-semibold leading-snug m-0">
          {pr.title} <span style={{ color: "var(--fg-muted)", fontWeight: 400 }}>#{pr.number}</span>
        </h1>
        <div className="flex items-center gap-2 mt-2 text-[13px] flex-wrap" style={{ color: "var(--fg-muted)" }}>
          <span
            className="px-2.5 py-0.5 rounded-full text-xs font-medium inline-flex items-center gap-1"
            style={{
              background:
                pr.state === "merged"
                  ? "var(--signal-merged-bg)"
                  : pr.state === "closed"
                  ? "var(--signal-closed-bg)"
                  : "var(--signal-open-bg)",
              color:
                pr.state === "merged"
                  ? "var(--signal-merged)"
                  : pr.state === "closed"
                  ? "var(--signal-closed)"
                  : "var(--signal-open)",
            }}
          >
            {pr.state === "merged" ? (
              <GitMerge className="w-3.5 h-3.5" />
            ) : pr.state === "closed" ? (
              <GitPullRequestClosed className="w-3.5 h-3.5" />
            ) : (
              <GitPullRequest className="w-3.5 h-3.5" />
            )}
            {pr.state === "merged" ? t("merged") : pr.state === "closed" ? t("closed") : t("open")}
          </span>
          <span>
            <strong style={{ color: "var(--fg-default)" }}>{pr.authorLogin}</strong> wants to merge {pr.commitsCount} commits into{" "}
            <code className="px-1.5 py-0.5 rounded text-xs" style={{ background: "var(--bg-surface-2)" }}>
              {pr.baseRef}
            </code>{" "}
            from{" "}
            <code className="px-1.5 py-0.5 rounded text-xs" style={{ background: "var(--bg-surface-2)" }}>
              {pr.headRef}
            </code>
          </span>
        </div>
      </div>

      <div
        className="flex items-center justify-between gap-3 border-b flex-wrap"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {[
            { id: "conversation", label: t("conversation"), to: base, count: pr.timeline.length, icon: <MessageSquare className="w-4 h-4" /> },
            { id: "commits", label: t("commits"), to: `${base}/commits`, count: pr.commitsCount, icon: <GitCommitHorizontal className="w-4 h-4" /> },
            { id: "files", label: t("filesChanged"), to: `${base}/files`, count: pr.changedFiles, icon: <FileDiff className="w-4 h-4" /> },
          ].map((tab) => {
            const active = initialTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.to)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] border-b-2 cursor-pointer whitespace-nowrap"
                style={{
                  color: active ? "var(--fg-default)" : "var(--fg-muted)",
                  fontWeight: active ? 600 : 500,
                  borderBottomColor: active ? "var(--accent-primary)" : "transparent",
                }}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span
                  className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums"
                  style={{ background: "var(--bg-surface-2)", color: "var(--fg-muted)" }}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 pb-2 flex-wrap">
          <span className="font-mono text-xs tabular-nums">
            <span style={{ color: "var(--diff-add-fg)" }}>+{pr.additions}</span>{" "}
            <span style={{ color: "var(--diff-del-fg)" }}>-{pr.deletions}</span>
          </span>

          {initialTab === "files" && (
            <>
              <div
                className="inline-flex rounded-md border p-0.5 text-xs"
                style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)" }}
              >
                <button
                  type="button"
                  onClick={() => setDiffMode("unified")}
                  className="px-2.5 py-1 rounded cursor-pointer"
                  style={{
                    background: diffMode === "unified" ? "var(--bg-canvas)" : "transparent",
                    color: diffMode === "unified" ? "var(--fg-default)" : "var(--fg-muted)",
                  }}
                >
                  {t("unified")}
                </button>
                <button
                  type="button"
                  onClick={() => setDiffMode("split")}
                  className="px-2.5 py-1 rounded cursor-pointer"
                  style={{
                    background: diffMode === "split" ? "var(--bg-canvas)" : "transparent",
                    color: diffMode === "split" ? "var(--fg-default)" : "var(--fg-muted)",
                  }}
                >
                  {t("split")}
                </button>
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      toast(t("loginRequired"));
                      return;
                    }
                    setReviewOpen((v) => !v);
                  }}
                  className="h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
                >
                  <span>{t("finishReview")}</span>
                  {pr.pendingCommentsCount > 0 && (
                    <span
                      className="px-1.5 py-0.2 rounded-full text-[11px] font-semibold tabular-nums"
                      style={{ background: "rgba(0,0,0,0.22)" }}
                    >
                      {pr.pendingCommentsCount}
                    </span>
                  )}
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {reviewOpen && (
                  <div
                    className="absolute right-0 top-[calc(100%+6px)] w-[430px] max-w-[calc(100vw-32px)] rounded-lg border p-3.5 z-50 shadow-xl"
                    style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-[13px] font-semibold">{t("finishReview")}</span>
                      {pr.pendingReviewId && (
                        <span
                          className="px-2 py-0.5 rounded-full border text-[11px] font-semibold"
                          style={{
                            background: "var(--signal-pending-bg)",
                            borderColor: "var(--signal-pending)",
                            color: "var(--signal-pending)",
                          }}
                        >
                          {pr.pendingCommentsCount} pending
                        </span>
                      )}
                    </div>

                    <textarea
                      value={reviewSummary}
                      onChange={(e) => setReviewSummary(e.target.value)}
                      placeholder="Leave a summary comment..."
                      className="w-full min-h-[84px] rounded-md border px-2.5 py-2 text-xs mb-2.5 outline-none"
                      style={{
                        background: "var(--bg-canvas)",
                        borderColor: "var(--border-default)",
                        color: "var(--fg-default)",
                      }}
                    />

                    <div className="flex flex-col gap-1.5 mb-3 text-xs">
                      {(
                        [
                          { val: "COMMENT", label: t("reviewComment") },
                          { val: "APPROVE", label: t("reviewApprove") },
                          { val: "REQUEST_CHANGES", label: t("reviewChanges") },
                        ] as const
                      ).map((opt) => (
                        <label key={opt.val} className="flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer">
                          <input
                            type="radio"
                            name="review-event"
                            checked={reviewEvent === opt.val}
                            onChange={() => setReviewEvent(opt.val)}
                          />
                          <span className="font-medium">{opt.label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      {pr.pendingReviewId ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void discardPending()}
                          className="h-7 px-2.5 rounded-md border text-xs cursor-pointer"
                          style={{ borderColor: "var(--signal-closed)", color: "var(--signal-closed)" }}
                        >
                          {t("discardReview")}
                        </button>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void submitReview()}
                        className="h-7 px-3 rounded-md text-xs font-medium cursor-pointer"
                        style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
                      >
                        {t("submitReview")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {initialTab === "conversation" && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_260px] gap-6 items-start">
          <div className="flex flex-col gap-4 min-w-0">
            <article
              className="rounded-lg border overflow-hidden"
              style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
            >
              <div
                className="px-3.5 py-2 border-b flex items-center gap-2 text-xs"
                style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)", color: "var(--fg-muted)" }}
              >
                {pr.authorAvatarUrl && <img src={pr.authorAvatarUrl} alt={pr.authorLogin} className="w-5 h-5 rounded-full" />}
                <strong style={{ color: "var(--fg-default)" }}>{pr.authorLogin}</strong>
                <span>opened {formatRelativeTime(pr.createdAt, lang)}</span>
              </div>
              <div className="p-4">
                {pr.body ? (
                  <MarkdownRenderer content={pr.body} repoName={repo.name} />
                ) : (
                  <span className="text-xs italic" style={{ color: "var(--fg-subtle)" }}>
                    No description provided.
                  </span>
                )}
              </div>
            </article>

            {pr.timeline.map((item) => (
              <article
                key={item.id}
                className="rounded-lg border overflow-hidden"
                style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
              >
                <div
                  className="px-3.5 py-2 border-b flex items-center gap-2 text-xs flex-wrap"
                  style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)", color: "var(--fg-muted)" }}
                >
                  {item.authorAvatarUrl && <img src={item.authorAvatarUrl} alt={item.authorLogin} className="w-5 h-5 rounded-full" />}
                  <strong style={{ color: "var(--fg-default)" }}>{item.authorLogin}</strong>
                  <span>{item.type === "review" ? "reviewed" : "commented"} {formatRelativeTime(item.createdAt, lang)}</span>
                  {item.reviewState && (
                    <span
                      className="px-2 py-0.5 rounded-full text-[11px] font-medium"
                      style={{
                        background:
                          item.reviewState === "APPROVED"
                            ? "var(--signal-open-bg)"
                            : item.reviewState === "CHANGES_REQUESTED"
                            ? "var(--signal-closed-bg)"
                            : "var(--bg-surface-2)",
                        color:
                          item.reviewState === "APPROVED"
                            ? "var(--signal-open)"
                            : item.reviewState === "CHANGES_REQUESTED"
                            ? "var(--signal-closed)"
                            : "var(--fg-muted)",
                      }}
                    >
                      {item.reviewState}
                    </span>
                  )}
                </div>
                {item.body && (
                  <div className="p-4">
                    <MarkdownRenderer content={item.body} repoName={repo.name} />
                  </div>
                )}
              </article>
            ))}

            <MarkdownComposer
              value={commentBody}
              onChange={setCommentBody}
              placeholder="Leave a PR comment..."
              repoName={repo.name}
              actions={
                <button
                  type="button"
                  disabled={busy || !commentBody.trim()}
                  onClick={() => void postGeneralComment()}
                  className="h-8 px-3.5 rounded-md text-[13px] font-medium cursor-pointer disabled:opacity-50"
                  style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
                >
                  {t("comment")}
                </button>
              }
            />
          </div>

          <aside className="flex flex-col gap-4 text-[13px]">
            <div className="pb-3 border-b" style={{ borderColor: "var(--border-muted)" }}>
              <div className="text-xs font-semibold mb-1.5" style={{ color: "var(--fg-muted)" }}>
                Pending Review Sync
              </div>
              {pr.pendingReviewId ? (
                <span
                  className="px-2.5 py-0.5 rounded-full border text-xs font-medium inline-block"
                  style={{
                    background: "var(--signal-pending-bg)",
                    borderColor: "var(--signal-pending)",
                    color: "var(--signal-pending)",
                  }}
                >
                  {pr.pendingCommentsCount} pending
                </span>
              ) : (
                <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                  No pending draft
                </span>
              )}
            </div>
            <div>
              <div className="text-xs font-semibold mb-1.5" style={{ color: "var(--fg-muted)" }}>
                Labels
              </div>
              <div className="flex flex-wrap gap-1.5">
                {pr.labels.length ? (
                  pr.labels.map((lb) => (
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
          </aside>
        </div>
      )}

      {initialTab === "commits" && (
        <div
          className="rounded-lg border overflow-hidden"
          style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
        >
          {pr.commits.map((c) => (
            <div
              key={c.sha}
              className="px-4 py-3 border-b last:border-b-0 flex items-center justify-between gap-4"
              style={{ borderColor: "var(--border-muted)" }}
            >
              <div className="min-w-0">
                <Link
                  to={`/${encodeURIComponent(repo.name)}/commit/${c.sha}`}
                  className="font-semibold text-sm no-underline hover:underline block truncate"
                  style={{ color: "var(--fg-default)" }}
                >
                  {c.message}
                </Link>
                <div className="text-xs mt-1" style={{ color: "var(--fg-muted)" }}>
                  {c.authorLogin || c.authorName} · {formatRelativeTime(c.date, lang)}
                </div>
              </div>
              <Link
                to={`/${encodeURIComponent(repo.name)}/commit/${c.sha}`}
                className="px-2.5 py-1 rounded-md border font-mono text-xs no-underline shrink-0"
                style={{ background: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--fg-default)" }}
              >
                {c.shortSha}
              </Link>
            </div>
          ))}
        </div>
      )}

      {initialTab === "files" && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 text-xs flex-wrap" style={{ color: "var(--fg-muted)" }}>
            <span>{t("multiLineHint")}</span>
            {pr.pendingReviewId && (
              <span
                className="px-2.5 py-0.5 rounded-full border font-semibold"
                style={{
                  background: "var(--signal-pending-bg)",
                  borderColor: "var(--signal-pending)",
                  color: "var(--signal-pending)",
                }}
              >
                {t("pendingSynced")} ({pr.pendingCommentsCount})
              </span>
            )}
          </div>

          {!files ? (
            <div className="py-12 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
              {t("loading")}
            </div>
          ) : (
            <DiffViewer
              repoName={repo.name}
              files={files}
              pull={pr}
              diffMode={diffMode}
              onMutated={loadPull}
            />
          )}
        </div>
      )}
    </div>
  );
}
