import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { chat, users as usersApi } from '@/api';
import { useAuth } from '@/stores/auth';
import { Avatar } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { Modal } from '@/components/Modal';
import { Spinner } from '@/components/Spinner';
import { timeAgo } from '@/lib/format';

export default function DMsIndex() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ['dms'], queryFn: () => chat.dms.list() });
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { data: searchResults } = useQuery({
    queryKey: ['users', search],
    queryFn: () => usersApi.list({ search }),
    enabled: open && search.length > 0,
  });
  const openDm = useMutation({
    mutationFn: (peer: number) => chat.dms.open(peer),
    onSuccess: (thread) => {
      setOpen(false);
      navigate(`/dms/${thread.id}`);
    },
  });

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Direct messages</h1>
          <p className="text-sm text-slate-500">Private 1:1 conversations.</p>
        </div>
        <button className="btn-primary" onClick={() => setOpen(true)}>+ New conversation</button>
      </div>

      {isLoading && <div className="flex justify-center p-12"><Spinner /></div>}
      {!isLoading && (!data || data.results.length === 0) && (
        <EmptyState title="No conversations yet" description="Start a chat with a teacher or classmate." />
      )}
      <div className="card divide-y divide-slate-200">
        {data?.results.map((t) => {
          const peer = t.user_a === user?.id ? t.user_b_detail : t.user_a_detail;
          return (
            <Link key={t.id} to={`/dms/${t.id}`} className="flex items-center gap-3 p-3 hover:bg-slate-50">
              <Avatar name={peer.username} src={peer.avatar} />
              <div className="min-w-0 flex-1">
                <div className="font-medium text-slate-800">{peer.username}</div>
                <div className="line-clamp-1 text-xs text-slate-500">{t.last_message?.body ?? 'no messages yet'}</div>
              </div>
              {t.last_message && (
                <div className="text-xs text-slate-400">{timeAgo(t.last_message.created_at)}</div>
              )}
            </Link>
          );
        })}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Start a new conversation"
      >
        <input
          className="input mb-3"
          placeholder="Search users…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
        />
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {searchResults?.results
            .filter((u) => u.id !== user?.id)
            .map((u) => (
              <button
                key={u.id}
                className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-slate-100"
                onClick={() => openDm.mutate(u.id)}
              >
                <Avatar size="sm" name={u.username} src={u.avatar} />
                <div className="flex-1">
                  <div className="text-sm font-medium text-slate-800">{u.username}</div>
                  <div className="text-xs text-slate-500">
                    {u.first_name} {u.last_name}
                  </div>
                </div>
              </button>
            ))}
          {searchResults && searchResults.results.length === 0 && (
            <div className="px-2 py-4 text-center text-sm text-slate-500">No users.</div>
          )}
        </div>
      </Modal>
    </div>
  );
}
