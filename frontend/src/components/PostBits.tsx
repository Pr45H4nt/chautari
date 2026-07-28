import { Link } from 'react-router-dom';
import clsx from 'clsx';
import type { Post, PollOption } from '@/api/types';
import { displayName, shortTime } from '@/lib/format';

/** The pinned-up angles, picked off the post id so a card never moves. */
const angles = ['rotate-slip-1', 'rotate-slip-2', 'rotate-slip-3', 'rotate-slip-4'];
export const angleFor = (id: number) => angles[id % angles.length];

const roleWord = (post: Post) => {
  const role = post.author_detail?.role;
  return role && role !== 'student' ? `, ${role}` : '';
};

/**
 * A notice: printed, posted, and owed. Amber while it is still on your board,
 * a quiet card with a warm edge once you have cleared it - so a column of
 * these reads at a glance as "what is still outstanding".
 */
export function NoticeCard({
  post,
  onClear,
  showBoard = true,
}: {
  post: Post;
  onClear?: () => void;
  showBoard?: boolean;
}) {
  const owed = !post.is_read;

  if (!owed) {
    return (
      <Link
        to={`/posts/${post.id}`}
        className="notice-cleared card-hover block px-[17px] py-4"
      >
        <div className="text-[15px] font-semibold leading-snug text-chalk-muted">{post.title}</div>
        <div className="mt-[7px] text-xs text-chalk-faint">
          {post.author_detail ? displayName(post.author_detail) : 'Deleted user'}
          {roleWord(post)} · {shortTime(post.created_at)} · read
        </div>
      </Link>
    );
  }

  return (
    <div className={clsx('pinned', angleFor(post.id))}>
      <div className="notice">
        <Link to={`/posts/${post.id}`} className="block px-[19px] pb-4 pt-[19px]">
          <div className="text-[10px] font-bold uppercase tracking-tag opacity-60">
            Notice
            {showBoard && post.forum_detail && ` · ${post.forum_detail.bubble_name}`}
            {' · '}
            {shortTime(post.created_at)}
            {post.is_pinned && ' · pinned'}
          </div>
          <div className="mt-2.5 font-serif text-[22px] leading-tight">{post.title}</div>
          <div className="mt-2.5 text-[13px] opacity-75">
            {post.author_detail ? displayName(post.author_detail) : 'Deleted user'}
            {roleWord(post)}
          </div>
        </Link>
        {onClear && (
          <div className="px-[19px] pb-[15px]">
            {/* Clearing is a decision, not a side effect of opening it. */}
            <button onClick={onClear} className="btn-on-notice">
              Mark as read
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** A discussion: somebody's words on a scrap of paper, pinned to the board. */
export function PostCard({
  post,
  showBoard = true,
  answer,
}: {
  post: Post;
  showBoard?: boolean;
  /** The reply worth showing on the card - usually a teacher's. */
  answer?: { who: string; body: string } | null;
}) {
  const forum = post.forum_detail;
  return (
    <div className={clsx('pinned', angleFor(post.id))}>
      <Link to={`/posts/${post.id}`} className="paper block p-[18px]">
        <div className="text-base font-semibold leading-snug">{post.title}</div>
        <div className="mt-2 text-[12.5px] text-paper-quiet">
          {post.author_detail ? displayName(post.author_detail) : 'Deleted user'}
          {showBoard && forum && ` · ${forum.bubble_name}`}
          {post.comments_count > 0 &&
            ` · ${post.comments_count} ${post.comments_count === 1 ? 'reply' : 'replies'}`}
          {' · '}
          {shortTime(post.created_at)}
        </div>
        {answer ? (
          <div className="mt-3 border-t border-black/[.12] pt-3 text-[13px] leading-relaxed text-paper-body">
            <b>{answer.who} replied:</b> {answer.body}
          </div>
        ) : (
          post.body && (
            <div className="mt-3 line-clamp-2 border-t border-black/[.12] pt-3 text-[13px] leading-relaxed text-paper-body">
              {post.body}
            </div>
          )
        )}
      </Link>
    </div>
  );
}

/** A poll: fixed options, one vote each, counts shown. */
export function PollCard({ post, onVote }: { post: Post; onVote?: (optionId: number) => void }) {
  const total = post.poll_options.reduce((n, o) => n + o.votes_count, 0);
  const voted = post.my_poll_option !== null;
  return (
    <div className={clsx('pinned', angleFor(post.id))}>
      <div className="card border-board-500 p-[18px]">
        <div className="text-[10px] font-bold uppercase tracking-tag text-amber-soft">
          Poll{voted ? '' : ' · asking you'}
        </div>
        <Link
          to={`/posts/${post.id}`}
          className="mt-2.5 block text-base font-semibold leading-snug"
        >
          {post.title}
        </Link>
        {post.poll_options.length > 0 && (
          <div className="mt-3">
            <PollBars
              options={post.poll_options}
              myOption={post.my_poll_option}
              onVote={onVote}
              compact
            />
          </div>
        )}
        {total > 0 && (
          <div className="mt-[11px] text-xs text-chalk-faint">
            {total} {total === 1 ? 'person has' : 'have'} voted
          </div>
        )}
      </div>
    </div>
  );
}

/** Routes a post to whichever material its forum type calls for. */
export function BoardCard({
  post,
  onClear,
  onVote,
  showBoard = true,
}: {
  post: Post;
  onClear?: () => void;
  onVote?: (optionId: number) => void;
  showBoard?: boolean;
}) {
  const type = post.forum_detail?.forum_type;
  if (type === 'notice') return <NoticeCard post={post} onClear={onClear} showBoard={showBoard} />;
  if (type === 'poll') return <PollCard post={post} onVote={onVote} />;
  return <PostCard post={post} showBoard={showBoard} />;
}

/**
 * Poll options as filled bars. On a dark card the fill is amber; on paper it
 * is drawn in ink, because amber on cream disappears.
 */
export function PollBars({
  options,
  myOption,
  onVote,
  compact,
  onPaper,
}: {
  options: PollOption[];
  myOption: number | null;
  onVote?: (optionId: number) => void;
  compact?: boolean;
  onPaper?: boolean;
}) {
  const total = options.reduce((n, o) => n + o.votes_count, 0);
  return (
    <div className={clsx('flex flex-col', compact ? 'gap-2' : 'gap-2.5')}>
      {options.map((o) => {
        const pct = total ? Math.round((o.votes_count / total) * 100) : 0;
        const mine = myOption === o.id;
        return (
          <button
            key={o.id}
            type="button"
            disabled={!onVote}
            onClick={() => onVote?.(o.id)}
            className={clsx(
              'relative w-full overflow-hidden rounded-md border text-left transition-colors',
              compact ? 'h-[38px]' : 'h-11',
              onPaper
                ? mine
                  ? 'border-paper-rule bg-paper-teacher'
                  : 'border-paper-edge'
                : mine
                  ? 'border-amber'
                  : 'border-board-500',
              onVote && !onPaper && 'cursor-pointer hover:border-amber hover:text-amber',
              onVote && onPaper && 'cursor-pointer hover:border-paper-rule',
            )}
          >
            <div
              className={clsx(
                'absolute inset-y-0 left-0 transition-all',
                onPaper ? 'bg-paper-rule/20' : mine ? 'bg-amber/25' : 'bg-board-700',
              )}
              style={{ width: `${pct}%` }}
            />
            <div className="relative flex items-center justify-between px-3.5 py-[11px] text-sm">
              <span className="truncate pr-3">{o.text}</span>
              <span
                className={clsx(
                  'flex-none font-semibold',
                  onPaper ? 'text-paper-body' : mine ? 'text-amber' : 'text-chalk-quiet',
                )}
              >
                {o.votes_count}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

/** Up/down arrows, drawn in ink because they only appear on paper. */
export function VoteArrows({
  score,
  myVote,
  onVote,
  className,
}: {
  score: number;
  myVote: 1 | -1 | null;
  onVote?: (value: 1 | -1) => void;
  className?: string;
}) {
  return (
    <div className={clsx('flex items-center gap-2.5 text-[13.5px] text-paper-quiet', className)}>
      <button
        type="button"
        disabled={!onVote}
        onClick={() => onVote?.(1)}
        aria-label="Upvote"
        className={clsx(
          'transition-colors',
          myVote === 1 && 'text-paper-ink',
          onVote && 'hover:text-paper-ink',
        )}
      >
        ▲
      </button>
      <b className="text-paper-ink">{score}</b>
      <button
        type="button"
        disabled={!onVote}
        onClick={() => onVote?.(-1)}
        aria-label="Downvote"
        className={clsx(
          'transition-colors',
          myVote === -1 && 'text-paper-ink',
          onVote && 'hover:text-paper-ink',
        )}
      >
        ▼
      </button>
    </div>
  );
}

/** One line in a list of activity: used in the drawer and on a profile. */
export function ActivityRow({ post }: { post: Post }) {
  const forum = post.forum_detail;
  const type = forum?.forum_type ?? 'discussion';
  const rule =
    type === 'notice'
      ? post.is_read
        ? 'bg-amber-deep'
        : 'bg-amber'
      : type === 'poll'
        ? 'bg-amber-dim'
        : 'bg-board-500';

  return (
    <Link
      to={`/posts/${post.id}`}
      className="flex items-stretch gap-3.5 rounded-md px-3.5 py-[13px] transition-colors hover:bg-board-800"
    >
      <div className="w-16 flex-none pt-0.5 text-[12.5px] text-chalk-faint">
        {shortTime(post.created_at)}
      </div>
      <div className={clsx('w-[3px] flex-none rounded-sm', rule)} />
      <div className="min-w-0 flex-1">
        <div
          className={clsx(
            'text-[15.5px] leading-snug',
            type === 'notice' && !post.is_read ? 'text-chalk' : 'text-chalk-muted',
          )}
        >
          {post.title}
        </div>
        <div className="mt-1 truncate text-[12.5px] text-chalk-faint">
          {type} · {forum?.bubble_name}
          {post.author_detail && ` · ${displayName(post.author_detail)}`}
          {post.comments_count > 0 && ` · ${post.comments_count} replies`}
        </div>
      </div>
      {type === 'notice' && !post.is_read && (
        <div className="flex-none pt-0.5 text-[12.5px] text-amber">unread</div>
      )}
    </Link>
  );
}
