import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router";
import { AppProvider, useApp } from "./context/AppContext";
import { CodePage } from "./pages/CodePage";
import { CommitDetailPage } from "./pages/CommitDetailPage";
import { CommitsPage } from "./pages/CommitsPage";
import { IssueDetailPage } from "./pages/IssueDetailPage";
import { IssuesListPage } from "./pages/IssuesListPage";
import { NewIssuePage } from "./pages/NewIssuePage";
import { ProfilePage } from "./pages/ProfilePage";
import { PullDetailPage } from "./pages/PullDetailPage";
import { PullsListPage } from "./pages/PullsListPage";
import { ReleasesPage } from "./pages/ReleasesPage";
import { RepoLayout } from "./pages/RepoLayout";

function RepoCatchAll() {
  const { repo, "*": rest } = useParams();
  const { site } = useApp();
  if (site.owner && repo?.toLowerCase() === site.owner.toLowerCase() && rest) {
    return <Navigate to={`/${rest}`} replace />;
  }
  return <Navigate to={repo ? `/${encodeURIComponent(repo)}` : "/"} replace />;
}

function RepoOrOwnerProfile() {
  const { repo } = useParams();
  const location = useLocation();
  const { site } = useApp();
  const segments = location.pathname.split("/").filter(Boolean);
  if (
    site.owner &&
    segments.length === 1 &&
    repo?.toLowerCase() === site.owner.toLowerCase()
  ) {
    return <ProfilePage />;
  }
  return <RepoLayout />;
}

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<ProfilePage />} />

          <Route path="/:repo" element={<RepoOrOwnerProfile />}>
            <Route index element={<CodePage mode="root" />} />
            <Route path="tree/:ref" element={<CodePage mode="tree" />} />
            <Route path="tree/:ref/*" element={<CodePage mode="tree" />} />
            <Route path="blob/:ref/*" element={<CodePage mode="blob" />} />
            <Route path="commits" element={<CommitsPage />} />
            <Route path="commits/:ref" element={<CommitsPage />} />
            <Route path="commit/:sha" element={<CommitDetailPage />} />
            <Route path="issues" element={<IssuesListPage />} />
            <Route path="issues/new" element={<NewIssuePage />} />
            <Route path="issues/:number" element={<IssueDetailPage />} />
            <Route path="pulls" element={<PullsListPage />} />
            <Route path="pull/:number" element={<PullDetailPage initialTab="conversation" />} />
            <Route path="pull/:number/commits" element={<PullDetailPage initialTab="commits" />} />
            <Route path="pull/:number/files" element={<PullDetailPage initialTab="files" />} />
            <Route path="releases" element={<ReleasesPage />} />
            <Route path="*" element={<RepoCatchAll />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
