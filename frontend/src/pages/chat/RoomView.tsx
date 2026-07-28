import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chat } from '@/api';
import { Spinner } from '@/components/Spinner';
import {
  ChatShell,
  Composer,
  ConversationHeader,
  MessageList,
} from '@/components/ChatPanes';
import { useAuth } from '@/stores/auth';
import { RoomsListPane } from './RoomsListPane';

export default function RoomView() {
  const { id } = useParams();
  const roomId = Number(id);
  const qc = useQueryClient();
  const { user } = useAuth();
  const [body, setBody] = useState('');

  const { data: room } = useQuery({ queryKey: ['room', roomId], queryFn: () => chat.rooms.get(roomId) });
  const { data: messages } = useQuery({
    queryKey: ['room-messages', roomId],
    queryFn: () => chat.rooms.messages(roomId),
    refetchInterval: 4000,
    enabled: !!room?.is_member,
  });

  const send = useMutation({
    mutationFn: () => chat.rooms.send(roomId, body),
    onSuccess: () => {
      setBody('');
      qc.invalidateQueries({ queryKey: ['room-messages', roomId] });
      qc.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
  const join = useMutation({
    mutationFn: () => chat.rooms.join(roomId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['room', roomId] }),
  });

  return (
    <ChatShell showListOnMobile={false} list={<RoomsListPane />}>
      {!room ? (
        <div className="flex flex-1 items-center justify-center">
          <Spinner />
        </div>
      ) : !room.is_member ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <div className="font-serif text-2xl text-chalk-bright">{room.name}</div>
          {room.description && (
            <p className="max-w-sm text-sm leading-relaxed text-chalk-quiet">
              {room.description}
            </p>
          )}
          <p className="text-[12.5px] text-chalk-faint">
            {room.members_count} member{room.members_count === 1 ? '' : 's'}
          </p>
          <button
            className="btn-primary mt-2"
            disabled={join.isPending}
            onClick={() => join.mutate()}
          >
            {join.isPending ? <Spinner className="h-4 w-4 text-board-900" /> : 'Join room'}
          </button>
        </div>
      ) : (
        <>
          <ConversationHeader
            title={room.name}
            subtitle={
              <>
                {room.bubble && room.bubble_name && (
                  <>
                    attached to{' '}
                    <Link to={`/bubbles/${room.bubble}`} className="text-chalk-dim hover:text-amber">
                      {room.bubble_name}
                    </Link>
                    {' · '}
                  </>
                )}
                {room.members_count} member{room.members_count === 1 ? '' : 's'}
                {room.is_private && ' · private'}
              </>
            }
            aside={
              <span className="text-[11.5px] text-chalk-faint">updates every few seconds</span>
            }
          />
          <MessageList
            messages={messages ?? []}
            currentUserId={user?.id ?? -1}
            emptyText="Nothing said here yet. Start it off."
          />
          <Composer
            value={body}
            onChange={setBody}
            onSend={() => send.mutate()}
            disabled={send.isPending}
            placeholder={`Message ${room.name}…`}
          />
        </>
      )}
    </ChatShell>
  );
}
