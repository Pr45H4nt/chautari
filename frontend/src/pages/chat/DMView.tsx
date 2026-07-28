import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chat } from '@/api';
import { Avatar } from '@/components/Avatar';
import { Spinner } from '@/components/Spinner';
import {
  ChatShell,
  Composer,
  ConversationHeader,
  MessageList,
} from '@/components/ChatPanes';
import { useAuth } from '@/stores/auth';
import { displayName, roleLabel } from '@/lib/format';
import { DMsListPane } from './DMsListPane';

export default function DMView() {
  const { id } = useParams();
  const threadId = Number(id);
  const qc = useQueryClient();
  const { user } = useAuth();
  const [body, setBody] = useState('');

  const { data: threads } = useQuery({ queryKey: ['dms', 'list'], queryFn: chat.dms.list });
  const thread = threads?.results.find((t) => t.id === threadId);
  const peer = thread ? (thread.user_a === user?.id ? thread.user_b_detail : thread.user_a_detail) : null;

  const { data: messages } = useQuery({
    queryKey: ['dm-messages', threadId],
    queryFn: () => chat.dms.messages(threadId),
    refetchInterval: 4000,
  });

  // Opening the thread is what marks it read, so the unread dot in the list
  // and the sidebar badge clear together.
  useEffect(() => {
    if (!messages?.length) return;
    chat.dms
      .markRead(threadId)
      .then(() => qc.invalidateQueries({ queryKey: ['dms', 'list'] }))
      .catch(() => {});
  }, [messages, threadId, qc]);

  const send = useMutation({
    mutationFn: () => chat.dms.send(threadId, body),
    onSuccess: () => {
      setBody('');
      qc.invalidateQueries({ queryKey: ['dm-messages', threadId] });
      qc.invalidateQueries({ queryKey: ['dms', 'list'] });
    },
  });

  return (
    <ChatShell showListOnMobile={false} list={<DMsListPane />}>
      {!peer ? (
        <div className="flex flex-1 items-center justify-center">
          <Spinner />
        </div>
      ) : (
        <>
          <ConversationHeader
            avatar={<Avatar name={displayName(peer)} src={peer.avatar} size="md" />}
            title={
              <Link to={`/users/${peer.id}`} className="hover:text-amber">
                {displayName(peer)}
              </Link>
            }
            subtitle={
              <span className={peer.role !== 'student' ? 'text-amber' : undefined}>
                {roleLabel(peer.role)}
                {peer.institution && ` · ${peer.institution}`}
              </span>
            }
          />
          <MessageList
            messages={messages ?? []}
            currentUserId={user?.id ?? -1}
            emptyText={`Say hello to ${displayName(peer)}.`}
          />
          <Composer
            value={body}
            onChange={setBody}
            onSend={() => send.mutate()}
            disabled={send.isPending}
            placeholder={`Message ${displayName(peer)}…`}
          />
        </>
      )}
    </ChatShell>
  );
}
