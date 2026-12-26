import { lazy, Suspense } from "react";
import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { useAuth } from "./context/useAuth";
import { useLocation } from "react-router-dom";
import { ToastProvider } from "./ui/Toast";
import ErrorBoundary from "./ui/ErrorBoundary";
import HelpBot from "./components/HelpBot";
import WakeBanner from "./components/WakeBanner";
import DemoBanner from "./components/DemoBanner";
import AdminRoute from "./layout/AdminRoute";
// Not lazy: it is the first page a visitor sees, and waiting for a second request delayed it.
import Landing from "./pages/Landing";

const Login = lazy(() => import("./pages/Login"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const MockExam = lazy(() => import("./pages/MockExam"));
const Plan = lazy(() => import("./pages/Plan"));
const Daily = lazy(() => import("./pages/Daily"));
const Profile = lazy(() => import("./pages/Profile"));
const Report = lazy(() => import("./pages/Report"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const Admin = lazy(() => import("./pages/Admin"));
// The living style guide. Not linked from anywhere: open /#/design.
const DesignGuide = lazy(() => import("./pages/DesignGuide"));

function ProtectedRoute({ children }) {
  const { user, checking } = useAuth();

  if (checking) {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center">
        <span className="w-2.5 h-2.5 rounded-full bg-helix-teal inline-block animate-pulse" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

// Each page is its own error boundary, keyed by the path, so one broken page never blanks the app.
function RouteBoundary({ children }) {
  const location = useLocation();
  return <ErrorBoundary resetKey={location.pathname}>{children}</ErrorBoundary>;
}

export default function App() {
  return (
    <HashRouter>
      <ToastProvider>
      <AuthProvider>
        <Suspense
          fallback={
            <div className="min-h-screen bg-paper flex items-center justify-center">
              <span className="w-2.5 h-2.5 rounded-full bg-helix-teal inline-block animate-pulse" />
            </div>
          }
        >
          <DemoBanner />
          <RouteBoundary>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/design" element={<DesignGuide />} />
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/mock"
              element={
                <ProtectedRoute>
                  <MockExam />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/plan"
              element={
                <ProtectedRoute>
                  <Plan />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/onboarding"
              element={
                <ProtectedRoute>
                  <Onboarding />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/report"
              element={
                <ProtectedRoute>
                  <Report />
                </ProtectedRoute>
              }
            />
            {/* Addresses people may type or have bookmarked. The report used to be part of /app. */}
            <Route path="/report" element={<Navigate to="/app/report" replace />} />
            <Route path="/app/score" element={<Navigate to="/app/report" replace />} />
            <Route path="/app/dashboard" element={<Navigate to="/app" replace />} />
            <Route
              path="/app/admin"
              element={
                <AdminRoute>
                  <Admin />
                </AdminRoute>
              }
            />
            <Route
              path="/app/daily"
              element={
                <ProtectedRoute>
                  <Daily />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </RouteBoundary>
          <HelpBot />
        </Suspense>
        <WakeBanner />
      </AuthProvider>
      </ToastProvider>
    </HashRouter>
  );
}
