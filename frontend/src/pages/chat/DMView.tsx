import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chat } from '@/api';
import { Avatar } from '@/components/Avatar';
import { Spinner } from '@/components/Spinner';
import { useAuth } from '@/stores/auth';
import { timeAgo } from '@/lib/format';

export default function DMView() {
  const { id } = useParams();
  const threadId = Number(id);
  const qc = useQueryClient();
  const { user } = useAuth();
  const [body, setBody] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: threads } = useQuery({ queryKey: ['dms'], queryFn: () => chat.dms.list() });
  const thread = threads?.results.find((t) => t.id === threadId);
  const peer = thread ? (thread.user_a === user?.id ? thread.user_b_detail : thread.user_a_detail) : null;

  const { data: messages } = useQuery({
    queryKey: ['dm-messages', threadId],
    queryFn: () => chat.dms.messages(threadId),
    refetchInterval: 4000,
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    chat.dms.markRead(threadId).catch(() => {});
  }, [messages, threadId]);

  const send = useMutation({
    mutationFn: () => chat.dms.send(threadId, body),
    onSuccess: () => {
      setBody('');
      qc.invalidateQueries({ queryKey: ['dm-messages', threadId] });
      qc.invalidateQueries({ queryKey: ['dms'] });
    },
  });

  return (
    <div className="flex h-[calc(100vh-7rem)] flex-col card overflow-hidden">
      <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
        {peer && <Avatar size="sm" name={peer.username} src={peer.avatar} />}
        <div className="text-base font-semibold text-slate-900">{peer?.username ?? '...'}</div>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {!messages && <div className="flex justify-center"><Spinner /></div>}
        {messages?.map((m) => {
          const mine = m.sender === user?.id;
          return (
            <div key={m.id} className={`flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
              <div className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${mine ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-800'}`}>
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
        <input className="input" placeholder="Type a message…" value={body} onChange={(e) => setBody(e.target.value)} autoFocus />
        <button className="btn-primary" disabled={!body.trim() || send.isPending}>Send</button>
      </form>
    </div>
  );
}
