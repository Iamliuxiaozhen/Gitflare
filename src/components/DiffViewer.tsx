import React, { useMemo, useState } from "react";
import type { CommitFileChange, PullDetail, PullReviewThread } from "../../shared/types";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { buildSplitRows, parseUnifiedPatch } from "../lib/diff-parser";
import { formatRelativeTime } from "../lib/i18n";
import { MarkdownComposer } from "./MarkdownComposer";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface InlineComposerState {
  path: string;
  side: "LEFT" | "RIGHT";
  startLine: number;
  line: number;
  body: string;
}

export function DiffViewer({
  repoName,
  files,
  pull,
  diffMode,
  onMutated,
}: {
  repoName: string;
  files: CommitFileChange[];
  pull?: PullDetail;
  diffMode: "unified" | "split";
  onMutated?: () => Promise<void>;
}) {
  const { user, lang, t, toast } = useApp();
  const [activeFile, setActiveFile] = useState(files[0]?.filename ?? "");
  const [inlineComposer, setInlineComposer] = useState<InlineComposerState | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Thread inline interactions
  const [replyThreadId, setReplyThreadId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState("");

  const threadsByFile = useMemo(() => {
    const map = new Map<string, PullReviewThread[]>();
    if (!pull) return map;
    for (const th of pull.reviewThreads) {
      const list = map.get(th.path) ?? [];
      list.push(th);
      map.set(th.path, list);
    }
    return map;
  }, [pull]);

  function openComposer(path: string, side: "LEFT" | "RIGHT", line: number, shiftKey: boolean) {
    if (!pull) return;
    if (!user) {
      toast(t("loginRequired"));
      return;
    }
    setInlineComposer((prev) => {
      if (shiftKey && prev && prev.path === path && prev.side === side) {
        return {
          ...prev,
          startLine: Math.min(prev.line, line),
          line: Math.max(prev.line, line),
        };
      }
      return { path, side, startLine: line, line, body: "" };
    });
  }

  async function submitInlineComment(mode: "pending" | "single") {
    if (!pull || !inlineComposer || !inlineComposer.body.trim()) return;
    setSubmitting(true);
    try {
      await api.addInlineReviewComment(repoName, pull.number, {
        pullRequestId: pull.nodeId,
        pendingReviewId: pull.pendingReviewId,
        mode,
        path: inlineComposer.path,
        body: inlineComposer.body.trim(),
        line: inlineComposer.line,
        startLine: inlineComposer.startLine !== inlineComposer.line ? inlineComposer.startLine : null,
        side: inlineComposer.side,
      });
      setInlineComposer(null);
      toast(mode === "pending" ? "Added to Pending Review (synced)" : "Review comment published");
      await onMutated?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to submit comment");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitThreadReply(threadId: string, mode: "pending" | "single") {
    if (!pull || !replyBody.trim()) return;
    setSubmitting(true);
    try {
      await api.replyReviewThread(repoName, pull.number, threadId, {
        body: replyBody.trim(),
        mode,
        pullRequestId: pull.nodeId,
        pendingReviewId: pull.pendingReviewId,
      });
      setReplyThreadId(null);
      setReplyBody("");
      toast(mode === "pending" ? "Reply added to Pending Review" : "Reply published");
      await onMutated?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to reply");
    } finally {
      setSubmitting(false);
    }
  }

  async function saveCommentEdit(commentId: string) {
    if (!pull || !editingBody.trim()) return;
    setSubmitting(true);
    try {
      await api.updateReviewComment(repoName, pull.number, commentId, editingBody.trim());
      setEditingCommentId(null);
      toast("Comment updated");
      await onMutated?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update comment");
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteComment(commentId: string) {
    if (!pull) return;
    setSubmitting(true);
    try {
      await api.deleteReviewComment(repoName, pull.number, commentId);
      toast("Comment deleted");
      await onMutated?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete comment");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleResolve(thread: PullReviewThread) {
    if (!pull) return;
    setSubmitting(true);
    try {
      await api.resolveReviewThread(repoName, pull.number, thread.id, !thread.isResolved);
      await onMutated?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update thread");
    } finally {
      setSubmitting(false);
    }
  }

  function renderThreadRow(th: PullReviewThread, colSpan: number) {
    const hasPending = th.comments.some((c) => c.state === "PENDING");
    const lineLabel =
      th.startLine && th.line && th.startLine !== th.line
        ? `L${th.startLine}-L${th.line}`
        : `L${th.line ?? th.originalLine ?? "?"}`;

    return (
      <tr key={th.id}>
        <td
          colSpan={colSpan}
          className="p-3 border-y font-sans"
          style={{ background: "var(--bg-surface)", borderColor: "var(--border-default)" }}
        >
          <div
            className="max-w-[780px] rounded-md border overflow-hidden"
            style={{
              background: "var(--bg-canvas)",
              borderColor: hasPending ? "var(--signal-pending)" : "var(--border-default)",
            }}
          >
            <div
              className="flex items-center justify-between gap-2 px-3 py-2 border-b text-xs"
              style={{
                background: "var(--bg-surface)",
                borderColor: "var(--border-muted)",
                color: "var(--fg-muted)",
              }}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono">
                  {th.path} · {lineLabel} ({th.diffSide})
                </span>
                {hasPending && (
                  <span
                    className="px-2 py-0.5 rounded-full border text-[11px] font-semibold"
                    style={{
                      background: "var(--signal-pending-bg)",
                      borderColor: "var(--signal-pending)",
                      color: "var(--signal-pending)",
                    }}
                  >
                    Pending
                  </span>
                )}
                {th.isOutdated && (
                  <span
                    className="px-2 py-0.5 rounded-full border text-[11px]"
                    style={{ borderColor: "var(--border-default)", color: "var(--fg-subtle)" }}
                  >
                    {t("outdated")}
                  </span>
                )}
                {th.isResolved && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[11px] font-medium"
                    style={{ background: "var(--signal-open-bg)", color: "var(--signal-open)" }}
                  >
                    {t("resolved")}
                  </span>
                )}
              </div>

              {(th.viewerCanResolve || th.viewerCanUnresolve) && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void toggleResolve(th)}
                  className="h-6 px-2 rounded border text-xs cursor-pointer"
                  style={{
                    background: "var(--bg-canvas)",
                    borderColor: "var(--border-default)",
                    color: "var(--fg-default)",
                  }}
                >
                  {th.isResolved ? t("unresolveThread") : t("resolveThread")}
                </button>
              )}
            </div>

            {!th.isResolved && (
              <div>
                {th.comments.map((cm) => (
                  <div
                    key={cm.id}
                    className="px-3.5 py-2.5 border-b last:border-b-0"
                    style={{ borderColor: "var(--border-muted)" }}
                  >
                    <div
                      className="flex items-center justify-between gap-2 mb-1.5 text-xs"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {cm.authorAvatarUrl && (
                          <img src={cm.authorAvatarUrl} alt={cm.authorLogin} className="w-4 h-4 rounded-full" />
                        )}
                        <strong style={{ color: "var(--fg-default)" }}>{cm.authorLogin}</strong>
                        <span>{formatRelativeTime(cm.createdAt, lang)}</span>
                        {cm.state === "PENDING" && (
                          <span
                            className="px-1.5 py-0.5 rounded-full border text-[10px] font-semibold"
                            style={{
                              background: "var(--signal-pending-bg)",
                              borderColor: "var(--signal-pending)",
                              color: "var(--signal-pending)",
                            }}
                          >
                            Pending
                          </span>
                        )}
                      </div>

                      {(cm.viewerCanUpdate || cm.viewerCanDelete) && (
                        <div className="flex items-center gap-1">
                          {cm.viewerCanUpdate && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCommentId(cm.id);
                                setEditingBody(cm.body);
                              }}
                              className="px-1.5 py-0.5 rounded text-xs cursor-pointer hover:underline"
                            >
                              {t("edit")}
                            </button>
                          )}
                          {cm.viewerCanDelete && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void deleteComment(cm.id)}
                              className="px-1.5 py-0.5 rounded text-xs cursor-pointer hover:underline"
                              style={{ color: "var(--signal-closed)" }}
                            >
                              {t("del")}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {editingCommentId === cm.id ? (
                      <div className="flex flex-col gap-2">
                        <textarea
                          value={editingBody}
                          onChange={(e) => setEditingBody(e.target.value)}
                          className="w-full min-h-[72px] rounded-md border px-2.5 py-1.5 text-xs"
                          style={{
                            background: "var(--bg-canvas)",
                            borderColor: "var(--border-default)",
                            color: "var(--fg-default)",
                          }}
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingCommentId(null)}
                            className="h-6 px-2 rounded border text-xs cursor-pointer"
                            style={{ borderColor: "var(--border-default)" }}
                          >
                            {t("cancel")}
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void saveCommentEdit(cm.id)}
                            className="h-6 px-2.5 rounded text-xs font-medium cursor-pointer"
                            style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
                          >
                            {t("save")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <MarkdownRenderer content={cm.body} repoName={repoName} />
                    )}
                  </div>
                ))}

                {user && (
                  <div className="px-3.5 py-2" style={{ background: "var(--bg-surface)" }}>
                    {replyThreadId === th.id ? (
                      <div className="flex flex-col gap-2">
                        <textarea
                          value={replyBody}
                          onChange={(e) => setReplyBody(e.target.value)}
                          placeholder={t("replyPlaceholder")}
                          className="w-full min-h-[72px] rounded-md border px-2.5 py-1.5 text-xs"
                          style={{
                            background: "var(--bg-canvas)",
                            borderColor: "var(--border-default)",
                            color: "var(--fg-default)",
                          }}
                        />
                        <div className="flex justify-end gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setReplyThreadId(null)}
                            className="h-6 px-2 rounded border text-xs cursor-pointer"
                            style={{ borderColor: "var(--border-default)" }}
                          >
                            {t("cancel")}
                          </button>
                          <button
                            type="button"
                            disabled={submitting || !replyBody.trim()}
                            onClick={() => void submitThreadReply(th.id, "single")}
                            className="h-6 px-2.5 rounded border text-xs cursor-pointer"
                            style={{ borderColor: "var(--border-default)" }}
                          >
                            {t("addSingleComment")}
                          </button>
                          <button
                            type="button"
                            disabled={submitting || !replyBody.trim()}
                            onClick={() => void submitThreadReply(th.id, "pending")}
                            className="h-6 px-2.5 rounded text-xs font-medium cursor-pointer"
                            style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
                          >
                            {t("startReview")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyThreadId(th.id);
                          setReplyBody("");
                        }}
                        className="w-full h-7 px-2.5 rounded-md border text-left text-xs cursor-text"
                        style={{
                          background: "var(--bg-canvas)",
                          borderColor: "var(--border-default)",
                          color: "var(--fg-subtle)",
                        }}
                      >
                        {t("replyPlaceholder")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </td>
      </tr>
    );
  }

  function renderComposerRow(colSpan: number) {
    if (!inlineComposer) return null;
    const rangeLabel =
      inlineComposer.startLine !== inlineComposer.line
        ? `L${inlineComposer.startLine}–L${inlineComposer.line}`
        : `L${inlineComposer.line}`;

    return (
      <tr key="inline-composer">
        <td
          colSpan={colSpan}
          className="p-3 border-y font-sans"
          style={{ background: "var(--bg-surface)", borderColor: "var(--border-default)" }}
        >
          <div className="max-w-[780px]">
            <div className="font-mono text-xs mb-1.5" style={{ color: "var(--fg-muted)" }}>
              Commenting on <strong>{inlineComposer.path}</strong> · {rangeLabel} ({inlineComposer.side})
            </div>
            <MarkdownComposer
              value={inlineComposer.body}
              onChange={(body) => setInlineComposer((prev) => (prev ? { ...prev, body } : null))}
              placeholder="Write an inline review comment..."
              repoName={repoName}
              minHeight={88}
              actions={
                <>
                  <button
                    type="button"
                    onClick={() => setInlineComposer(null)}
                    className="h-7 px-2.5 rounded-md border text-xs cursor-pointer"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    {t("cancel")}
                  </button>
                  <button
                    type="button"
                    disabled={submitting || !inlineComposer.body.trim()}
                    onClick={() => void submitInlineComment("single")}
                    className="h-7 px-2.5 rounded-md border text-xs cursor-pointer"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    {t("addSingleComment")}
                  </button>
                  <button
                    type="button"
                    disabled={submitting || !inlineComposer.body.trim()}
                    onClick={() => void submitInlineComment("pending")}
                    className="h-7 px-3 rounded-md text-xs font-medium cursor-pointer"
                    style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
                  >
                    {t("startReview")}
                  </button>
                </>
              }
            />
          </div>
        </td>
      </tr>
    );
  }

  function jumpToFile(filename: string) {
    setActiveFile(filename);
    const el = document.querySelector(`[data-diff-file="${CSS.escape(filename)}"]`);
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top, behavior: "smooth" });
    }
  }

  const isSplit = diffMode === "split";
  const colSpan = isSplit ? 4 : 3;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)] gap-4 items-start">
      <aside
        className="rounded-lg border overflow-hidden lg:sticky lg:top-16"
        style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
      >
        <div
          className="px-3 py-2 border-b text-xs font-semibold"
          style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)" }}
        >
          {t("filesChanged")} ({files.length})
        </div>
        <div className="max-h-[65vh] overflow-y-auto">
          {files.map((f) => (
            <button
              key={f.filename}
              type="button"
              onClick={() => jumpToFile(f.filename)}
              className="w-full px-3 py-2 border-b last:border-b-0 flex items-center justify-between gap-2 text-left font-mono text-xs cursor-pointer"
              style={{
                borderColor: "var(--border-muted)",
                background: activeFile === f.filename ? "var(--bg-hover)" : "transparent",
                color: activeFile === f.filename ? "var(--fg-default)" : "var(--fg-muted)",
              }}
            >
              <span className="truncate">{f.filename}</span>
              <span className="tabular-nums text-[11px] shrink-0">
                <span style={{ color: "var(--diff-add-fg)" }}>+{f.additions}</span>{" "}
                <span style={{ color: "var(--diff-del-fg)" }}>-{f.deletions}</span>
              </span>
            </button>
          ))}
        </div>
      </aside>

      <div className="min-w-0 flex flex-col gap-4">
        {files.map((file) => {
          const hunks = parseUnifiedPatch(file.patch);
          const fileThreads = threadsByFile.get(file.filename) ?? [];
          const ic = inlineComposer && inlineComposer.path === file.filename ? inlineComposer : null;

          const inSelection = (side: "LEFT" | "RIGHT", ln: number | null) =>
            Boolean(
              ic &&
                ic.side === side &&
                ln !== null &&
                ln >= Math.min(ic.startLine, ic.line) &&
                ln <= Math.max(ic.startLine, ic.line)
            );

          const renderAfterLine = (side: "LEFT" | "RIGHT", ln: number | null) => {
            if (ln === null) return null;
            const matching = fileThreads.filter((th) => th.diffSide === side && th.line === ln);
            const showComp = Boolean(ic && ic.side === side && ic.line === ln);
            if (!matching.length && !showComp) return null;
            return (
              <>
                {matching.map((th) => renderThreadRow(th, colSpan))}
                {showComp && renderComposerRow(colSpan)}
              </>
            );
          };

          return (
            <section
              key={file.filename}
              data-diff-file={file.filename}
              className="rounded-lg border overflow-hidden"
              style={{ background: "var(--bg-canvas)", borderColor: "var(--border-default)" }}
            >
              <div
                className="px-3.5 py-2 border-b flex items-center justify-between gap-2 flex-wrap"
                style={{ background: "var(--bg-surface)", borderColor: "var(--border-muted)" }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs font-semibold truncate">
                    {file.previousFilename ? `${file.previousFilename} → ${file.filename}` : file.filename}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-full border text-[11px]"
                    style={{ borderColor: "var(--border-default)", color: "var(--fg-muted)" }}
                  >
                    {file.status}
                  </span>
                </div>
                <div className="font-mono text-xs tabular-nums flex gap-2 shrink-0">
                  <span style={{ color: "var(--diff-add-fg)" }}>+{file.additions}</span>
                  <span style={{ color: "var(--diff-del-fg)" }}>-{file.deletions}</span>
                </div>
              </div>

              {hunks.length === 0 ? (
                <div className="p-4 text-xs" style={{ color: "var(--fg-muted)" }}>
                  {t("diffTooLarge")}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className={`diff-table ${isSplit ? "diff-split-table" : ""}`}>
                    <colgroup>
                      {isSplit ? (
                        <>
                          <col style={{ width: 44 }} />
                          <col />
                          <col style={{ width: 44 }} />
                          <col />
                        </>
                      ) : (
                        <>
                          <col style={{ width: 46 }} />
                          <col style={{ width: 46 }} />
                          <col />
                        </>
                      )}
                    </colgroup>
                    <tbody>
                      {hunks.map((hunk, hIdx) => (
                        <React.Fragment key={hIdx}>
                          <tr>
                            <td
                              colSpan={colSpan}
                              className="px-3 py-1 text-xs border-y"
                              style={{
                                background: "var(--diff-hunk-bg)",
                                borderColor: "var(--border-muted)",
                                color: "var(--fg-muted)",
                              }}
                            >
                              {hunk.header}
                            </td>
                          </tr>

                          {!isSplit
                            ? hunk.lines.map((ln, lIdx) => {
                                const side: "LEFT" | "RIGHT" = ln.type === "del" ? "LEFT" : "RIGHT";
                                const targetNum = side === "LEFT" ? ln.oldLn : ln.newLn;
                                const selected = inSelection(side, targetNum);
                                const rowBg = selected
                                  ? "var(--diff-select-bg)"
                                  : ln.type === "add"
                                  ? "var(--diff-add-bg)"
                                  : ln.type === "del"
                                  ? "var(--diff-del-bg)"
                                  : "transparent";
                                const gutterBg =
                                  ln.type === "add"
                                    ? "var(--diff-add-gutter)"
                                    : ln.type === "del"
                                    ? "var(--diff-del-gutter)"
                                    : "transparent";
                                const gutterFg =
                                  ln.type === "add"
                                    ? "var(--diff-add-fg)"
                                    : ln.type === "del"
                                    ? "var(--diff-del-fg)"
                                    : "var(--fg-subtle)";
                                const prefix = ln.type === "add" ? "+" : ln.type === "del" ? "-" : " ";

                                return (
                                  <React.Fragment key={`${hIdx}-${lIdx}`}>
                                    <tr>
                                      <td className="diff-ln tabular-nums" style={{ background: gutterBg, color: gutterFg }}>
                                        {ln.oldLn ?? ""}
                                      </td>
                                      <td className="diff-ln tabular-nums" style={{ background: gutterBg, color: gutterFg }}>
                                        {ln.newLn ?? ""}
                                      </td>
                                      <td className="diff-code" style={{ background: rowBg }}>
                                        {pull && targetNum !== null && (
                                          <button
                                            type="button"
                                            className="diff-add-btn cursor-pointer"
                                            onClick={(e) => openComposer(file.filename, side, targetNum, e.shiftKey)}
                                            title="Add review comment (Shift+click for multi-line)"
                                          >
                                            +
                                          </button>
                                        )}
                                        {prefix} {ln.content}
                                      </td>
                                    </tr>
                                    {renderAfterLine(side, targetNum)}
                                  </React.Fragment>
                                );
                              })
                            : buildSplitRows(hunk.lines).map((pair, rIdx) => {
                                const left = pair.left;
                                const right = pair.right;
                                const leftSelected = inSelection("LEFT", left?.oldLn ?? null);
                                const rightSelected = inSelection("RIGHT", right?.newLn ?? null);
                                return (
                                  <React.Fragment key={`${hIdx}-s-${rIdx}`}>
                                    <tr>
                                      <td
                                        className="diff-ln tabular-nums"
                                        style={{
                                          background: left?.type === "del" ? "var(--diff-del-gutter)" : "transparent",
                                          color: left?.type === "del" ? "var(--diff-del-fg)" : "var(--fg-subtle)",
                                        }}
                                      >
                                        {left?.oldLn ?? ""}
                                      </td>
                                      <td
                                        className="diff-code border-r-2"
                                        style={{
                                          borderColor: "var(--border-default)",
                                          background: leftSelected
                                            ? "var(--diff-select-bg)"
                                            : left?.type === "del"
                                            ? "var(--diff-del-bg)"
                                            : "transparent",
                                        }}
                                      >
                                        {left && (
                                          <>
                                            {pull && left.oldLn !== null && left.type === "del" && (
                                              <button
                                                type="button"
                                                className="diff-add-btn cursor-pointer"
                                                onClick={(e) => openComposer(file.filename, "LEFT", left.oldLn!, e.shiftKey)}
                                              >
                                                +
                                              </button>
                                            )}
                                            {left.type === "del" ? `- ${left.content}` : `  ${left.content}`}
                                          </>
                                        )}
                                      </td>
                                      <td
                                        className="diff-ln tabular-nums"
                                        style={{
                                          background: right?.type === "add" ? "var(--diff-add-gutter)" : "transparent",
                                          color: right?.type === "add" ? "var(--diff-add-fg)" : "var(--fg-subtle)",
                                        }}
                                      >
                                        {right?.newLn ?? ""}
                                      </td>
                                      <td
                                        className="diff-code"
                                        style={{
                                          background: rightSelected
                                            ? "var(--diff-select-bg)"
                                            : right?.type === "add"
                                            ? "var(--diff-add-bg)"
                                            : "transparent",
                                        }}
                                      >
                                        {right && (
                                          <>
                                            {pull && right.newLn !== null && (
                                              <button
                                                type="button"
                                                className="diff-add-btn cursor-pointer"
                                                onClick={(e) => openComposer(file.filename, "RIGHT", right.newLn!, e.shiftKey)}
                                              >
                                                +
                                              </button>
                                            )}
                                            {right.type === "add" ? `+ ${right.content}` : `  ${right.content}`}
                                          </>
                                        )}
                                      </td>
                                    </tr>
                                    {left?.type === "del" && renderAfterLine("LEFT", left.oldLn)}
                                    {right && renderAfterLine("RIGHT", right.newLn)}
                                  </React.Fragment>
                                );
                              })}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
