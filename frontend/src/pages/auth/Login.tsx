import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/stores/auth';
import { Spinner } from '@/components/Spinner';
import { apiErrorMessage } from '@/lib/format';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const login = useAuth((s) => s.login);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(username, password);
      const next = (location.state as { from?: string })?.from ?? '/';
      navigate(next, { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 to-slate-100 p-4">
      <form onSubmit={onSubmit} className="card w-full max-w-md p-8">
        <h1 className="mb-1 text-2xl font-bold text-slate-900">CHAUTARI</h1>
        <p className="mb-6 text-sm text-slate-500">Sign in to your account.</p>
        {error && (
          <div className="mb-4 rounded-md bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
        )}
        <label className="label">Username</label>
        <input
          className="input mb-3"
          autoFocus
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <label className="label">Password</label>
        <input
          type="password"
          className="input mb-5"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button type="submit" className="btn-primary w-full" disabled={loading}>
          {loading ? <Spinner className="h-4 w-4" /> : 'Sign in'}
        </button>
        <p className="mt-5 text-center text-xs text-slate-500">
          Accounts are issued by your campus administrator.
          <br />
          Don&apos;t have one? Contact your Staff lead.
        </p>
      </form>
    </div>
  );
}
