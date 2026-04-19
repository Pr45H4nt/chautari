import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { bubbles, forums, posts } from '@/api';
import { Avatar } from '@/components/Avatar';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { EmptyState } from '@/components/EmptyState';
import { Modal } from '@/components/Modal';
import { Spinner } from '@/components/Spinner';
import { apiErrorMessage, timeAgo } from '@/lib/format';

export default function ForumDetail() {
  const { id } = useParams();
  const forumId = Number(id);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: forum, isLoading } = useQuery({ queryKey: ['forum', forumId], queryFn: () => forums.get(forumId) });
  const { data: bubble } = useQuery({
    queryKey: ['bubble', forum?.bubble],
    queryFn: () => bubbles.get(forum!.bubble),
    enabled: !!forum,
  });
  const { data: postList } = useQuery({
    queryKey: ['posts', { forum: forumId }],
    queryFn: () => posts.list({ forum: forumId }),
  });

  const [newPost, setNewPost] = useState({ title: '', body: '', poll_options: ['', ''] });
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () =>
      posts.create({
        forum: forumId,
        title: newPost.title,
        body: newPost.body,
        poll_options_input:
          forum?.forum_type === 'poll' ? newPost.poll_options.filter((o) => o.trim()) : undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['posts'] });
      setOpen(false);
      setNewPost({ title: '', body: '', poll_options: ['', ''] });
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  if (isLoading || !forum) return <div className="flex justify-center p-12"><Spinner /></div>;

  return (
    <div>
      <Breadcrumbs
        items={[
          { to: '/bubbles', label: 'Bubbles' },
          ...(bubble?.path ?? []).map((p) => ({ to: `/bubbles/${p.id}`, label: p.name })),
          { to: `/bubbles/${forum.bubble}`, label: 'Forums' },
          { label: forum.title },
        ]}
      />
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{forum.title}</h1>
            <span className="badge bg-slate-100 text-slate-600">{forum.forum_type}</span>
            {forum.is_locked && <span className="badge bg-rose-100 text-rose-700">locked</span>}
          </div>
          {forum.description && <p className="max-w-2xl text-slate-600">{forum.description}</p>}
        </div>
        {!forum.is_locked && (
          <button className="btn-primary" onClick={() => setOpen(true)}>
            + New post
          </button>
        )}
      </div>

      {!postList?.results.length ? (
        <EmptyState title="No posts yet" description="Be the first to start a thread." />
      ) : (
        <div className="space-y-2">
          {postList.results.map((p) => (
            <Link
              key={p.id}
              to={`/posts/${p.id}`}
              className={clsx('card flex gap-3 p-4 hover:border-brand-300', p.is_pinned && 'border-amber-200 bg-amber-50/40')}
            >
              <Avatar name={p.author_detail?.username} src={p.author_detail?.avatar} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {p.is_pinned && <span className="badge bg-amber-100 text-amber-800">📌 pinned</span>}
                  <div className="font-semibold text-slate-800">{p.title}</div>
                </div>
                {p.body && <div className="line-clamp-2 text-sm text-slate-500">{p.body}</div>}
                <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                  <span>{p.author_detail?.username ?? 'unknown'}</span>
                  <span>{timeAgo(p.created_at)}</span>
                  <span>↑ {p.score}</span>
                  <span>{p.comments_count} comments</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New post"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-primary" disabled={create.isPending} onClick={() => create.mutate()}>
              {create.isPending ? <Spinner className="h-4 w-4" /> : 'Post'}
            </button>
          </>
        }
      >
        {error && <div className="mb-3 rounded bg-rose-50 p-2 text-rose-700">{error}</div>}
        <div className="space-y-3">
          <div>
            <label className="label">Title</label>
            <input className="input" value={newPost.title} onChange={(e) => setNewPost({ ...newPost, title: e.target.value })} />
          </div>
          <div>
            <label className="label">Body</label>
            <textarea className="input" rows={5} value={newPost.body} onChange={(e) => setNewPost({ ...newPost, body: e.target.value })} />
          </div>
          {forum.forum_type === 'poll' && (
            <div>
              <label className="label">Poll options</label>
              {newPost.poll_options.map((o, i) => (
                <input
                  key={i}
                  className="input mb-2"
                  placeholder={`Option ${i + 1}`}
                  value={o}
                  onChange={(e) => {
                    const next = [...newPost.poll_options];
                    next[i] = e.target.value;
                    setNewPost({ ...newPost, poll_options: next });
                  }}
                />
              ))}
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setNewPost({ ...newPost, poll_options: [...newPost.poll_options, ''] })}
              >
                + Add option
              </button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
