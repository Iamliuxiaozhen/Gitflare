import { useEffect, useRef } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router";
import type { SsrInitialData } from "../shared/types";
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
import { SetupGuidePage } from "./pages/SetupGuidePage";

function RepoCatchAll() {
  const { repo, "*": rest } = useParams();
  const { site } = useApp();
  if (site.owner && repo?.toLowerCase() === site.owner.toLowerCase() && rest) {
    return <Navigate to={`/${rest}`} replace />;
  }
  return <Navigate to={repo ? `/${encodeURIComponent(repo)}` : "/"} replace />;
}

function HomeRoute() {
  const { site, authLoading } = useApp();
  if (!authLoading && !site.configured) {
    return <SetupGuidePage />;
  }
  return <ProfilePage />;
}

function RepoOrOwnerProfile() {
  const { repo } = useParams();
  const location = useLocation();
  const { site, authLoading } = useApp();
  if (!authLoading && !site.configured) {
    return <SetupGuidePage />;
  }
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

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRoute />} />
      <Route path="/_setup" element={<SetupGuidePage />} />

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
  );
}

function SsrNavigationWatcher() {
  const location = useLocation();
  const { clearSsrData } = useApp();
  const initialPathRef = useRef(location.pathname);

  useEffect(() => {
    if (location.pathname !== initialPathRef.current) {
      clearSsrData();
    }
  }, [location.pathname, clearSsrData]);

  return null;
}

export function App({ initialData = null }: { initialData?: SsrInitialData | null }) {
  return (
    <AppProvider initialData={initialData}>
      <BrowserRouter>
        <SsrNavigationWatcher />
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  );
}
