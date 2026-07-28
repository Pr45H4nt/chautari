import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { chat } from '@/api';
import { useAuth } from '@/stores/auth';
import { Avatar } from './Avatar';
import { Spinner } from './Spinner';
import { displayName, shortTime } from '@/lib/format';
import type { DirectMessage, RoomMessage } from '@/api/types';

type ChatMessage = RoomMessage | DirectMessage;

type Target = { kind: 'room' | 'dm'; id: number; name: string; subtitle?: string };

/**
 * Talk, not paper. Chat slides over the board and closes again rather than
 * living on it - a room is a conversation, not something pinned up for
 * everyone to read later.
 */
export function ChatDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [target, setTarget] = useState<Target | null>(null);
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const { data: rooms } = useQuery({
    queryKey: ['rooms', 'mine'],
    queryFn: () => chat.rooms.list(),
    enabled: open,
  });
  const { data: threads } = useQuery({
    queryKey: ['dms', 'list'],
    queryFn: chat.dms.list,
    enabled: open,
  });

  const allRooms = rooms?.results ?? [];
  const roomRows = allRooms.filter((r) => r.is_member);
  // Rooms on your boards that you haven't joined. Without this a room is
  // invisible until somebody adds you, which is how they got lost when the
  // standalone Rooms page went away.
  const joinable = allRooms.filter((r) => !r.is_member);
  const dmRows = threads?.results ?? [];

  // Open on whatever was last spoken in, so the drawer is useful on first click.
  useEffect(() => {
    if (!open || target) return;
    if (roomRows.length) {
      const r = roomRows[0];
      setTarget({ kind: 'room', id: r.id, name: r.name, subtitle: `${r.members_count} members` });
    } else if (dmRows.length) {
      const t = dmRows[0];
      const peer = t.user_a === user?.id ? t.user_b_detail : t.user_a_detail;
      setTarget({ kind: 'dm', id: t.id, name: displayName(peer) });
    }
  }, [open, target, roomRows, dmRows, user?.id]);

  const { data: messages, isLoading } = useQuery<ChatMessage[]>({
    queryKey: ['chat-thread', target?.kind, target?.id],
    queryFn: () =>
      target!.kind === 'room'
        ? (chat.rooms.messages(target!.id) as Promise<ChatMessage[]>)
        : (chat.dms.messages(target!.id) as Promise<ChatMessage[]>),
    enabled: open && !!target,
    refetchInterval: open ? 4000 : false,
  });

  const join = useMutation({
    mutationFn: (roomId: number) => chat.rooms.join(roomId),
    onSuccess: (_d, roomId) => {
      qc.invalidateQueries({ queryKey: ['rooms'] });
      const r = allRooms.find((x) => x.id === roomId);
      if (r) setTarget({ kind: 'room', id: r.id, name: r.name, subtitle: `${r.members_count + 1} members` });
    },
  });

  const send = useMutation<ChatMessage>({
    mutationFn: () =>
      target!.kind === 'room'
        ? (chat.rooms.send(target!.id, draft) as Promise<ChatMessage>)
        : (chat.dms.send(target!.id, draft) as Promise<ChatMessage>),
    onSuccess: () => {
      setDraft('');
      qc.invalidateQueries({ queryKey: ['chat-thread', target?.kind, target?.id] });
      qc.invalidateQueries({ queryKey: ['dms', 'list'] });
    },
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  // Escape closes, like every other overlay in the app.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const rows = messages ?? [];

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-board-950/60" onClick={onClose} />
      <div className="relative flex w-[660px] max-w-[92vw] border-l border-board-600 bg-board-850 shadow-drawer">
        {/* --- who you can talk to --- */}
        <div className="hidden w-[230px] flex-none flex-col overflow-y-auto border-r border-board-hairline py-[22px] sm:flex">
          <div className="flex items-baseline gap-2.5 px-[18px] pb-1.5">
            <span className="font-serif text-2xl text-chalk-bright">Talk</span>
            <span className="text-[11.5px] text-chalk-faint">not paper</span>
          </div>

          <div className="px-[18px] pb-2 pt-[18px] text-[11px] font-semibold uppercase tracking-tag text-chalk-faint">
            Rooms
          </div>
          <div className="flex flex-col gap-0.5 px-2.5">
            {roomRows.map((r) => {
              const on = target?.kind === 'room' && target.id === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() =>
                    setTarget({
                      kind: 'room',
                      id: r.id,
                      name: r.name,
                      subtitle: `${r.members_count} members`,
                    })
                  }
                  className={clsx(
                    'rounded-lg px-3 py-2.5 text-left transition-colors',
                    on ? 'bg-board-750' : 'hover:bg-board-750',
                  )}
                >
                  <div
                    className={clsx(
                      'truncate text-sm',
                      on ? 'font-semibold text-chalk-bright' : 'text-chalk',
                    )}
                  >
                    {r.name}
                  </div>
                  {r.last_message && (
                    <div className="mt-0.5 truncate text-xs text-chalk-quiet">
                      {r.last_message.sender_name}: {r.last_message.body}
                    </div>
                  )}
                </button>
              );
            })}
            {!roomRows.length && (
              <div className="px-3 text-xs text-chalk-faint">You're in no rooms yet.</div>
            )}
          </div>

          {joinable.length > 0 && (
            <>
              <div className="px-[18px] pb-2 pt-5 text-[11px] font-semibold uppercase tracking-tag text-chalk-faint">
                Rooms you could join
              </div>
              <div className="flex flex-col gap-0.5 px-2.5">
                {joinable.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center gap-2 rounded-lg px-3 py-2.5 transition-colors hover:bg-board-750"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm text-chalk-dim">{r.name}</div>
                      {r.bubble_name && (
                        <div className="mt-0.5 truncate text-xs text-chalk-faint">
                          {r.bubble_name}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => join.mutate(r.id)}
                      disabled={join.isPending}
                      className="flex-none rounded-full border border-board-500 px-3 py-1 text-xs font-semibold text-chalk-muted transition-colors hover:border-amber hover:text-amber disabled:opacity-50"
                    >
                      Join
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="px-[18px] pb-2 pt-5 text-[11px] font-semibold uppercase tracking-tag text-chalk-faint">
            People
          </div>
          <div className="flex flex-col gap-0.5 px-2.5">
            {dmRows.map((t) => {
              const peer = t.user_a === user?.id ? t.user_b_detail : t.user_a_detail;
              const on = target?.kind === 'dm' && target.id === t.id;
              const unread =
                t.last_message && !t.last_message.is_read && t.last_message.sender !== user?.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTarget({ kind: 'dm', id: t.id, name: displayName(peer) })}
                  className={clsx(
                    'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors',
                    on ? 'bg-board-750' : 'hover:bg-board-750',
                  )}
                >
                  <Avatar name={displayName(peer)} src={peer.avatar} size="xs" quiet />
                  <span className="min-w-0 flex-1 truncate text-[13.5px] text-chalk">
                    {displayName(peer)}
                  </span>
                  {unread && <span className="h-[7px] w-[7px] flex-none rounded-full bg-amber" />}
                </button>
              );
            })}
            {!dmRows.length && (
              <div className="px-3 text-xs text-chalk-faint">No messages yet.</div>
            )}
          </div>
        </div>

        {/* --- the conversation --- */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center border-b border-board-hairline px-[22px] py-[18px]">
            <div className="min-w-0">
              <div className="truncate text-[15.5px] font-semibold text-chalk-bright">
                {target?.name ?? 'Talk'}
              </div>
              {target?.subtitle && (
                <div className="mt-0.5 text-xs text-chalk-faint">{target.subtitle}</div>
              )}
            </div>
            <button
              onClick={onClose}
              aria-label="Close chat"
              className="ml-auto flex-none pl-4 text-lg text-chalk-faint transition-colors hover:text-chalk"
            >
              ×
            </button>
          </div>

          <div className="flex flex-1 flex-col justify-end gap-4 overflow-y-auto p-[22px]">
            {isLoading && <Spinner className="mx-auto h-5 w-5" />}
            {!isLoading && rows.length === 0 && (
              <div className="text-center text-[12.5px] text-chalk-faint">
                Nothing said here yet.
              </div>
            )}
            {rows.map((m) => {
              const mine = m.sender === user?.id;
              const who = 'sender_detail' in m ? m.sender_detail : null;
              return (
                <div
                  key={m.id}
                  className={clsx('flex gap-[11px]', mine && 'flex-row-reverse')}
                >
                  <Avatar
                    name={displayName(who)}
                    src={who?.avatar}
                    size="sm"
                    self={mine}
                    quiet={!mine}
                  />
                  <div className={clsx('min-w-0', mine && 'flex flex-col items-end')}>
                    <div className="text-[12.5px] text-chalk-faint">
                      <b className={mine ? 'text-chalk-quiet' : 'text-chalk-dim'}>
                        {mine ? 'You' : displayName(who).split(' ')[0]}
                      </b>{' '}
                      · {shortTime(m.created_at)}
                    </div>
                    <div
                      className={clsx(
                        'mt-1 max-w-[360px] px-[15px] py-[11px] text-[14.5px] leading-snug',
                        mine
                          ? 'rounded-[12px_3px_12px_12px] bg-amber-mine text-chalk'
                          : 'rounded-[3px_12px_12px_12px] bg-board-750 text-chalk',
                      )}
                    >
                      {'is_deleted' in m && m.is_deleted ? (
                        <span className="italic text-chalk-faint">message deleted</span>
                      ) : (
                        m.body
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>

          <form
            className="flex items-center gap-2.5 px-[22px] pb-5 pt-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim() && target) send.mutate();
            }}
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Type a message"
              disabled={!target}
              className="flex-1 rounded-[10px] bg-board-750 px-4 py-3 text-[14.5px] text-chalk outline-none placeholder:text-chalk-faint"
            />
            <button
              type="submit"
              disabled={!draft.trim() || !target || send.isPending}
              className="btn-primary rounded-[10px] px-5 py-3"
            >
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
