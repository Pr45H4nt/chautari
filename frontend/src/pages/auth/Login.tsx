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
    <div className="flex min-h-screen items-center justify-center bg-board-900 p-4">
      <div className="flex w-full max-w-[360px] flex-col items-center">
        <div className="font-deva text-lg text-chalk-faint">चौतारी</div>
        <div className="font-serif text-[52px] leading-[1.1] text-amber">Chautari</div>
        <div className="mt-2 text-center text-sm text-chalk-quiet">The campus notice board.</div>

        <form onSubmit={onSubmit} className="mt-8 flex w-full flex-col gap-2.5">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {error}
            </div>
          )}
          <div>
            <label className="label" htmlFor="username">
              Username
            </label>
            <input
              id="username"
              className="input"
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              className="input"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn-primary mt-1.5 w-full" disabled={loading}>
            {loading ? <Spinner className="h-4 w-4 text-board-900" /> : 'Sign in'}
          </button>
          <div className="text-center text-xs text-chalk-faint">
            Forgot your password? Ask your CR or campus staff.
          </div>
        </form>

        <div className="mt-6 text-[11.5px] uppercase tracking-[.04em] text-chalk-faint">
          Patan Multiple Campus · Pilot
        </div>
        <div className="mt-6 text-[12.5px] text-chalk-faint">Patan Multiple Campus</div>
      </div>
    </div>
  );
}
