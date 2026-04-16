import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { bubbles, forums } from '@/api';
import { useAuth } from '@/stores/auth';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import BubbleTree from '@/components/BubbleTree';
import { Modal } from '@/components/Modal';
import { Spinner } from '@/components/Spinner';
import { LevelBadge } from '@/components/RoleBadge';
import { Avatar } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { apiErrorMessage, slugify, timeAgo } from '@/lib/format';
import type { BubbleType, ForumType, PermissionLevel } from '@/api/types';

const childTypeOf: Record<BubbleType, BubbleType> = {
  campus: 'program',
  program: 'semester',
  semester: 'section',
  section: 'subject',
  subject: 'other',
  other: 'other',
};

export default function BubbleDetail() {
  const { id } = useParams();
  const bubbleId = Number(id);
  const { user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'overview' | 'forums' | 'members' | 'requests'>('overview');
  const [createBubbleOpen, setCreateBubbleOpen] = useState(false);
  const [createForumOpen, setCreateForumOpen] = useState(false);

  const { data: bubble, isLoading } = useQuery({
    queryKey: ['bubble', bubbleId],
    queryFn: () => bubbles.get(bubbleId),
  });
  const { data: tree } = useQuery({
    queryKey: ['bubble-tree', bubbleId],
    queryFn: () => bubbles.tree(bubbleId),
  });
  const { data: myLevel } = useQuery({
    queryKey: ['bubble-my-level', bubbleId],
    queryFn: () => bubbles.myLevel(bubbleId),
  });
  const { data: forumList } = useQuery({
    queryKey: ['forums', { bubble: bubbleId }],
    queryFn: () => forums.list({ bubble: bubbleId }),
  });
  const { data: members } = useQuery({
    queryKey: ['bubble-memberships', bubbleId],
    queryFn: () => bubbles.memberships(bubbleId),
  });
  const { data: joinReqs } = useQuery({
    queryKey: ['join-requests', bubbleId],
    queryFn: () => bubbles.joinRequests.list({ bubble: bubbleId }),
  });

  const requestJoin = useMutation({
    mutationFn: () => bubbles.joinRequests.create(bubbleId, ''),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['join-requests'] }),
  });
  const approve = useMutation({
    mutationFn: (rid: number) => bubbles.joinRequests.approve(rid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['join-requests'] });
      qc.invalidateQueries({ queryKey: ['bubble-memberships'] });
    },
  });
  const reject = useMutation({
    mutationFn: (rid: number) => bubbles.joinRequests.reject(rid),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['join-requests'] }),
  });

  if (isLoading || !bubble) return <div className="flex justify-center p-12"><Spinner /></div>;

  const level = myLevel?.level ?? null;
  const isMod = level === 'mod' || level === 'owner' || level === 'root' || user?.role === 'staff';
  const isOwner = level === 'owner' || level === 'root' || user?.role === 'staff';

  return (
    <div>
      <Breadcrumbs
        items={[
          { to: '/bubbles', label: 'Bubbles' },
          ...bubble.path.slice(0, -1).map((p) => ({ to: `/bubbles/${p.id}`, label: p.name })),
          { label: bubble.name },
        ]}
      />

      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{bubble.name}</h1>
            <span className="badge bg-slate-100 text-slate-600">{bubble.bubble_type}</span>
            {level && <LevelBadge level={level} />}
          </div>
          {bubble.description && <p className="max-w-2xl text-slate-600">{bubble.description}</p>}
        </div>
        <div className="flex gap-2">
          {isOwner && (
            <button className="btn-secondary" onClick={() => setCreateBubbleOpen(true)}>
              + Sub-bubble
            </button>
          )}
          {!level && (
            <button
              className="btn-primary"
              disabled={requestJoin.isPending}
              onClick={() => requestJoin.mutate()}
            >
              {requestJoin.isSuccess ? 'Requested' : 'Request to join'}
            </button>
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-1 border-b border-slate-200">
        {(['overview', 'forums', 'members', 'requests'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={clsx(
              'border-b-2 px-3 py-2 text-sm font-medium capitalize',
              tab === t
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-700',
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <h2 className="mb-2 text-sm font-semibold uppercase text-slate-500">Hierarchy</h2>
            {tree ? <BubbleTree tree={tree} /> : <Spinner />}
          </div>
          <div>
            <h2 className="mb-2 text-sm font-semibold uppercase text-slate-500">Latest forums</h2>
            {forumList?.results.length ? (
              <div className="space-y-2">
                {forumList.results.slice(0, 5).map((f) => (
                  <Link key={f.id} to={`/forums/${f.id}`} className="card block p-3 hover:border-brand-300">
                    <div className="flex items-center justify-between">
                      <div className="font-medium text-slate-800">{f.title}</div>
                      <span className="badge bg-slate-100 text-slate-600">{f.forum_type}</span>
                    </div>
                    <div className="text-xs text-slate-500">{f.posts_count} posts · {timeAgo(f.created_at)}</div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState title="No forums in this bubble." />
            )}
          </div>
        </div>
      )}

      {tab === 'forums' && (
        <div>
          <div className="mb-3 flex justify-end">
            <button className="btn-primary" onClick={() => setCreateForumOpen(true)}>
              + New forum
            </button>
          </div>
          {forumList?.results.length ? (
            <div className="space-y-2">
              {forumList.results.map((f) => (
                <Link key={f.id} to={`/forums/${f.id}`} className="card block p-4 hover:border-brand-300">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold text-slate-800">{f.title}</div>
                    <span className="badge bg-slate-100 text-slate-600">{f.forum_type}</span>
                  </div>
                  {f.description && <div className="mt-1 line-clamp-2 text-sm text-slate-500">{f.description}</div>}
                  <div className="mt-2 text-xs text-slate-400">
                    {f.posts_count} posts · created {timeAgo(f.created_at)}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="No forums yet." />
          )}
        </div>
      )}

      {tab === 'members' && (
        <div>
          {members?.length ? (
            <div className="card divide-y divide-slate-200">
              {members.map((m) => (
                <div key={m.id} className="flex items-center gap-3 p-3">
                  <Avatar name={m.user_detail.username} src={m.user_detail.avatar} />
                  <div className="flex-1">
                    <Link to={`/users/${m.user_detail.id}`} className="font-medium text-slate-800 hover:underline">
                      {m.user_detail.username}
                    </Link>
                    <div className="text-xs text-slate-500">
                      {m.user_detail.first_name} {m.user_detail.last_name}
                    </div>
                  </div>
                  <LevelBadge level={m.level as PermissionLevel} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No members yet." />
          )}
        </div>
      )}

      {tab === 'requests' && (
        <div>
          {joinReqs?.results.length ? (
            <div className="card divide-y divide-slate-200">
              {joinReqs.results.map((r) => (
                <div key={r.id} className="flex items-center gap-3 p-3">
                  <Avatar name={r.user_detail.username} src={r.user_detail.avatar} />
                  <div className="flex-1">
                    <div className="font-medium text-slate-800">{r.user_detail.username}</div>
                    <div className="text-xs text-slate-500">{r.message || '—'}</div>
                  </div>
                  <span
                    className={clsx(
                      'badge',
                      r.status === 'pending' && 'bg-amber-100 text-amber-800',
                      r.status === 'approved' && 'bg-emerald-100 text-emerald-800',
                      r.status === 'rejected' && 'bg-rose-100 text-rose-800',
                    )}
                  >
                    {r.status}
                  </span>
                  {isMod && r.status === 'pending' && (
                    <div className="flex gap-1">
                      <button className="btn-secondary" onClick={() => approve.mutate(r.id)}>
                        Approve
                      </button>
                      <button className="btn-ghost" onClick={() => reject.mutate(r.id)}>
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No join requests." />
          )}
        </div>
      )}

      <CreateSubBubble
        open={createBubbleOpen}
        onClose={() => setCreateBubbleOpen(false)}
        parentId={bubbleId}
        defaultType={childTypeOf[bubble.bubble_type]}
      />
      <CreateForum
        open={createForumOpen}
        onClose={() => setCreateForumOpen(false)}
        bubbleId={bubbleId}
      />
    </div>
  );
}

function CreateSubBubble({ open, onClose, parentId, defaultType }: { open: boolean; onClose: () => void; parentId: number; defaultType: BubbleType }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: '', slug: '', bubble_type: defaultType, description: '' });
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => bubbles.create({ ...form, parent: parentId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bubble-tree'] });
      qc.invalidateQueries({ queryKey: ['bubble', parentId] });
      onClose();
      setForm({ name: '', slug: '', bubble_type: defaultType, description: '' });
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create sub-bubble"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={create.isPending} onClick={() => create.mutate()}>
            {create.isPending ? <Spinner className="h-4 w-4" /> : 'Create'}
          </button>
        </>
      }
    >
      {error && <div className="mb-3 rounded bg-rose-50 p-2 text-rose-700">{error}</div>}
      <div className="space-y-3">
        <div>
          <label className="label">Name</label>
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, slug: slugify(e.target.value) })} />
        </div>
        <div>
          <label className="label">Slug</label>
          <input className="input" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
        </div>
        <div>
          <label className="label">Type</label>
          <select className="input" value={form.bubble_type} onChange={(e) => setForm({ ...form, bubble_type: e.target.value as BubbleType })}>
            {(['campus', 'program', 'semester', 'section', 'subject', 'other'] as BubbleType[]).map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>
    </Modal>
  );
}

function CreateForum({ open, onClose, bubbleId }: { open: boolean; onClose: () => void; bubbleId: number }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<{ title: string; description: string; forum_type: ForumType; allow_comments: boolean }>(
    { title: '', description: '', forum_type: 'discussion', allow_comments: true },
  );
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => forums.create({ ...form, bubble: bubbleId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['forums'] });
      onClose();
      setForm({ title: '', description: '', forum_type: 'discussion', allow_comments: true });
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create forum"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={create.isPending} onClick={() => create.mutate()}>
            {create.isPending ? <Spinner className="h-4 w-4" /> : 'Create'}
          </button>
        </>
      }
    >
      {error && <div className="mb-3 rounded bg-rose-50 p-2 text-rose-700">{error}</div>}
      <div className="space-y-3">
        <div>
          <label className="label">Title</label>
          <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </div>
        <div>
          <label className="label">Type</label>
          <select className="input" value={form.forum_type} onChange={(e) => setForm({ ...form, forum_type: e.target.value as ForumType })}>
            <option value="discussion">Discussion</option>
            <option value="notice">Notice (mods only)</option>
            <option value="poll">Poll (mods only)</option>
          </select>
        </div>
        <div>
          <label className="label">Description</label>
          <textarea className="input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={form.allow_comments} onChange={(e) => setForm({ ...form, allow_comments: e.target.checked })} />
          Allow comments
        </label>
      </div>
    </Modal>
  );
}
