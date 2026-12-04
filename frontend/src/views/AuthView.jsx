import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';

export default function AuthView({ mode = 'login' }) {
  const isLogin = mode === 'login';
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn } = useAuth();
  const [form, setForm] = useState({ username_or_email: '', username: '', email: '', password: '', full_name: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isLogin) {
        await signIn({ username_or_email: form.username_or_email, password: form.password });
      } else {
        const response = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: form.username, email: form.email, password: form.password, full_name: form.full_name }),
        });
        if (!response.ok) {
          const responseText = await response.text();
          let detail;
          try {
            const payload = responseText ? JSON.parse(responseText) : null;
            detail = payload?.detail;
          } catch (parseError) {
            if (!(parseError instanceof SyntaxError)) throw parseError;
          }
          throw new Error(typeof detail === 'string' ? detail : `Registration failed (${response.status}).`);
        }
        await signIn({ username_or_email: form.username, password: form.password });
      }
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">WasteLens 0.1</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">{isLogin ? 'Sign in' : 'Create your account'}</h1>
      <p className="mt-1 text-sm text-slate-500">{isLogin ? 'Access your reports and authorized tools.' : 'Register as a citizen reporter.'}</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        {isLogin ? (
          <label className="block text-sm font-medium text-slate-700">Username or email<input required value={form.username_or_email} onChange={update('username_or_email')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
        ) : (
          <>
            <label className="block text-sm font-medium text-slate-700">Username<input required minLength={3} value={form.username} onChange={update('username')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
            <label className="block text-sm font-medium text-slate-700">Email<input required type="email" value={form.email} onChange={update('email')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
            <label className="block text-sm font-medium text-slate-700">Full name (optional)<input value={form.full_name} onChange={update('full_name')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          </>
        )}
        <label className="block text-sm font-medium text-slate-700">Password<input required minLength={isLogin ? 1 : 12} maxLength={isLogin ? undefined : 72} type="password" value={form.password} onChange={update('password')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
        {isLogin && <div className="-mt-2 text-right text-sm"><Link className="font-semibold text-emerald-700" to="/forgot-password">Forgot password?</Link></div>}
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold text-white disabled:opacity-60">{busy ? 'Please wait…' : isLogin ? 'Sign in' : 'Register'}</button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">{isLogin ? <>Need an account? <Link className="font-semibold text-emerald-700" to="/register">Register</Link></> : <>Already registered? <Link className="font-semibold text-emerald-700" to="/login">Sign in</Link></>}</p>
    </div>
  );
}