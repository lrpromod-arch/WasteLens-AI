import { lazy, Suspense, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './auth/AuthContext.jsx';

const CitizenCaptureView = lazy(() => import('./views/CitizenCaptureView'));
const AnalysisResultView = lazy(() => import('./views/AnalysisResultView'));
const AdminDashboardView = lazy(() => import('./views/AdminDashboardView'));
const AuthView = lazy(() => import('./views/AuthView'));
const AccessStateView = lazy(() => import('./views/AccessStateView'));
const ForgotPasswordView = lazy(() => import('./views/ForgotPasswordView'));
const ResetPasswordView = lazy(() => import('./views/ResetPasswordView'));

function RouteLoadingState() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
      Loading WasteLens workspace…
    </div>
  );
}

export default function App() {
  const [lastAnalysis, setLastAnalysis] = useState(null);

  return (
    <BrowserRouter>
      <AuthProvider>
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
        <Navbar />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Suspense fallback={<RouteLoadingState />}>
          <Routes>
            <Route path="/login" element={<AuthView mode="login" />} />
            <Route path="/register" element={<AuthView mode="register" />} />
            <Route path="/forgot-password" element={<ForgotPasswordView />} />
            <Route path="/reset-password" element={<ResetPasswordView />} />
            <Route path="/forbidden" element={<AccessStateView />} />
            <Route element={<ProtectedRoute />}>
            <Route
              path="/"
              element={<CitizenCaptureView onAnalysisComplete={setLastAnalysis} />}
            />
            <Route
              path="/analysis"
              element={<AnalysisResultView lastAnalysis={lastAnalysis} />}
            />
            <Route
              path="/analysis/:reportId"
              element={<AnalysisResultView lastAnalysis={lastAnalysis} />}
            />
            </Route>
            <Route element={<ProtectedRoute adminOnly />}>
              <Route path="/dashboard" element={<AdminDashboardView />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </main>
        <Footer />
      </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
