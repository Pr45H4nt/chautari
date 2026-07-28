import { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import clsx from 'clsx';
import { Avatar, TombstoneAvatar } from './Avatar';
import { clockTime, dayLabel, displayName } from '@/lib/format';
import type { User } from '@/api/types';

/**
 * Rooms and DMs share one shape: a fixed list on the left, a conversation on
 * the right. On mobile there isn't room for both, so the list is the page
 * until you pick a thread, and then the thread is.
 */
export function ChatShell({
  list,
  children,
  showListOnMobile,
}: {
  list: React.ReactNode;
  children: React.ReactNode;
  /** True on the index route, where no conversation is selected yet. */
  showListOnMobile: boolean;
}) {
  return (
    // min-h-0 on both panes: without it a flex child refuses to shrink below
    // its content, so the scrollers grow and push the composer off-screen
    // instead of scrolling inside.
    <div className="flex h-[calc(100vh-3.5rem)] md:h-screen">
      <div
        className={clsx(
          'w-full min-h-0 flex-none flex-col border-r border-board-600 md:flex md:w-[300px]',
          showListOnMobile ? 'flex' : 'hidden',
        )}
      >
        {list}
      </div>
      <div
        className={clsx(
          'min-h-0 min-w-0 flex-1 flex-col',
          showListOnMobile ? 'hidden md:flex' : 'flex',
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function PaneHeader({
  title,
  searchValue,
  onSearch,
  placeholder,
  action,
}: {
  title: string;
  searchValue: string;
  onSearch: (v: string) => void;
  placeholder: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex-none px-5 pb-4 pt-6">
      <div className="flex items-center gap-2">
        <div className="font-serif text-[28px] text-chalk-bright">{title}</div>
        {action && <div className="ml-auto">{action}</div>}
      </div>
      <input
        value={searchValue}
        onChange={(e) => onSearch(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="mt-3 w-full rounded-lg border border-board-600 bg-board-800 px-3 py-2 text-[12.5px] text-chalk outline-none transition focus:border-amber"
      />
    </div>
  );
}

/** One row in the left list: used for both rooms and DM threads. */
export function PaneItem({
  to,
  title,
  subtitle,
  tag,
  unread,
  avatar,
  muted,
}: {
  to: string;
  title: string;
  subtitle?: string | null;
  tag?: React.ReactNode;
  unread?: boolean | number;
  avatar?: React.ReactNode;
  muted?: boolean;
}) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        clsx(
          'flex items-center gap-2.5 rounded-xl border px-3.5 py-3 transition-colors',
          isActive
            ? 'border-amber/25 bg-amber/10'
            : 'border-transparent hover:bg-board-800',
        )
      }
    >
      {({ isActive }) => (
        <>
          {avatar}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className={clsx(
                  'truncate text-[13.5px] font-semibold',
                  isActive && 'text-amber',
                )}
              >
                {title}
              </span>
              {tag}
            </div>
            {subtitle && (
              <div
                className={clsx(
                  'mt-0.5 truncate text-xs',
                  muted ? 'text-chalk-faint' : 'text-chalk-quiet',
                )}
              >
                {subtitle}
              </div>
            )}
          </div>
          {typeof unread === 'number' && unread > 0 && (
            <span className="flex-none rounded-full bg-amber px-1.5 text-[10.5px] font-bold leading-4 text-board-900">
              {unread}
            </span>
          )}
          {unread === true && (
            <span className="h-2 w-2 flex-none rounded-full bg-amber" aria-label="Unread" />
          )}
        </>
      )}
    </NavLink>
  );
}

export function ConversationHeader({
  title,
  subtitle,
  avatar,
  aside,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  avatar?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex flex-none items-center gap-3 border-b border-board-600 px-5 py-4 md:px-7">
      {avatar}
      <div className="min-w-0">
        <div className="truncate text-[15px] font-semibold">{title}</div>
        {subtitle && <div className="truncate text-[11.5px] text-chalk-faint">{subtitle}</div>}
      </div>
      {aside && <div className="ml-auto flex-none">{aside}</div>}
    </div>
  );
}

export function DayDivider({ iso }: { iso: string }) {
  return (
    <div className="py-1 text-center text-[11px] uppercase tracking-[.08em] text-chalk-faint">
      {dayLabel(iso)}
    </div>
  );
}

export interface ChatMessage {
  id: number;
  body: string;
  created_at: string;
  is_deleted?: boolean;
  edited_at?: string | null;
  sender: number | null;
  sender_detail: User | null;
}

/**
 * One message. Mine sit right, in the deep amber; everyone else's sit left.
 * The asymmetric corner points back at the speaker.
 */
export function MessageBubble({
  message,
  mine,
  showSender,
}: {
  message: ChatMessage;
  mine: boolean;
  showSender: boolean;
}) {
  if (message.is_deleted) {
    return (
      <div className="flex gap-2.5">
        <TombstoneAvatar size="sm" />
        <div className="pt-1.5 text-[12.5px] italic text-chalk-faint">Message deleted</div>
      </div>
    );
  }

  return (
    <div className={clsx('flex gap-2.5', mine && 'flex-row-reverse')}>
      {showSender ? (
        <Avatar
          name={displayName(message.sender_detail)}
          src={message.sender_detail?.avatar}
          size="sm"
          self={mine}
        />
      ) : (
        <div className="w-[30px] flex-none" />
      )}
      <div className={clsx('flex min-w-0 flex-col', mine && 'items-end')}>
        {showSender && (
          <div className="text-xs text-chalk-faint">
            {mine ? (
              'You'
            ) : (
              <b className="text-chalk-quiet">{displayName(message.sender_detail)}</b>
            )}{' '}
            · {clockTime(message.created_at)}
          </div>
        )}
        <div
          className={clsx(
            'mt-1 max-w-[min(480px,80vw)] whitespace-pre-wrap break-words border px-3.5 py-2.5 text-[13.5px] leading-relaxed',
            mine
              ? 'rounded-[12px_4px_12px_12px] border-board-500 bg-amber-mine'
              : 'rounded-[4px_12px_12px_12px] border-board-600 bg-board-800',
          )}
        >
          {message.body}
          {message.edited_at && (
            <span className="ml-1.5 text-[10.5px] text-chalk-faint">· edited</span>
          )}
        </div>
      </div>
    </div>
  );
}

/** Groups messages by day and collapses repeated senders into one avatar. */
export function MessageList({
  messages,
  currentUserId,
  emptyText,
}: {
  messages: ChatMessage[];
  currentUserId: number;
  emptyText: string;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!messages.length) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 text-center text-[13px] text-chalk-faint">
        {emptyText}
      </div>
    );
  }

  return (
    // The scroller is the outer box; the inner one is min-h-full so a short
    // conversation still sits at the bottom. Putting justify-end on the
    // scroller itself would clip the oldest messages out of reach.
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 md:px-7">
      <div className="flex min-h-full flex-col justify-end gap-3">
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay =
            !prev ||
            new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
          // Consecutive messages from one person read as one turn, so only the
          // first of a run carries the avatar and name.
          const showSender =
            newDay || !prev || prev.sender !== m.sender || !!prev.is_deleted || !!m.is_deleted;
          return (
            <div key={m.id} className="flex flex-col gap-3">
              {newDay && <DayDivider iso={m.created_at} />}
              <MessageBubble
                message={m}
                mine={m.sender === currentUserId}
                showSender={showSender}
              />
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

export function Composer({
  value,
  onChange,
  onSend,
  placeholder,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder: string;
  disabled?: boolean;
}) {
  return (
    <form
      className="flex flex-none gap-2.5 border-t border-board-600 px-5 pb-6 pt-4 md:px-7"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSend();
      }}
    >
      <input
        className="flex-1 rounded-lg border border-board-600 bg-board-800 px-3.5 py-2.5 text-[13.5px] text-chalk outline-none transition focus:border-amber"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button className="btn-primary" disabled={!value.trim() || disabled}>
        Send
      </button>
    </form>
  );
}

export function EmptyPane({ text }: { text: string }) {
  return (
    <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-chalk-faint">
      {text}
    </div>
  );
}
