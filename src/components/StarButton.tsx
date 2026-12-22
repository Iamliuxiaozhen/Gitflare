import { useState } from "react";
import { Star } from "lucide-react";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";

export function StarButton({
  repoName,
  initialStarred,
  initialCount,
  compact = false,
}: {
  repoName: string;
  initialStarred: boolean;
  initialCount: number;
  compact?: boolean;
}) {
  const { user, site, t, toast } = useApp();
  const [starred, setStarred] = useState(initialStarred);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);

  async function onToggle() {
    if (!user) {
      toast(t("loginRequired"));
      return;
    }
    if (busy) return;
    const nextStarred = !starred;
    const prevStarred = starred;
    const prevCount = count;

    setStarred(nextStarred);
    setCount(prevCount + (nextStarred ? 1 : -1));
    setBusy(true);
    try {
      if (nextStarred) {
        await api.starRepo(repoName);
      } else {
        await api.unstarRepo(repoName);
      }
      const repoLabel = site.owner ? `${site.owner}/${repoName}` : repoName;
      toast(nextStarred ? `Starred ${repoLabel}` : `Unstarred ${repoLabel}`);
    } catch (err) {
      setStarred(prevStarred);
      setCount(prevCount);
      toast(err instanceof Error ? err.message : "Failed to update star");
    } finally {
      setBusy(false);
    }
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void onToggle();
        }}
        disabled={busy}
        className="h-6 px-2 rounded-md border inline-flex items-center gap-1 text-xs font-medium cursor-pointer transition-colors"
        style={{
          background: "var(--bg-surface)",
          borderColor: starred ? "var(--signal-star)" : "var(--border-default)",
          color: starred ? "var(--signal-star)" : "var(--fg-default)",
        }}
      >
        <Star className="w-3.5 h-3.5" fill={starred ? "currentColor" : "none"} />
        <span className="tabular-nums">{count}</span>
      </button>
    );
  }

  return (
    <div
      className="inline-flex items-center h-8 rounded-md border overflow-hidden text-[13px] font-medium"
      style={{ background: "var(--bg-surface)", borderColor: "var(--border-default)" }}
    >
      <button
        type="button"
        onClick={() => void onToggle()}
        disabled={busy}
        className="h-full px-3 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        style={{ color: "var(--fg-default)" }}
      >
        <Star
          className="w-4 h-4"
          style={{ color: starred ? "var(--signal-star)" : "var(--fg-muted)" }}
          fill={starred ? "currentColor" : "none"}
        />
        <span>{starred ? t("starred") : t("star")}</span>
      </button>
      <span
        className="h-full px-2.5 inline-flex items-center border-l text-xs font-semibold tabular-nums"
        style={{
          borderColor: "var(--border-muted)",
          background: "var(--bg-surface-2)",
          color: "var(--fg-default)",
        }}
      >
        {count}
      </span>
    </div>
  );
}
