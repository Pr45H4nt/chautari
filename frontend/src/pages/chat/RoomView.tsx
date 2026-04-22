import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chat } from '@/api';
import { Avatar } from '@/components/Avatar';
import { Spinner } from '@/components/Spinner';
import { useAuth } from '@/stores/auth';
import { timeAgo } from '@/lib/format';

export default function RoomView() {
  const { id } = useParams();
  const roomId = Number(id);
  const qc = useQueryClient();
  const { user } = useAuth();
  const [body, setBody] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: room } = useQuery({ queryKey: ['room', roomId], queryFn: () => chat.rooms.get(roomId) });
  const { data: messages } = useQuery({
    queryKey: ['room-messages', roomId],
    queryFn: () => chat.rooms.messages(roomId),
    refetchInterval: 4000,
    enabled: !!room?.is_member,
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = useMutation({
    mutationFn: () => chat.rooms.send(roomId, body),
    onSuccess: () => {
      setBody('');
      qc.invalidateQueries({ queryKey: ['room-messages', roomId] });
    },
  });
  const join = useMutation({
    mutationFn: () => chat.rooms.join(roomId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['room', roomId] }),
  });

  if (!room) return <div className="flex justify-center p-12"><Spinner /></div>;

  if (!room.is_member) {
    return (
      <div className="card p-6 text-center">
        <h1 className="mb-2 text-xl font-semibold text-slate-900">{room.name}</h1>
        {room.description && <p className="mb-4 text-sm text-slate-500">{room.description}</p>}
        <button className="btn-primary" onClick={() => join.mutate()}>Join room</button>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-7rem)] flex-col card overflow-hidden">
      <header className="border-b border-slate-200 px-4 py-3">
        <div className="text-base font-semibold text-slate-900">{room.name}</div>
        {room.description && <div className="text-xs text-slate-500">{room.description}</div>}
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages?.map((m) => {
          const mine = m.sender === user?.id;
          return (
            <div key={m.id} className={`flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
              <Avatar size="sm" name={m.sender_detail?.username} src={m.sender_detail?.avatar} />
              <div className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${mine ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-800'}`}>
                {!mine && <div className="mb-0.5 text-xs font-medium opacity-70">{m.sender_detail?.username}</div>}
                <div className="whitespace-pre-wrap">{m.body}</div>
                <div className={`mt-1 text-[10px] ${mine ? 'text-brand-100' : 'text-slate-500'}`}>{timeAgo(m.created_at)}</div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
      <form
        className="flex gap-2 border-t border-slate-200 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim()) send.mutate();
        }}
      >
        <input
          className="input"
          placeholder="Type a message…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          autoFocus
        />
        <button className="btn-primary" disabled={!body.trim() || send.isPending}>
          Send
        </button>
      </form>
    </div>
  );
}
