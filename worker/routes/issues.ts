import { Hono } from "hono";
import type { IssueComment, IssueDetail, IssueSummary, ReactionSummary } from "../../shared/types";
import { ApiError, requireOwner, validateRepoName } from "../lib/constants";
import type { AppEnv } from "../lib/env";
import { ensurePublicRepo, githubRest, requireUserToken } from "../lib/github";

const issues = new Hono<AppEnv>();

const REACTION_KEYS: ReactionSummary["content"][] = [
  "+1",
  "-1",
  "laugh",
  "confused",
  "heart",
  "hooray",
  "rocket",
  "eyes",
];

// List issues (filtering out PRs, which GitHub REST includes in /issues)
issues.get("/:repo/issues", async (c) => {
  const owner = requireOwner(c.env);
  const repoName = validateRepoName(c.req.param("repo"));
  await ensurePublicRepo(c, repoName);

  const state = c.req.query("state") || "open";
  const label = c.req.query("label") || "";
  const page = Math.max(1, Number(c.req.query("page") || "1") || 1);

  const params = new URLSearchParams({
    state: ["open", "closed", "all"].includes(state) ? state : "open",
    per_page: "30",
    page: String(page),
  });
  if (label) params.set("labels", label);

  const raw = await githubRest<
    Array<{
      number: number;
      title: string;
      state: "open" | "closed";
      pull_request?: unknown;
      user: { login: string; avatar_url: string } | null;
      created_at: string;
      updated_at: string;
      comments: number;
      labels: Array<{ name: string; color: string; description?: string | null }>;
    }>
  >(c, `/repos/${owner}/${repoName}/issues?${params.toString()}`, { cacheTtlSec: 20 });

  const list: IssueSummary[] = raw
    .filter((item) => !item.pull_request)
    .map((item) => ({
      number: item.number,
      title: item.title,
      state: item.state,
      authorLogin: item.user?.login ?? "ghost",
      authorAvatarUrl: item.user?.avatar_url ?? "",
      createdAt: item.created_at,
      updatedAt: item.updated_at,
      commentsCount: item.comments,
      labels: item.labels.map((l) => ({ name: l.name, color: `#${l.color}`, description: l.description })),
    }));

  return c.json({ issues: list, page });
});

// Issue detail + comments + reactions
issues.get("/:repo/issues/:number", async (c) => {
  const owner = requireOwner(c.env);
  const repoName = validateRepoName(c.req.param("repo"));
  const num = Number(c.req.param("number"));
  if (!Number.isInteger(num) || num <= 0) throw new ApiError(400, "Invalid issue number");
  await ensurePublicRepo(c, repoName);

  const [issue, comments, rawReactions] = await Promise.all([
    githubRest<{
      number: number;
      title: string;
      state: "open" | "closed";
      body: string | null;
      author_association: string;
      pull_request?: unknown;
      user: { login: string; avatar_url: string } | null;
      created_at: string;
      updated_at: string;
      comments: number;
      labels: Array<{ name: string; color: string; description?: string | null }>;
      reactions?: Record<string, number>;
    }>(c, `/repos/${owner}/${repoName}/issues/${num}`, { cacheTtlSec: 15 }),
    githubRest<
      Array<{
        id: number;
        body: string;
        created_at: string;
        updated_at: string;
        author_association: string;
        user: { login: string; avatar_url: string } | null;
      }>
    >(c, `/repos/${owner}/${repoName}/issues/${num}/comments?per_page=100`, { cacheTtlSec: 15 }),
    githubRest<Array<{ id: number; content: ReactionSummary["content"]; user: { login: string } | null }>>(
      c,
      `/repos/${owner}/${repoName}/issues/${num}/reactions?per_page=100`,
      { cacheTtlSec: 15 }
    ).catch(() => []),
  ]);

  if (issue.pull_request) {
    throw new ApiError(404, "Issue not found (this number belongs to a pull request)");
  }

  const viewerLogin = c.get("session")?.user.login;
  const reactions: ReactionSummary[] = REACTION_KEYS.map((key) => {
    const matching = rawReactions.filter((r) => r.content === key);
    return {
      content: key,
      count: matching.length || Number(issue.reactions?.[key] ?? 0),
      viewerReacted: Boolean(viewerLogin && matching.some((r) => r.user?.login === viewerLogin)),
    };
  });

  const detail: IssueDetail = {
    number: issue.number,
    title: issue.title,
    state: issue.state,
    body: issue.body || "",
    authorLogin: issue.user?.login ?? "ghost",
    authorAvatarUrl: issue.user?.avatar_url ?? "",
    authorAssociation: issue.author_association,
    createdAt: issue.created_at,
    updatedAt: issue.updated_at,
    commentsCount: comments.length,
    labels: issue.labels.map((l) => ({ name: l.name, color: `#${l.color}`, description: l.description })),
    reactions,
    comments: comments.map(
      (cm): IssueComment => ({
        id: cm.id,
        authorLogin: cm.user?.login ?? "ghost",
        authorAvatarUrl: cm.user?.avatar_url ?? "",
        body: cm.body,
        createdAt: cm.created_at,
        updatedAt: cm.updated_at,
        authorAssociation: cm.author_association,
      })
    ),
  };

  return c.json(detail);
});

