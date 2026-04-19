import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { comments, forums, posts } from '@/api';
import { Avatar } from '@/components/Avatar';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Spinner } from '@/components/Spinner';
import { useAuth } from '@/stores/auth';
import { apiErrorMessage, timeAgo } from '@/lib/format';
import type { Comment, Post } from '@/api/types';

export default function PostDetail() {
  const { id } = useParams();
  const postId = Number(id);
  const qc = useQueryClient();
  const { user } = useAuth();

  const { data: post, isLoading } = useQuery({ queryKey: ['post', postId], queryFn: () => posts.get(postId) });
  const { data: forum } = useQuery({
    queryKey: ['forum', post?.forum],
    queryFn: () => forums.get(post!.forum),
    enabled: !!post,
  });
  const { data: commentList } = useQuery({
    queryKey: ['post-comments', postId],
    queryFn: () => posts.comments(postId),
  });

  const vote = useMutation({
    mutationFn: (v: 1 | -1) => posts.vote(postId, v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['post', postId] }),
  });
  const pollVote = useMutation({
    mutationFn: (option: number) => posts.pollVote(postId, option),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['post', postId] }),
  });

  const [reply, setReply] = useState('');
  const [parentId, setParentId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submitComment = useMutation({
    mutationFn: () => comments.create({ post: postId, parent: parentId ?? undefined, body: reply }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['post-comments', postId] });
      qc.invalidateQueries({ queryKey: ['post', postId] });
      setReply('');
      setParentId(null);
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  if (isLoading || !post) return <div className="flex justify-center p-12"><Spinner /></div>;

  return (
    <div>
      <Breadcrumbs
        items={[
          { to: '/forums', label: 'Forums' },
          forum ? { to: `/forums/${forum.id}`, label: forum.title } : { label: '...' },
          { label: post.title },
        ]}
      />

      <article className="card mb-4 p-5">
        <div className="mb-2 flex items-center gap-2">
          <Avatar name={post.author_detail?.username} src={post.author_detail?.avatar} />
          <div>
            <div className="text-sm font-medium text-slate-800">
              {post.author_detail ? (
                <Link to={`/users/${post.author_detail.id}`} className="hover:underline">
                  {post.author_detail.username}
                </Link>
              ) : (
                'unknown'
              )}
            </div>
            <div className="text-xs text-slate-500">{timeAgo(post.created_at)}</div>
          </div>
        </div>
        <h1 className="mb-2 text-2xl font-bold text-slate-900">{post.title}</h1>
        {post.body && <div className="prose prose-slate max-w-none whitespace-pre-wrap text-slate-700">{post.body}</div>}

        {post.poll_options.length > 0 && (
          <div className="mt-4 space-y-2">
            {(() => {
              const total = post.poll_options.reduce((s, o) => s + o.votes_count, 0) || 1;
              return post.poll_options.map((o) => {
                const pct = Math.round((o.votes_count / total) * 100);
                return (
                  <button
                    key={o.id}
                    className="relative block w-full overflow-hidden rounded-md border border-slate-200 px-3 py-2 text-left text-sm hover:border-brand-400"
                    onClick={() => pollVote.mutate(o.id)}
                  >
                    <div className="absolute inset-y-0 left-0 bg-brand-100" style={{ width: `${pct}%` }} />
                    <div className="relative flex justify-between">
                      <span className="font-medium text-slate-800">{o.text}</span>
                      <span className="text-slate-500">
                        {o.votes_count} · {pct}%
                      </span>
                    </div>
                  </button>
                );
              });
            })()}
          </div>
        )}

        <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-3 text-sm">
          <button className="btn-ghost" onClick={() => vote.mutate(1)}>
            ▲
          </button>
          <span className="font-semibold text-slate-700">{post.score}</span>
          <button className="btn-ghost" onClick={() => vote.mutate(-1)}>
            ▼
          </button>
          <span className="text-slate-500">· {post.comments_count} comments</span>
        </div>
      </article>

      {forum?.allow_comments !== false && (
        <div className="card mb-4 p-4">
          <div className="mb-2 text-sm font-medium text-slate-700">
            {parentId ? 'Reply' : 'Add a comment'}{' '}
            {parentId && (
              <button className="ml-2 text-xs text-slate-500 hover:underline" onClick={() => setParentId(null)}>
                cancel
              </button>
            )}
          </div>
          {error && <div className="mb-2 rounded bg-rose-50 p-2 text-sm text-rose-700">{error}</div>}
          <textarea className="input mb-2" rows={3} value={reply} onChange={(e) => setReply(e.target.value)} />
          <button
            className="btn-primary"
            disabled={!reply.trim() || submitComment.isPending}
            onClick={() => submitComment.mutate()}
          >
            {submitComment.isPending ? <Spinner className="h-4 w-4" /> : 'Submit'}
          </button>
        </div>
      )}

      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase text-slate-500">Comments</h2>
        <CommentTree
          all={commentList ?? []}
          parent={null}
          depth={0}
          currentUserId={user?.id ?? -1}
          onReply={(id) => setParentId(id)}
          post={post}
        />
      </div>
    </div>
  );
}

function CommentTree({
  all,
  parent,
  depth,
  currentUserId,
  onReply,
}: {
  all: Comment[];
  parent: number | null;
  depth: number;
  currentUserId: number;
  onReply: (id: number) => void;
  post: Post;
}) {
  const qc = useQueryClient();
  const items = all.filter((c) => c.parent === parent);

  const vote = useMutation({
    mutationFn: ({ id, v }: { id: number; v: 1 | -1 }) => comments.vote(id, v),
    onSuccess: (_d, vars) => {
      // Best-effort optimistic refresh
      qc.invalidateQueries({ queryKey: ['post-comments'] });
      void vars;
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => comments.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['post-comments'] }),
  });

  if (!items.length && depth === 0) {
    return <div className="text-sm text-slate-500">No comments yet.</div>;
  }
  return (
    <div className={clsx(depth > 0 && 'ml-6 border-l border-slate-200 pl-4')}>
      {items.map((c) => (
        <div key={c.id} className="py-3">
          <div className="mb-1 flex items-center gap-2">
            <Avatar name={c.author_detail?.username} src={c.author_detail?.avatar} size="sm" />
            <div className="text-sm font-medium text-slate-800">{c.author_detail?.username ?? 'unknown'}</div>
            <div className="text-xs text-slate-500">{timeAgo(c.created_at)}</div>
          </div>
          <div className="whitespace-pre-wrap text-sm text-slate-700">{c.body}</div>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
            <button onClick={() => vote.mutate({ id: c.id, v: 1 })}>▲</button>
            <span>{c.score}</span>
            <button onClick={() => vote.mutate({ id: c.id, v: -1 })}>▼</button>
            <button className="hover:underline" onClick={() => onReply(c.id)}>
              Reply
            </button>
            {c.author === currentUserId && (
              <button className="text-rose-600 hover:underline" onClick={() => remove.mutate(c.id)}>
                Delete
              </button>
            )}
          </div>
          <CommentTree all={all} parent={c.id} depth={depth + 1} currentUserId={currentUserId} onReply={onReply} post={undefined as never} />
        </div>
      ))}
    </div>
  );
}
