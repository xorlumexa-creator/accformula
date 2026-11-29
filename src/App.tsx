import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { TelemetryProvider } from "./context/TelemetryContext";
import { ThemeProvider } from "./components/theme-provider";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import AppLayout from "./components/AppLayout";
import Index from "./pages/Index";
import UploadPage from "./pages/UploadPage";
import ImportDesignPage from "./pages/ImportDesignPage";
import ChatPage from "./pages/ChatPage";
import LapCalculatorPage from "./pages/LapCalculatorPage";
import FEAAnalysisPage from "./pages/FEAAnalysisPage";
import AssemblyBuilderPage from "./pages/AssemblyBuilderPage";
import AssemblyStudioPage from "./pages/AssemblyStudioPage";
import AuthPage from "./pages/AuthPage";
import OnboardingPage from "./pages/OnboardingPage";
import ProjectPlanPage from "./pages/ProjectPlanPage";
import PartsPage from "./pages/PartsPage";
import DesignGuidePage from "./pages/DesignGuidePage";
import NotFound from "./pages/NotFound";
import CodeSectionPage from "./pages/CodeSectionPage";
import ICWirePage from "./pages/ICWirePage";
import PricingPage from "./pages/PricingPage";
import LandingPage from "./pages/LandingPage";

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" storageKey="dynaxor-theme" disableTransitionOnChange>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <TelemetryProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <Routes>
                <Route path="/welcome" element={<LandingPage />} />
                <Route path="/auth" element={<PublicRoute><AuthPage /></PublicRoute>} />
                <Route path="/onboarding" element={<ProtectedRoute><OnboardingPage /></ProtectedRoute>} />
                <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
                  <Route path="/" element={<Index />} />
                  <Route path="/upload" element={<UploadPage />} />
                  <Route path="/import-design" element={<ImportDesignPage />} />
                  <Route path="/chat" element={<ChatPage />} />
                  <Route path="/lap-calculator" element={<LapCalculatorPage />} />
                  <Route path="/fea" element={<FEAAnalysisPage />} />
                  <Route path="/assembly" element={<AssemblyBuilderPage />} />
                  <Route path="/assembly-studio" element={<AssemblyStudioPage />} />
                  <Route path="/project-plan" element={<ProjectPlanPage />} />
                  <Route path="/parts" element={<PartsPage />} />
                  <Route path="/design-guide/:partId" element={<DesignGuidePage />} />
                  <Route path="/code-section" element={<CodeSectionPage />} />
                  <Route path="/ic-wire" element={<ICWirePage />} />
                  <Route path="/pricing" element={<PricingPage />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </BrowserRouter>
          </TelemetryProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
