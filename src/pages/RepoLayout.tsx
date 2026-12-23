import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useOutletContext, useParams } from "react-router";
import { BookMarked, CircleDot, Code2, ExternalLink, GitPullRequest, Tag } from "lucide-react";
import type { RepoDetail } from "../../shared/types";
import { Layout } from "../components/Layout";
import { StarButton } from "../components/StarButton";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";

export interface RepoOutletContext {
  repo: RepoDetail;
  reloadRepo: () => Promise<void>;
}

export function useRepoContext() {
  return useOutletContext<RepoOutletContext>();
}

export function RepoLayout() {
  const { repo: repoParam } = useParams();
  const repoName = repoParam || "";
  const location = useLocation();
  const { site, t, ssrData } = useApp();
  const owner = site.owner;

  const matchingSsrRepo =
    ssrData?.repo && ssrData.repo.name.toLowerCase() === repoName.toLowerCase() ? ssrData.repo : null;

  const [repo, setRepo] = useState<RepoDetail | null>(matchingSsrRepo);
  const [error, setError] = useState<string | null>(
    !matchingSsrRepo && ssrData?.notFound ? "Repository not found" : null
  );

  async function loadRepo() {
    if (!repoName) return;
    try {
      setError(null);
      const data = await api.getRepo(repoName);
      setRepo(data);
    } catch (err) {
      setRepo(null);
      setError(err instanceof Error ? err.message : "Repository not found");
    }
  }

  useEffect(() => {
    if (matchingSsrRepo && repo?.name.toLowerCase() === repoName.toLowerCase()) {
      return;
    }
    setRepo(null);
    void loadRepo();
  }, [repoName]);

  const base = `/${encodeURIComponent(repoName)}`;
  const p = location.pathname;
  const activeTab = p.startsWith(`${base}/issues`)
    ? "issues"
    : p.startsWith(`${base}/pulls`) || p.startsWith(`${base}/pull/`)
    ? "pulls"
    : p.startsWith(`${base}/releases`)
    ? "releases"
    : "code";

  return (
    <Layout repoName={repoName}>
      <div
        className="border-b"
        style={{ background: "var(--bg-header)", borderColor: "var(--border-default)" }}
      >
        <div className="max-w-[1280px] mx-auto px-5 pt-3.5">
          <div className="flex items-center justify-between gap-4 flex-wrap mb-3.5">
            <div className="flex items-center gap-2 text-lg min-w-0">
              <BookMarked className="w-4 h-4 shrink-0" style={{ color: "var(--fg-muted)" }} />
              {owner && (
                <>
                  <Link
                    to={`/${encodeURIComponent(owner)}`}
                    className="no-underline hover:underline"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    {owner}
                  </Link>
                  <span style={{ color: "var(--fg-subtle)" }}>/</span>
                </>
              )}
              <Link to={base} className="font-semibold no-underline hover:underline truncate" style={{ color: "var(--fg-default)" }}>
                {repoName}
              </Link>
              <span
                className="px-2 py-0.5 rounded-full border text-xs"
                style={{ borderColor: "var(--border-default)", color: "var(--fg-muted)" }}
              >
                {t("publicBadge")}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {repo && (
                <StarButton
                  key={`${repo.name}-${repo.starred}-${repo.stars}`}
                  repoName={repo.name}
                  initialStarred={repo.starred}
                  initialCount={repo.stars}
                />
              )}
              {owner && (
                <a
                  href={`https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="h-8 px-3 rounded-md border text-[13px] font-medium inline-flex items-center gap-1.5 no-underline"
                  style={{
                    background: "var(--bg-surface)",
                    borderColor: "var(--border-default)",
                    color: "var(--fg-default)",
                  }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{t("viewOnGithub")}</span>
                </a>
              )}
            </div>
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Repository tabs">
            {[
              { id: "code", label: t("code"), to: base, icon: <Code2 className="w-4 h-4" /> },
              {
                id: "issues",
                label: t("issues"),
                to: `${base}/issues`,
                icon: <CircleDot className="w-4 h-4" />,
                count: repo?.openIssuesCount,
              },
              { id: "pulls", label: t("pulls"), to: `${base}/pulls`, icon: <GitPullRequest className="w-4 h-4" /> },
              { id: "releases", label: t("releases"), to: `${base}/releases`, icon: <Tag className="w-4 h-4" /> },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <Link
                  key={tab.id}
                  to={tab.to}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] no-underline whitespace-nowrap border-b-2 transition-colors"
                  style={{
                    color: isActive ? "var(--fg-default)" : "var(--fg-muted)",
                    fontWeight: isActive ? 600 : 500,
                    borderBottomColor: isActive ? "var(--accent-primary)" : "transparent",
                  }}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && tab.count > 0 && (
                    <span
                      className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums"
                      style={{ background: "var(--bg-surface-2)", color: "var(--fg-muted)" }}
                    >
                      {tab.count}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <main className="max-w-[1280px] mx-auto px-5 py-6">
        {error ? (
          <div
            className="rounded-lg border p-6 text-sm"
            style={{ background: "var(--bg-surface)", borderColor: "var(--signal-closed)", color: "var(--signal-closed)" }}
          >
            {error}
          </div>
        ) : !repo ? (
          <div className="py-16 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
            {t("loading")}
          </div>
        ) : (
          <Outlet context={{ repo, reloadRepo: loadRepo } satisfies RepoOutletContext} />
        )}
      </main>
    </Layout>
  );
}
