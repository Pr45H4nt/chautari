import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { forums } from '@/api';
import { Spinner } from '@/components/Spinner';
import { EmptyState } from '@/components/EmptyState';
import { timeAgo } from '@/lib/format';

const typeColor: Record<string, string> = {
  notice: 'bg-amber-100 text-amber-800',
  discussion: 'bg-brand-100 text-brand-700',
  poll: 'bg-purple-100 text-purple-800',
};

export default function ForumsIndex() {
  const { data, isLoading } = useQuery({ queryKey: ['forums', 'all'], queryFn: () => forums.list() });
  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold text-slate-900">Forums</h1>
      <p className="mb-4 text-sm text-slate-500">All forums you can access across bubbles.</p>
      {isLoading && <div className="flex justify-center p-12"><Spinner /></div>}
      {!isLoading && (!data || data.results.length === 0) && (
        <EmptyState title="No forums yet" description="Open a bubble to create one." />
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data?.results.map((f) => (
          <Link key={f.id} to={`/forums/${f.id}`} className="card p-4 hover:border-brand-300">
            <div className="mb-1 flex items-center justify-between">
              <span className={`badge ${typeColor[f.forum_type]}`}>{f.forum_type}</span>
              {f.is_locked && <span className="badge bg-rose-100 text-rose-700">locked</span>}
            </div>
            <div className="font-semibold text-slate-800">{f.title}</div>
            {f.description && <div className="mt-1 line-clamp-2 text-sm text-slate-500">{f.description}</div>}
            <div className="mt-3 text-xs text-slate-400">{f.posts_count} posts · {timeAgo(f.created_at)}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
