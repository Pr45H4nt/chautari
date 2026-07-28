import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { chat, users as usersApi } from '@/api';
import { useAuth } from '@/stores/auth';
import { Avatar } from '@/components/Avatar';
import { Modal } from '@/components/Modal';
import { Spinner } from '@/components/Spinner';
import { PaneHeader, PaneItem } from '@/components/ChatPanes';
import { displayName, roleLabel } from '@/lib/format';

/** The left pane of the Messages screen: shared by the index and a thread. */
export function DMsListPane() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['dms', 'list'],
    queryFn: chat.dms.list,
    refetchInterval: 20_000,
  });
  const { data: searchResults } = useQuery({
    queryKey: ['users', search],
    queryFn: () => usersApi.list({ search }),
    enabled: open && search.length > 0,
  });
  const openDm = useMutation({
    mutationFn: (peer: number) => chat.dms.open(peer),
    onSuccess: (thread) => {
      setOpen(false);
      setSearch('');
      navigate(`/dms/${thread.id}`);
    },
  });

  const threads = (data?.results ?? []).filter((t) => {
    if (!filter.trim()) return true;
    const peer = t.user_a === user?.id ? t.user_b_detail : t.user_a_detail;
    return displayName(peer).toLowerCase().includes(filter.trim().toLowerCase());
  });

  return (
    <>
      <PaneHeader
        title="Messages"
        searchValue={filter}
        onSearch={setFilter}
        placeholder="Search people…"
      />
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3">
        {isLoading && <Spinner className="mx-auto mt-6 h-5 w-5" />}
        {threads.map((t) => {
          const peer = t.user_a === user?.id ? t.user_b_detail : t.user_a_detail;
          const last = t.last_message;
          const unread = !!last && !last.is_read && last.sender !== user?.id;
          return (
            <PaneItem
              key={t.id}
              to={`/dms/${t.id}`}
              title={displayName(peer)}
              avatar={<Avatar name={displayName(peer)} src={peer.avatar} size="md" quiet={!unread} />}
              subtitle={
                last
                  ? `${last.sender === user?.id ? 'You: ' : ''}${last.body}`
                  : 'No messages yet'
              }
              muted={!unread}
              unread={unread}
            />
          );
        })}
        {!isLoading && threads.length === 0 && (
          <div className="px-3.5 py-4 text-[12.5px] text-chalk-faint">
            {filter.trim() ? 'Nobody matches that.' : 'No conversations yet.'}
          </div>
        )}
      </div>
      <button
        onClick={() => setOpen(true)}
        className="flex-none px-5 py-4 text-left text-xs font-semibold text-amber transition-colors hover:text-amber-light"
      >
        + New conversation
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Start a conversation">
        <input
          className="input mb-3"
          placeholder="Search people…"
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
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-board-750"
                onClick={() => openDm.mutate(u.id)}
              >
                <Avatar size="md" name={displayName(u)} src={u.avatar} quiet />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-chalk">
                    {displayName(u)}
                  </div>
                  <div className="truncate text-xs text-chalk-faint">
                    @{u.username} · {roleLabel(u.role)}
                  </div>
                </div>
              </button>
            ))}
          {searchResults && searchResults.results.length === 0 && (
            <div className="px-2 py-4 text-center text-sm text-chalk-faint">
              Nobody matches that.
            </div>
          )}
          {!search && (
            <div className="px-2 py-4 text-center text-sm text-chalk-faint">
              Type a name to find someone.
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
