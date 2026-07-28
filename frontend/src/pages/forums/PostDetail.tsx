import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { comments, forums, posts } from '@/api';
import { PollBars, VoteArrows } from '@/components/PostBits';
import { Spinner } from '@/components/Spinner';
import {
  CommentModeratorActions,
  ModeratorActions,
  ReportButton,
  ShareButton,
} from '@/components/ModerationBits';
import { useAuth } from '@/stores/auth';
import { apiErrorMessage, displayName, initials, shortTime } from '@/lib/format';
import type { Comment } from '@/api/types';

/**
 * A discussion taken off the board and read.
 *
 * A notice is printed on amber and has no vote arrows - you do not upvote an
 * exam date, you acknowledge it. A discussion is a sheet of paper with a
 * thread of replies written down it.
 */
export default function PostDetail() {
  const { id } = useParams();
  const postId = Number(id);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();

  const { data: post, isLoading } = useQuery({
    queryKey: ['post', postId],
    queryFn: () => posts.get(postId),
  });
  const { data: forum } = useQuery({
    queryKey: ['forum', post?.forum],
    queryFn: () => forums.get(post!.forum),
    enabled: !!post,
  });
  const { data: commentList } = useQuery({
    queryKey: ['post-comments', postId],
    queryFn: () => posts.comments(postId),
  });

  const invalidatePost = () => {
    qc.invalidateQueries({ queryKey: ['post', postId] });
    qc.invalidateQueries({ queryKey: ['posts'] });
  };

  const markRead = useMutation({
    mutationFn: () => posts.markRead(postId),
    onSuccess: invalidatePost,
  });

  // Opening clears a slip or a poll, but *not* a notice. Opening is not
  // reading, and a notice is the one thing here where the difference matters:
  // it carries a deadline, and its author is shown the count.
  const isNotice = post?.forum_detail?.forum_type === 'notice';
  const { mutate: markReadNow } = markRead;
  useEffect(() => {
    if (post && !isNotice && !post.is_read) markReadNow();
  }, [post, isNotice, markReadNow]);

  const vote = useMutation({
    mutationFn: (v: 1 | -1) =>
      post?.my_vote === v ? posts.clearVote(postId) : posts.vote(postId, v),
    onSuccess: invalidatePost,
  });
  const pollVote = useMutation({
    mutationFn: (option: number) => posts.pollVote(postId, option),
    onSuccess: invalidatePost,
  });

  const [reply, setReply] = useState('');
  const [parentId, setParentId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submitComment = useMutation({
    mutationFn: () => comments.create({ post: postId, parent: parentId ?? undefined, body: reply }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['post-comments', postId] });
      invalidatePost();
      setReply('');
      setParentId(null);
      setError(null);
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  if (isLoading || !post) {
    return (
      <div className="flex justify-center p-12">
        <Spinner />
      </div>
    );
  }

  const all = commentList ?? [];
  const commentsAllowed = forum?.allow_comments !== false && !post.is_locked;
  const replyingTo = parentId ? all.find((c) => c.id === parentId) : null;
  const bubbleName = post.forum_detail?.bubble_name;

  const back = (
    <button
      onClick={() => navigate(-1)}
      className="pb-4 text-[13px] text-chalk-faint transition-colors hover:text-chalk-dim"
    >
      ← put it back on the board
    </button>
  );

  const actions = (
    <div className="mt-5 flex flex-wrap items-center gap-2 text-[11.5px] text-chalk-faint">
      <ShareButton post={post} />
      <ModeratorActions post={post} />
      <span className="ml-auto">
        {post.author !== user?.id && <ReportButton post={post.id} />}
      </span>
    </div>
  );

  /* ---------------- a notice ---------------- */
  if (isNotice) {
    return (
      <div className="flex justify-center px-4 pb-16 pt-[26px] md:px-[26px]">
        <div className="w-full max-w-[640px]">
          {back}
          <div className="sheet-notice px-7 pb-8 pt-9 md:px-10">
            <div className="text-[11px] font-bold uppercase tracking-eyebrow opacity-60">
              Notice · {bubbleName}
              {post.comments_count === 0 ? ' · no replies' : ` · ${post.comments_count} replies`}
            </div>
            <h1 className="mt-4 font-serif text-[30px] font-normal leading-[1.15] md:text-4xl">
              {post.title}
            </h1>
            {post.body && (
              <div className="mt-5 whitespace-pre-wrap text-[16.5px] leading-[1.75] opacity-90">
                {post.body}
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-board-850/20 pt-5">
              {post.author_detail && (
                <>
                  <div className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full bg-board-850 text-xs font-bold text-amber">
                    {initials(displayName(post.author_detail))}
                  </div>
                  <div>
                    <div className="text-sm font-semibold">
                      {displayName(post.author_detail)}
                    </div>
                    <div className="text-[12.5px] opacity-70">
                      {post.author_detail.role !== 'student' && `${post.author_detail.role} · `}
                      posted {shortTime(post.created_at)}
                    </div>
                  </div>
                </>
              )}
              {/* The one thing a paper noticeboard can never tell you. */}
              <div className="ml-auto text-[13px] opacity-70">
                {post.read_count === 0
                  ? 'nobody has cleared it yet'
                  : `${post.read_count} ${post.read_count === 1 ? 'person has' : 'people have'} read it`}
              </div>
            </div>

            {post.is_removed && (
              <div className="mt-5 rounded-md bg-board-850/15 px-4 py-3 text-[12.5px]">
                <b>Taken down by a moderator</b>
                {post.removed_by_detail && <> · {displayName(post.removed_by_detail)}</>}
                {post.removed_reason && <div className="mt-1 italic">“{post.removed_reason}”</div>}
              </div>
            )}

            <div className="mt-[22px] flex flex-wrap gap-2.5">
              {post.is_read ? (
                <div className="rounded-md border border-board-850/35 px-5 py-3 text-sm font-semibold opacity-70">
                  ✓ Cleared from your board
                </div>
              ) : (
                <button
                  onClick={() => markRead.mutate()}
                  disabled={markRead.isPending}
                  className="flex-1 rounded-md bg-board-850 py-3 text-sm font-bold text-amber transition-opacity hover:opacity-90 disabled:opacity-50 sm:flex-none sm:px-7"
                >
                  Got it - clear from my board
                </button>
              )}
              <Link
                to={`/bubbles/${post.forum_detail?.bubble}`}
                className="rounded-md border border-board-850/35 px-5 py-3 text-sm font-semibold"
              >
                Back to {bubbleName}
              </Link>
            </div>
          </div>

          {actions}

          {post.shared_into.length > 0 && (
            <div className="mt-3 text-[11.5px] text-chalk-faint">
              Also up on{' '}
              {post.shared_into.map((s, i) => (
                <span key={s.bubble}>
                  {i > 0 && ', '}
                  <Link to={`/bubbles/${s.bubble}`} className="text-amber hover:underline">
                    {s.bubble_name}
                  </Link>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ---------------- a slip ---------------- */
  return (
    <div className="flex justify-center px-4 pb-16 pt-[26px] md:px-[26px]">
      <div className="w-full max-w-[700px]">
        {back}

        <div className="sheet-paper px-7 pb-9 pt-9 md:px-[42px]">
          <div className="text-[12.5px] tracking-[.04em] text-paper-quiet">
            {bubbleName}
            {forum && ` · ${forum.title}`}
          </div>

          <h1 className="mt-3.5 font-serif text-[28px] font-normal leading-tight text-paper-ink md:text-[34px]">
            {post.title}
          </h1>

          <div className="mt-4 flex items-center gap-[11px]">
            <div className="flex h-[30px] w-[30px] flex-none items-center justify-center rounded-full bg-paper-edge text-[11px] font-semibold text-paper-body">
              {post.author_detail ? initials(displayName(post.author_detail)) : '-'}
            </div>
            <div className="text-[13.5px] text-paper-quiet">
              {post.author_detail ? (
                <Link to={`/users/${post.author_detail.id}`} className="hover:text-paper-ink">
                  {displayName(post.author_detail)}
                </Link>
              ) : (
                'Deleted user'
              )}
              {post.author_detail && post.author_detail.role !== 'student' && (
                <span className="font-semibold text-paper-rule">
                  {' '}
                  {post.author_detail.role}
                </span>
              )}{' '}
              · {shortTime(post.created_at)}
            </div>
            <VoteArrows
              className="ml-auto"
              score={post.score}
              myVote={post.my_vote}
              onVote={(v) => vote.mutate(v)}
            />
          </div>

          {post.is_removed && (
            <div className="mt-5 rounded-md border-l-[3px] border-paper-rule bg-paper-teacher px-4 py-3 text-[13px] text-paper-body">
              <b>Taken down by a moderator</b>
              {post.removed_by_detail && <> · {displayName(post.removed_by_detail)}</>}
              {post.removed_reason && <div className="mt-1 italic">“{post.removed_reason}”</div>}
            </div>
          )}

          {post.body && (
            <div className="mt-[22px] whitespace-pre-wrap text-base leading-[1.75] text-paper-body">
              {post.body}
            </div>
          )}

          {post.poll_options.length > 0 && (
            <div className="mt-6 max-w-md">
              <PollBars
                options={post.poll_options}
                myOption={post.my_poll_option}
                onVote={(o) => pollVote.mutate(o)}
                onPaper
              />
            </div>
          )}

          {forum?.allow_comments === false ? (
            <div className="mt-8 border-t border-black/[.14] pt-5 text-[13px] text-paper-quiet">
              Replies are off for this forum.
            </div>
          ) : (
            <>
              <div className="mt-[34px] border-t border-black/[.14] pt-[22px] text-[13px] tracking-[.04em] text-paper-quiet">
                {post.comments_count} {post.comments_count === 1 ? 'REPLY' : 'REPLIES'}
              </div>

              {all.length === 0 ? (
                <div className="mt-5 text-[14px] text-paper-quiet">
                  No replies yet.
                </div>
              ) : (
                <CommentTree
                  all={all}
                  parent={null}
                  depth={0}
                  postId={postId}
                  currentUserId={user?.id ?? -1}
                  onReply={setParentId}
                  canReply={commentsAllowed}
                />
              )}

              {commentsAllowed && (
                <div className="mt-[30px] border-t border-black/[.14] pt-[22px]">
                  {replyingTo && (
                    <div className="mb-2 flex items-center gap-2 text-[12.5px] text-paper-quiet">
                      Replying to{' '}
                      <b className="text-paper-body">
                        {replyingTo.author_detail
                          ? displayName(replyingTo.author_detail)
                          : 'a deleted reply'}
                      </b>
                      <button
                        className="font-semibold text-paper-rule hover:underline"
                        onClick={() => setParentId(null)}
                      >
                        cancel
                      </button>
                    </div>
                  )}
                  {error && (
                    <div className="mb-2 rounded-md bg-rose-900/10 px-3 py-2 text-[12.5px] text-rose-800">
                      {error}
                    </div>
                  )}
                  <div className="flex items-start gap-3">
                    <div className="flex h-[30px] w-[30px] flex-none items-center justify-center rounded-full bg-amber text-[11px] font-bold text-board-850">
                      {initials(displayName(user))}
                    </div>
                    <div className="flex-1">
                      <textarea
                        rows={reply ? 3 : 1}
                        className="w-full resize-y bg-transparent text-[15px] leading-relaxed text-paper-ink outline-none placeholder:text-paper-ghost"
                        placeholder="Write a reply…"
                        value={reply}
                        onChange={(e) => setReply(e.target.value)}
                      />
                      {reply.trim() && (
                        <button
                          className="mt-2 rounded-md bg-paper-ink px-5 py-2.5 text-[13px] font-bold text-paper transition-opacity hover:opacity-90 disabled:opacity-50"
                          disabled={submitComment.isPending}
                          onClick={() => submitComment.mutate()}
                        >
                          {submitComment.isPending ? <Spinner className="h-3.5 w-3.5" /> : 'Reply'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {actions}

        {post.shared_into.length > 0 && (
          <div className="mt-3 text-[11.5px] text-chalk-faint">
            Also up on{' '}
            {post.shared_into.map((s, i) => (
              <span key={s.bubble}>
                {i > 0 && ', '}
                <Link to={`/bubbles/${s.bubble}`} className="text-amber hover:underline">
                  {s.bubble_name}
                </Link>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** The thread written down the slip. Everything here is ink on paper. */
function CommentTree({
  all,
  parent,
  depth,
  postId,
  currentUserId,
  onReply,
  canReply,
}: {
  all: Comment[];
  parent: number | null;
  depth: number;
  postId: number;
  currentUserId: number;
  onReply: (id: number) => void;
  canReply: boolean;
}) {
  const qc = useQueryClient();
  const items = all.filter((c) => c.parent === parent);

  const refresh = () => qc.invalidateQueries({ queryKey: ['post-comments', postId] });
  const vote = useMutation({
    mutationFn: ({ id, v }: { id: number; v: 1 | -1 }) => comments.vote(id, v),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => comments.remove(id),
    onSuccess: refresh,
  });

  if (!items.length) return null;

  return (
    <div className={clsx(depth > 0 && 'mt-[18px] border-l-2 border-black/[.12] pl-5')}>
      {items.map((c) => {
        const author = c.author_detail;
        const isTeacher = author?.role === 'teacher' || author?.role === 'staff';
        const gone = c.is_deleted || c.is_removed;

        if (gone) {
          return (
            <div key={c.id} className="mt-[22px] first:mt-0">
              {/* A reply that isn't there any more still holds its place, so
                  the replies underneath it don't come loose. */}
              <div className="flex items-center gap-3 text-[14.5px] italic text-paper-ghost">
                {c.is_removed ? (
                  <span>
                    This reply was taken down
                    {c.removed_by_detail && ` by ${displayName(c.removed_by_detail)}`}
                    {c.removed_reason && ` - “${c.removed_reason}”`}
                  </span>
                ) : (
                  <span>This reply was deleted</span>
                )}
                {c.can_moderate && c.is_removed && (
                  <span className="text-[12.5px] not-italic text-paper-quiet">
                    <CommentModeratorActions commentId={c.id} isRemoved postId={postId} onPaper />
                  </span>
                )}
              </div>
              <CommentTree
                all={all}
                parent={c.id}
                depth={depth + 1}
                postId={postId}
                currentUserId={currentUserId}
                onReply={onReply}
                canReply={canReply}
              />
            </div>
          );
        }

        return (
          <div key={c.id} className="mt-[22px] first:mt-0">
            {/* A teacher's answer is usually the answer, so it goes on headed
                paper with a rule down the side. */}
            <div
              className={clsx(
                isTeacher && 'rounded-sm border-l-[3px] border-paper-rule bg-paper-teacher px-[19px] py-[17px]',
              )}
            >
              <div className="text-sm text-paper-body">
                {author ? (
                  <Link to={`/users/${author.id}`} className="font-bold hover:underline">
                    {displayName(author)}
                  </Link>
                ) : (
                  <b>Deleted user</b>
                )}
                {author && author.role !== 'student' && (
                  <span className="font-semibold text-[#8a6a1f]"> {author.role}</span>
                )}
                <span className="text-paper-faint"> · {shortTime(c.created_at)}</span>
              </div>
              <div className="mt-1.5 whitespace-pre-wrap text-[15.5px] leading-[1.65] text-paper-body">
                {c.body}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-[18px] text-[13px] text-paper-faint">
                <button
                  onClick={() => vote.mutate({ id: c.id, v: 1 })}
                  className={clsx('transition-colors hover:text-paper-ink', c.my_vote === 1 && 'font-bold text-paper-ink')}
                >
                  ▲ {c.score}
                </button>
                {canReply && (
                  <button className="hover:text-paper-ink" onClick={() => onReply(c.id)}>
                    Reply
                  </button>
                )}
                {c.author === currentUserId ? (
                  <button className="hover:text-rose-700" onClick={() => remove.mutate(c.id)}>
                    Delete
                  </button>
                ) : (
                  <ReportButton comment={c.id} onPaper />
                )}
                {c.can_moderate && c.author !== currentUserId && (
                  <CommentModeratorActions
                    commentId={c.id}
                    isRemoved={c.is_removed}
                    postId={postId}
                    onPaper
                  />
                )}
              </div>
            </div>

            <CommentTree
              all={all}
              parent={c.id}
              depth={depth + 1}
              postId={postId}
              currentUserId={currentUserId}
              onReply={onReply}
              canReply={canReply}
            />
          </div>
        );
      })}
    </div>
  );
}