// Create issue
issues.post("/:repo/issues", async (c) => {
  const owner = requireOwner(c.env);
  const repoName = validateRepoName(c.req.param("repo"));
  const token = requireUserToken(c);
  await ensurePublicRepo(c, repoName);

  const body = (await c.req.json()) as { title?: string; body?: string };
  const title = body.title?.trim();
  if (!title) throw new ApiError(400, "Issue title is required");

  const created = await githubRest<{ number: number; title: string; state: "open" | "closed" }>(
    c,
    `/repos/${owner}/${repoName}/issues`,
    {
      method: "POST",
      token,
      bypassCache: true,
      body: { title, body: body.body || "" },
    }
  );
  return c.json(created, 201);
});

// Comment on issue (also works for general PR comments)
issues.post("/:repo/issues/:number/comments", async (c) => {
  const owner = requireOwner(c.env);
  const repoName = validateRepoName(c.req.param("repo"));
  const num = Number(c.req.param("number"));
  if (!Number.isInteger(num) || num <= 0) throw new ApiError(400, "Invalid issue number");
  const token = requireUserToken(c);
  await ensurePublicRepo(c, repoName);

  const payload = (await c.req.json()) as { body?: string };
  const text = payload.body?.trim();
  if (!text) throw new ApiError(400, "Comment body is required");

  const created = await githubRest<{
    id: number;
    body: string;
    created_at: string;
    updated_at: string;
    author_association: string;
    user: { login: string; avatar_url: string };
  }>(c, `/repos/${owner}/${repoName}/issues/${num}/comments`, {
    method: "POST",
    token,
    bypassCache: true,
    body: { body: text },
  });

  return c.json(
    {
      id: created.id,
      authorLogin: created.user.login,
      authorAvatarUrl: created.user.avatar_url,
      body: created.body,
      createdAt: created.created_at,
      updatedAt: created.updated_at,
      authorAssociation: created.author_association,
    },
    201
  );
});

// Update issue state (open / closed)
issues.patch("/:repo/issues/:number", async (c) => {
  const owner = requireOwner(c.env);
  const repoName = validateRepoName(c.req.param("repo"));
  const num = Number(c.req.param("number"));
  if (!Number.isInteger(num) || num <= 0) throw new ApiError(400, "Invalid issue number");
  const token = requireUserToken(c);
  await ensurePublicRepo(c, repoName);

  const payload = (await c.req.json()) as { state?: "open" | "closed" };
  if (payload.state !== "open" && payload.state !== "closed") {
    throw new ApiError(400, "State must be 'open' or 'closed'");
  }

  const updated = await githubRest<{ number: number; state: "open" | "closed" }>(
    c,
    `/repos/${owner}/${repoName}/issues/${num}`,
    {
      method: "PATCH",
      token,
      bypassCache: true,
      body: { state: payload.state },
    }
  );
  return c.json(updated);
});

// Toggle reaction on an issue
issues.post("/:repo/issues/:number/reactions", async (c) => {
  const owner = requireOwner(c.env);
  const repoName = validateRepoName(c.req.param("repo"));
  const num = Number(c.req.param("number"));
  if (!Number.isInteger(num) || num <= 0) throw new ApiError(400, "Invalid issue number");
  const token = requireUserToken(c);
  const viewerLogin = c.get("session")!.user.login;
  await ensurePublicRepo(c, repoName);

  const payload = (await c.req.json()) as { content?: ReactionSummary["content"] };
  if (!payload.content || !REACTION_KEYS.includes(payload.content)) {
    throw new ApiError(400, "Unsupported reaction content");
  }

  const existing = await githubRest<Array<{ id: number; content: string; user: { login: string } | null }>>(
    c,
    `/repos/${owner}/${repoName}/issues/${num}/reactions?content=${encodeURIComponent(payload.content)}&per_page=100`,
    { token, bypassCache: true }
  );
  const mine = existing.find((r) => r.user?.login === viewerLogin);

  if (mine) {
    await githubRest(c, `/repos/${owner}/${repoName}/issues/${num}/reactions/${mine.id}`, {
      method: "DELETE",
      token,
      bypassCache: true,
    });
    return c.json({ reacted: false });
  }

  await githubRest(c, `/repos/${owner}/${repoName}/issues/${num}/reactions`, {
    method: "POST",
    token,
    bypassCache: true,
    body: { content: payload.content },
  });
  return c.json({ reacted: true }, 201);
});

export default issues;
