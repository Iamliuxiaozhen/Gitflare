import { Hono } from "hono";
import type { ProfileData, RepoSummary } from "../../shared/types";
import { requireOwner } from "../lib/constants";
import type { AppEnv } from "../lib/env";
import { githubGraphQL, githubRest } from "../lib/github";

const profile = new Hono<AppEnv>();

const PROFILE_QUERY = `
  query ProfileOverview($login: String!) {
    user(login: $login) {
      login
      name
      avatarUrl
      bio
      location
      websiteUrl
      company
      followers { totalCount }
      following { totalCount }
      pinnedItems(first: 6, types: [REPOSITORY]) {
        nodes {
          ... on Repository {
            name
            isPrivate
            description
            stargazerCount
            viewerHasStarred
            updatedAt
            homepageUrl
            isArchived
            defaultBranchRef { name }
            primaryLanguage { name color }
            licenseInfo { spdxId }
            issues(states: OPEN) { totalCount }
            repositoryTopics(first: 8) { nodes { topic { name } } }
          }
        }
      }
      repositories(first: 100, privacy: PUBLIC, ownerAffiliations: OWNER, orderBy: { field: UPDATED_AT, direction: DESC }) {
        nodes {
          name
          isPrivate
          description
          stargazerCount
          viewerHasStarred
          updatedAt
          homepageUrl
          isArchived
          defaultBranchRef { name }
          primaryLanguage { name color }
          licenseInfo { spdxId }
          issues(states: OPEN) { totalCount }
          repositoryTopics(first: 8) { nodes { topic { name } } }
        }
      }
    }
    profileRepo: repository(owner: $login, name: $login) {
      isPrivate
      object(expression: "HEAD:README.md") {
        ... on Blob { text }
      }
    }
  }
`;

interface GqlRepoNode {
  name: string;
  isPrivate: boolean;
  description: string | null;
  stargazerCount: number;
  viewerHasStarred: boolean;
  updatedAt: string;
  homepageUrl: string | null;
  isArchived: boolean;
  defaultBranchRef: { name: string } | null;
  primaryLanguage: { name: string; color: string | null } | null;
  licenseInfo: { spdxId: string | null } | null;
  issues: { totalCount: number };
  repositoryTopics: { nodes: Array<{ topic: { name: string } }> };
}

function mapGqlRepo(n: GqlRepoNode, pinned = false): RepoSummary {
  return {
    name: n.name,
    description: n.description,
    language: n.primaryLanguage?.name ?? null,
    languageColor: n.primaryLanguage?.color ?? null,
    stars: n.stargazerCount,
    starred: Boolean(n.viewerHasStarred),
    defaultBranch: n.defaultBranchRef?.name || "main",
    license: n.licenseInfo?.spdxId && n.licenseInfo.spdxId !== "NOASSERTION" ? n.licenseInfo.spdxId : null,
    updatedAt: n.updatedAt,
    homepage: n.homepageUrl || null,
    topics: n.repositoryTopics.nodes.map((t) => t.topic.name),
    openIssuesCount: n.issues.totalCount,
    archived: n.isArchived,
    pinned,
  };
}

profile.get("/", async (c) => {
  const owner = requireOwner(c.env);
  const hasToken = Boolean(c.get("session")?.accessToken || c.env.GITHUB_PUBLIC_READ_TOKEN);

  if (hasToken) {
    const data = await githubGraphQL<{
      user: {
        login: string;
        name: string | null;
        avatarUrl: string;
        bio: string | null;
        location: string | null;
        websiteUrl: string | null;
        company: string | null;
        followers: { totalCount: number };
        following: { totalCount: number };
        pinnedItems: { nodes: Array<GqlRepoNode | null> };
        repositories: { nodes: Array<GqlRepoNode | null> };
      };
      profileRepo: { isPrivate: boolean; object: { text?: string } | null } | null;
    }>(c, PROFILE_QUERY, { login: owner }, { cacheTtlSec: 60 });

    const pinnedNames = new Set(
      data.user.pinnedItems.nodes.filter((n): n is GqlRepoNode => Boolean(n && !n.isPrivate)).map((n) => n.name)
    );
    const pinnedRepos = data.user.pinnedItems.nodes
      .filter((n): n is GqlRepoNode => Boolean(n && !n.isPrivate))
      .map((n) => mapGqlRepo(n, true));
    const repos = data.user.repositories.nodes
      .filter((n): n is GqlRepoNode => Boolean(n && !n.isPrivate))
      .map((n) => mapGqlRepo(n, pinnedNames.has(n.name)));

    const result: ProfileData = {
      login: data.user.login,
      name: data.user.name,
      avatarUrl: data.user.avatarUrl,
      bio: data.user.bio,
      location: data.user.location,
      websiteUrl: data.user.websiteUrl || null,
      company: data.user.company,
      followers: data.user.followers.totalCount,
      following: data.user.following.totalCount,
      profileReadme: data.profileRepo && !data.profileRepo.isPrivate ? (data.profileRepo.object?.text ?? null) : null,
      pinnedRepos,
      repos,
    };
    return c.json(result);
  }

  // Fallback to REST if no PAT is set yet during local unauthenticated smoke testing
  const [user, restRepos] = await Promise.all([
    githubRest<{
      login: string;
      name: string | null;
      avatar_url: string;
      bio: string | null;
      location: string | null;
      blog: string | null;
      company: string | null;
      followers: number;
      following: number;
    }>(c, `/users/${owner}`, { cacheTtlSec: 60 }),
    githubRest<
      Array<{
        name: string;
        private: boolean;
        description: string | null;
        language: string | null;
        stargazers_count: number;
        default_branch: string;
        license: { spdx_id: string | null } | null;
        updated_at: string;
        homepage: string | null;
        topics?: string[];
        open_issues_count: number;
        archived: boolean;
      }>
    >(c, `/users/${owner}/repos?type=owner&sort=updated&per_page=100`, { cacheTtlSec: 60 }),
  ]);

  const repos: RepoSummary[] = restRepos
    .filter((r) => !r.private)
    .map((r) => ({
      name: r.name,
      description: r.description,
      language: r.language,
      languageColor: null,
      stars: r.stargazers_count,
      starred: false,
      defaultBranch: r.default_branch || "main",
      license: r.license?.spdx_id && r.license.spdx_id !== "NOASSERTION" ? r.license.spdx_id : null,
      updatedAt: r.updated_at,
      homepage: r.homepage || null,
      topics: r.topics ?? [],
      openIssuesCount: r.open_issues_count,
      archived: r.archived,
    }));

  const result: ProfileData = {
    login: user.login,
    name: user.name,
    avatarUrl: user.avatar_url,
    bio: user.bio,
    location: user.location,
    websiteUrl: user.blog || null,
    company: user.company,
    followers: user.followers,
    following: user.following,
    profileReadme: null,
    pinnedRepos: repos.slice(0, 4),
    repos,
  };
  return c.json(result);
});

export default profile;
