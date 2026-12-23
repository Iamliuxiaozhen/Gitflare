import { useEffect, useState } from "react";
import { useParams } from "react-router";
import type { CommitDetail } from "../../shared/types";
import { DiffViewer } from "../components/DiffViewer";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { formatRelativeTime } from "../lib/i18n";
import { useRepoContext } from "./RepoLayout";

export function CommitDetailPage() {
  const { repo } = useRepoContext();
  const { sha } = useParams();
  const { lang, t, ssrData } = useApp();

  const ssrKey = sha ? `${repo.name.toLowerCase()}:${sha}` : "";
  const initialDetail = ssrData?.commitDetail?.key === ssrKey ? ssrData.commitDetail.data : null;

  const [detail, setDetail] = useState<CommitDetail | null>(initialDetail);
  const [diffMode, setDiffMode] = useState<"unified" | "split">("unified");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sha) return;
    if (initialDetail && detail === initialDetail) return;
    let active = true;
    setError(null);
    api
      .getCommitDetail(repo.name, sha)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load commit");
      });
    return () => {
      active = false;
    };
  }, [repo.name, sha]);

  if (error) {
    return (
      <div className="rounded-lg border p-4 text-sm" style={{ borderColor: "var(--signal-closed)", color: "var(--signal-closed)" }}>
        {error}
      </div>
    );
  }
  if (!detail) {
    return (
      <div className="py-12 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
        {t("loading")}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div
        className="rounded-lg border p-4"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border-default)" }}
      >
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-lg font-semibold m-0">{detail.message}</h1>
            {detail.messageBody && (
              <pre className="mt-2 mb-0 text-xs whitespace-pre-wrap font-mono" style={{ color: "var(--fg-muted)" }}>
                {detail.messageBody}
              </pre>
            )}
          </div>
          <span className="font-mono text-xs px-2.5 py-1 rounded border" style={{ borderColor: "var(--border-default)" }}>
            {detail.sha}
          </span>
        </div>

        <div className="mt-3 pt-3 border-t flex items-center justify-between gap-3 flex-wrap text-xs" style={{ borderColor: "var(--border-muted)", color: "var(--fg-muted)" }}>
          <div className="flex items-center gap-2">
            {detail.authorAvatarUrl && <img src={detail.authorAvatarUrl} alt={detail.authorName} className="w-4 h-4 rounded-full" />}
            <strong style={{ color: "var(--fg-default)" }}>{detail.authorLogin || detail.authorName}</strong>
            <span>{formatRelativeTime(detail.date, lang)}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums">
              <span style={{ color: "var(--diff-add-fg)" }}>+{detail.additions}</span>{" "}
              <span style={{ color: "var(--diff-del-fg)" }}>-{detail.deletions}</span>
            </span>
            <div className="inline-flex rounded-md border p-0.5" style={{ borderColor: "var(--border-default)" }}>
              <button
                type="button"
                onClick={() => setDiffMode("unified")}
                className="px-2 py-0.5 rounded text-xs cursor-pointer"
                style={{ background: diffMode === "unified" ? "var(--bg-canvas)" : "transparent" }}
              >
                {t("unified")}
              </button>
              <button
                type="button"
                onClick={() => setDiffMode("split")}
                className="px-2 py-0.5 rounded text-xs cursor-pointer"
                style={{ background: diffMode === "split" ? "var(--bg-canvas)" : "transparent" }}
              >
                {t("split")}
              </button>
            </div>
          </div>
        </div>
      </div>

      <DiffViewer repoName={repo.name} files={detail.files} diffMode={diffMode} />
    </div>
  );
}
