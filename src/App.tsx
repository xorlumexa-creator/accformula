import { lazy, Suspense, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { TelemetryProvider } from "./context/TelemetryContext";
import { ThemeProvider } from "./components/theme-provider";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import { ProjectsProvider, useProjects } from "./hooks/useProjects";
import AppLayout from "./components/AppLayout";
import LoadingScreen from "./components/LoadingScreen";
import VerifyEmailScreen from "./components/VerifyEmailScreen";
import LandingPage from "./pages/LandingPage";
import AuthPage from "./pages/AuthPage";
import HomePage from "./pages/HomePage";
import NewProjectPage from "./pages/NewProjectPage";
import ProjectDashboardPage from "./pages/ProjectDashboardPage";
import PlanPage from "./pages/PlanPage";
import FeedbackPage from "./pages/FeedbackPage";
import PricingPage from "./pages/PricingPage";
import NotFound from "./pages/NotFound";
import { browserStorage, peekConnectReq } from "./lib/claudeConnector";

// Heavier pages load on demand; AppLayout shows the animated loading screen while they arrive.
const UploadPage = lazy(() => import("./pages/UploadPage"));
const ImportDesignPage = lazy(() => import("./pages/ImportDesignPage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const LapCalculatorPage = lazy(() => import("./pages/LapCalculatorPage"));
const FEAAnalysisPage = lazy(() => import("./pages/FEAAnalysisPage"));
const AssemblyBuilderPage = lazy(() => import("./pages/AssemblyBuilderPage"));
const AssemblyStudioPage = lazy(() => import("./pages/AssemblyStudioPage"));
const PartsPage = lazy(() => import("./pages/PartsPage"));
const DesignGuidePage = lazy(() => import("./pages/DesignGuidePage"));
const CodeSectionPage = lazy(() => import("./pages/CodeSectionPage"));
const ICWirePage = lazy(() => import("./pages/ICWirePage"));
const ConnectClaudePage = lazy(() => import("./pages/ConnectClaudePage"));

const queryClient = new QueryClient();

/**
 * Signed out  -> always the landing page (at "/" it IS the landing page; any other link goes to "/").
 * Signed in but email not verified yet -> the verify screen.
 * Signed in at "/" with a Claude approval waiting (the person had to sign in first) -> straight back to that approval.
 */
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, signOut } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen message="Opening Dynaxor" />;
  if (!user) return location.pathname === "/" ? <LandingPage /> : <Navigate to="/" replace />;
  if (!user.email_confirmed_at) {
    return <VerifyEmailScreen email={user.email ?? ""} onBack={signOut} backLabel="Sign out" />;
  }
  if (location.pathname === "/") {
    const waiting = peekConnectReq(browserStorage(), Date.now());
    if (waiting) return <Navigate to={`/connect-claude?req=${encodeURIComponent(waiting)}`} replace />;
  }
  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen message="Opening Dynaxor" />;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Pages that belong to a project. Without an open project there is nothing to show, so go Home. */
function RequireProject() {
  const { projectsLoading, activeProjectId, lastProjectId, enterProject } = useProjects();

  useEffect(() => {
    if (!projectsLoading && !activeProjectId && lastProjectId) enterProject(lastProjectId);
  }, [projectsLoading, activeProjectId, lastProjectId, enterProject]);

  if (projectsLoading) return <LoadingScreen fullScreen={false} message="Opening your project" />;
  if (!activeProjectId) {
    return lastProjectId ? <LoadingScreen fullScreen={false} message="Opening your project" /> : <Navigate to="/" replace />;
  }
  return <Outlet />;
}

function CatchAll() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen message="Opening Dynaxor" />;
  if (!user) return <Navigate to="/" replace />;
  return <NotFound />;
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" storageKey="dynaxor-theme" disableTransitionOnChange>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <ProjectsProvider>
            <TelemetryProvider>
              <Toaster />
              <Sonner />
              <BrowserRouter>
                <Suspense fallback={<LoadingScreen message="Loading" />}>
                  <Routes>
                    <Route path="/auth" element={<PublicRoute><AuthPage /></PublicRoute>} />
                    {/* Claude sends people here to allow a connection; the page handles sign-in itself */}
                    <Route path="/connect-claude" element={<ConnectClaudePage />} />

                    <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
                      {/* always available */}
                      <Route path="/" element={<HomePage />} />
                      <Route path="/new-project" element={<NewProjectPage />} />
                      <Route path="/project/:projectId" element={<ProjectDashboardPage />} />
                      <Route path="/fea" element={<FEAAnalysisPage />} />
                      <Route path="/pricing" element={<PricingPage />} />
                      <Route path="/feedback" element={<FeedbackPage />} />

                      {/* project pages: each works on the project that is open */}
                      <Route element={<RequireProject />}>
                        <Route path="/plan" element={<PlanPage />} />
                        <Route path="/parts" element={<PartsPage />} />
                        <Route path="/design-guide/:partId" element={<DesignGuidePage />} />
                        <Route path="/import-design" element={<ImportDesignPage />} />
                        <Route path="/assembly-studio" element={<AssemblyStudioPage />} />
                        <Route path="/assembly" element={<AssemblyBuilderPage />} />
                        <Route path="/upload" element={<UploadPage />} />
                        <Route path="/lap-calculator" element={<LapCalculatorPage />} />
                        <Route path="/chat" element={<ChatPage />} />
                        <Route path="/code-section" element={<CodeSectionPage />} />
                        <Route path="/ic-wire" element={<ICWirePage />} />
                      </Route>
                    </Route>

                    {/* old addresses */}
                    <Route path="/project-plan" element={<Navigate to="/new-project" replace />} />
                    <Route path="/onboarding" element={<Navigate to="/" replace />} />
                    <Route path="/welcome" element={<Navigate to="/" replace />} />

                    <Route path="*" element={<CatchAll />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </TelemetryProvider>
          </ProjectsProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
