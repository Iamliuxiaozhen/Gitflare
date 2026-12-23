import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { MarkdownComposer } from "../components/MarkdownComposer";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { useRepoContext } from "./RepoLayout";

export function NewIssuePage() {
  const { repo } = useRepoContext();
  const { user, t, toast } = useApp();
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const base = `/${encodeURIComponent(repo.name)}`;

  async function onSubmit() {
    if (!user) {
      toast(t("loginRequired"));
      return;
    }
    if (!title.trim()) {
      toast("Issue title is required");
      return;
    }
    setSubmitting(true);
    try {
      const created = await api.createIssue(repo.name, title.trim(), body);
      toast(`Created Issue #${created.number}`);
      navigate(`${base}/issues/${created.number}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to create issue");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-[880px] flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold m-0">{t("newIssue")}</h1>
        <Link
          to={`${base}/issues`}
          className="h-7 px-3 rounded-md border text-xs inline-flex items-center no-underline"
          style={{ borderColor: "var(--border-default)", color: "var(--fg-default)" }}
        >
          {t("cancel")}
        </Link>
      </div>

      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title"
        className="h-10 px-3 rounded-md border text-[15px] outline-none"
        style={{
          background: "var(--bg-canvas)",
          borderColor: "var(--border-default)",
          color: "var(--fg-default)",
        }}
      />

      <MarkdownComposer
        value={body}
        onChange={setBody}
        placeholder="Leave a description... Paste or drag images to upload if R2 is enabled."
        repoName={repo.name}
        minHeight={180}
        actions={
          <button
            type="button"
            disabled={submitting || !title.trim()}
            onClick={() => void onSubmit()}
            className="h-8 px-4 rounded-md text-[13px] font-medium cursor-pointer disabled:opacity-50"
            style={{ background: "var(--action-green)", color: "var(--action-green-fg)" }}
          >
            {t("submitIssue")}
          </button>
        }
      />
    </div>
  );
}
