import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { confirmPasswordReset } from '../services/api';

export default function ResetPasswordView() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [updated, setUpdated] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (password !== confirmation) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await confirmPasswordReset(token, password);
      setUpdated(true);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.detail
          || requestError.message
          || 'Could not reset the password.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">WasteLens 0.1</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Reset your password</h1>
      {updated ? (
        <>
          <p role="status" className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            Your password has been updated. Sign in with your new password.
          </p>
          <p className="mt-5 text-center text-sm text-slate-500">
            <Link className="font-semibold text-emerald-700" to="/login">Back to sign in</Link>
          </p>
        </>
      ) : !token ? (
        <>
          <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            This password reset link is missing its token.
          </p>
          <p className="mt-5 text-center text-sm text-slate-500">
            <Link className="font-semibold text-emerald-700" to="/forgot-password">Request another reset link</Link>
          </p>
        </>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            New password
            <input
              required
              minLength={12}
              maxLength={72}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Confirm new password
            <input
              required
              minLength={12}
              maxLength={72}
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
          <button disabled={busy} className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold text-white disabled:opacity-60">
            {busy ? 'Please wait…' : 'Update password'}
          </button>
        </form>
      )}
    </div>
  );
}
