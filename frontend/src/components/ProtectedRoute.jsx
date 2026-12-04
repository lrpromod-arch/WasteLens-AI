import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';

export default function ProtectedRoute({ adminOnly = false }) {
  const { loading, user, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">Checking access…</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (adminOnly && !isAdmin) return <Navigate to="/forbidden" replace />;
  return <Outlet />;
}