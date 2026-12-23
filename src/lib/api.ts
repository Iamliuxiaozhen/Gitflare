import type {
  AuthMeResponse,
  BlobResponse,
  CommitDetail,
  CommitFileChange,
  CommitSummary,
  IssueComment,
  IssueDetail,
  IssueSummary,
  ProfileData,
  PullDetail,
  PullSummary,
  ReactionSummary,
  ReleaseItem,
  RepoDetail,
  TreeResponse,
} from "../../shared/types";

export class ApiClientError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("X-Requested-With", "fetch");
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, { ...init, headers, credentials: "same-origin" });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err.error) msg = err.error;
    } catch {
      // keep fallback message
    }
    throw new ApiClientError(res.status, msg);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  getAuthMe: () => request<AuthMeResponse>("/api/auth/me"),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  getProfile: () => request<ProfileData>("/api/profile"),

  getRepo: (repo: string) => request<RepoDetail>(`/api/repos/${encodeURIComponent(repo)}`),

  getTree: (repo: string, ref: string, path = "") => {
    const qs = new URLSearchParams();
    if (ref) qs.set("ref", ref);
    if (path) qs.set("path", path);
    return request<TreeResponse>(`/api/repos/${encodeURIComponent(repo)}/tree?${qs.toString()}`);
  },

  getBlob: (repo: string, ref: string, path: string) => {
    const qs = new URLSearchParams({ ref, path });
    return request<BlobResponse>(`/api/repos/${encodeURIComponent(repo)}/blob?${qs.toString()}`);
  },

  getCommits: (repo: string, ref: string, page = 1) => {
    const qs = new URLSearchParams({ ref, page: String(page) });
    return request<{ ref: string; page: number; commits: CommitSummary[] }>(
      `/api/repos/${encodeURIComponent(repo)}/commits?${qs.toString()}`
    );
  },

  getCommitDetail: (repo: string, sha: string) =>
    request<CommitDetail>(`/api/repos/${encodeURIComponent(repo)}/commits/${encodeURIComponent(sha)}`),

  getReleases: (repo: string) =>
    request<{ releases: ReleaseItem[] }>(`/api/repos/${encodeURIComponent(repo)}/releases`),

  starRepo: (repo: string) =>
    request<{ starred: boolean }>(`/api/repos/${encodeURIComponent(repo)}/star`, { method: "PUT" }),

  unstarRepo: (repo: string) =>
    request<{ starred: boolean }>(`/api/repos/${encodeURIComponent(repo)}/star`, { method: "DELETE" }),

  getIssues: (repo: string, state: "open" | "closed" | "all" = "open", page = 1) => {
    const qs = new URLSearchParams({ state, page: String(page) });
    return request<{ issues: IssueSummary[]; page: number }>(
      `/api/repos/${encodeURIComponent(repo)}/issues?${qs.toString()}`
    );
  },

  getIssueDetail: (repo: string, num: number) =>
    request<IssueDetail>(`/api/repos/${encodeURIComponent(repo)}/issues/${num}`),

  createIssue: (repo: string, title: string, body: string) =>
    request<{ number: number; title: string; state: "open" | "closed" }>(
      `/api/repos/${encodeURIComponent(repo)}/issues`,
      { method: "POST", body: JSON.stringify({ title, body }) }
    ),

  createIssueComment: (repo: string, num: number, body: string) =>
    request<IssueComment>(`/api/repos/${encodeURIComponent(repo)}/issues/${num}/comments`, {
      method: "POST",
      body: JSON.stringify({ body }),
    }),

  updateIssueState: (repo: string, num: number, state: "open" | "closed") =>
    request<{ number: number; state: "open" | "closed" }>(
      `/api/repos/${encodeURIComponent(repo)}/issues/${num}`,
      { method: "PATCH", body: JSON.stringify({ state }) }
    ),

  toggleIssueReaction: (repo: string, num: number, content: ReactionSummary["content"]) =>
    request<{ reacted: boolean }>(`/api/repos/${encodeURIComponent(repo)}/issues/${num}/reactions`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),

  getPulls: (repo: string, state: "open" | "closed" | "all" = "open", page = 1) => {
    const qs = new URLSearchParams({ state, page: String(page) });
    return request<{ pulls: PullSummary[]; page: number }>(
      `/api/repos/${encodeURIComponent(repo)}/pulls?${qs.toString()}`
    );
  },

  getPullDetail: (repo: string, num: number) =>
    request<PullDetail>(`/api/repos/${encodeURIComponent(repo)}/pulls/${num}`),

  getPullFiles: (repo: string, num: number) =>
    request<{ files: CommitFileChange[] }>(`/api/repos/${encodeURIComponent(repo)}/pulls/${num}/files`),

  addInlineReviewComment: (
    repo: string,
    num: number,
    payload: {
      pullRequestId: string;
      pendingReviewId: string | null;
      mode: "pending" | "single";
      path: string;
      body: string;
      line: number;
      startLine: number | null;
      side: "LEFT" | "RIGHT";
    }
  ) =>
    request<{ ok: boolean; pendingReviewId?: string }>(
      `/api/repos/${encodeURIComponent(repo)}/pulls/${num}/reviews/comments`,
      { method: "POST", body: JSON.stringify(payload) }
    ),

  replyReviewThread: (
    repo: string,
    num: number,
    threadId: string,
    payload: { body: string; mode: "pending" | "single"; pullRequestId: string; pendingReviewId: string | null }
  ) =>
    request<{ ok: boolean }>(
      `/api/repos/${encodeURIComponent(repo)}/pulls/${num}/reviews/threads/${encodeURIComponent(threadId)}/replies`,
      { method: "POST", body: JSON.stringify(payload) }
    ),

  updateReviewComment: (repo: string, num: number, commentId: string, body: string) =>
    request<{ ok: boolean }>(
      `/api/repos/${encodeURIComponent(repo)}/pulls/${num}/reviews/comments/${encodeURIComponent(commentId)}`,
      { method: "PATCH", body: JSON.stringify({ body }) }
    ),

  deleteReviewComment: (repo: string, num: number, commentId: string) =>
    request<{ ok: boolean }>(
      `/api/repos/${encodeURIComponent(repo)}/pulls/${num}/reviews/comments/${encodeURIComponent(commentId)}`,
      { method: "DELETE" }
    ),

  resolveReviewThread: (repo: string, num: number, threadId: string, resolved: boolean) =>
    request<{ ok: boolean; isResolved: boolean }>(
      `/api/repos/${encodeURIComponent(repo)}/pulls/${num}/reviews/threads/${encodeURIComponent(threadId)}/resolve`,
      { method: "POST", body: JSON.stringify({ resolved }) }
    ),

  submitPullReview: (
    repo: string,
    num: number,
    payload: {
      pullRequestId: string;
      pendingReviewId: string | null;
      event: "COMMENT" | "APPROVE" | "REQUEST_CHANGES";
      body: string;
    }
  ) =>
    request<{ ok: boolean }>(`/api/repos/${encodeURIComponent(repo)}/pulls/${num}/reviews/submit`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  discardPendingReview: (repo: string, num: number, reviewId: string) =>
    request<{ ok: boolean }>(
      `/api/repos/${encodeURIComponent(repo)}/pulls/${num}/reviews/${encodeURIComponent(reviewId)}`,
      { method: "DELETE" }
    ),

  uploadImageToR2: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ key: string; url: string; mime: string; size: number }>("/api/uploads", {
      method: "POST",
      body: form,
    });
  },
};
