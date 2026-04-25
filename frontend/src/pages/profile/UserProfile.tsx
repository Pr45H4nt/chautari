import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { users } from '@/api';
import { useAuth } from '@/stores/auth';
import { Avatar } from '@/components/Avatar';
import { RoleBadge } from '@/components/RoleBadge';
import { Spinner } from '@/components/Spinner';
import { timeAgo } from '@/lib/format';

export default function UserProfile() {
  const { id } = useParams();
  const me = useAuth((s) => s.user);
  const userId = id ? Number(id) : me?.id;
  const { data: user, isLoading } = useQuery({
    queryKey: ['user', userId],
    queryFn: () => users.get(userId!),
    enabled: !!userId,
  });
  const { data: contrib } = useQuery({
    queryKey: ['user-contributions', userId],
    queryFn: () => users.contributions(userId!),
    enabled: !!userId,
  });

  if (isLoading || !user) return <div className="flex justify-center p-12"><Spinner /></div>;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="card p-6">
        <div className="flex items-start gap-4">
          <Avatar name={user.username} src={user.avatar} size="lg" />
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900">{user.username}</h1>
              <RoleBadge role={user.role} />
            </div>
            <div className="text-sm text-slate-500">
              {user.first_name} {user.last_name}
              {user.institution && ` · ${user.institution}`}
            </div>
            {user.bio && <p className="mt-3 text-sm text-slate-700 whitespace-pre-wrap">{user.bio}</p>}
            <div className="mt-3 text-xs text-slate-400">Joined {timeAgo(user.date_joined)}</div>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-md bg-slate-50 p-4 text-center">
            <div className="text-2xl font-bold text-slate-900">{contrib?.posts ?? '—'}</div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Posts</div>
          </div>
          <div className="rounded-md bg-slate-50 p-4 text-center">
            <div className="text-2xl font-bold text-slate-900">{contrib?.comments ?? '—'}</div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Comments</div>
          </div>
        </div>
      </div>
    </div>
  );
}
