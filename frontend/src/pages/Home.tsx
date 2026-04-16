import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { bubbles, forums } from '@/api';
import { useAuth } from '@/stores/auth';
import { Spinner } from '@/components/Spinner';
import { timeAgo } from '@/lib/format';

export default function Home() {
  const { user } = useAuth();
  const { data: roots } = useQuery({ queryKey: ['bubbles', 'roots'], queryFn: bubbles.roots });
  const { data: latestForums } = useQuery({ queryKey: ['forums', 'home'], queryFn: () => forums.list() });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="card bg-gradient-to-r from-brand-600 to-purple-600 p-6 text-white">
        <h1 className="text-2xl font-bold">Welcome back, {user?.first_name || user?.username}.</h1>
        <p className="mt-1 max-w-xl text-sm text-brand-100">
          A structured ecosystem for your campus — forums, notices, polls and chat, scoped to the bubble you belong in.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/bubbles" className="btn bg-white/20 text-white hover:bg-white/30">Browse bubbles</Link>
          <Link to="/forums" className="btn bg-white/20 text-white hover:bg-white/30">Latest forums</Link>
          <Link to="/dms" className="btn bg-white/20 text-white hover:bg-white/30">Messages</Link>
        </div>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase text-slate-500">Campuses</h2>
        {!roots ? (
          <Spinner />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {roots.map((b) => (
              <Link key={b.id} to={`/bubbles/${b.id}`} className="card p-4 hover:border-brand-300">
                <div className="font-semibold text-slate-800">{b.name}</div>
                <div className="text-xs text-slate-500">{b.children_count} children</div>
              </Link>
            ))}
            {roots.length === 0 && (
              <div className="card p-4 text-sm text-slate-500">No campuses yet.</div>
            )}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase text-slate-500">Recent activity</h2>
        <div className="card divide-y divide-slate-200">
          {latestForums?.results.slice(0, 8).map((f) => (
            <Link key={f.id} to={`/forums/${f.id}`} className="flex items-center justify-between p-3 hover:bg-slate-50">
              <div>
                <div className="font-medium text-slate-800">{f.title}</div>
                <div className="text-xs text-slate-500">{f.posts_count} posts · {timeAgo(f.created_at)}</div>
              </div>
              <span className="badge bg-slate-100 text-slate-600">{f.forum_type}</span>
            </Link>
          ))}
          {latestForums && latestForums.results.length === 0 && (
            <div className="p-4 text-sm text-slate-500">No forums yet.</div>
          )}
        </div>
      </section>
    </div>
  );
}
