import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { bubbles } from '@/api';
import { useAuth } from '@/stores/auth';
import { Modal } from '@/components/Modal';
import { Spinner } from '@/components/Spinner';
import { EmptyState } from '@/components/EmptyState';
import { apiErrorMessage, slugify } from '@/lib/format';
import type { BubbleType } from '@/api/types';

export default function BubblesIndex() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: roots, isLoading } = useQuery({ queryKey: ['bubbles', 'roots'], queryFn: bubbles.roots });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', slug: '', bubble_type: 'campus' as BubbleType, description: '' });
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => bubbles.create({ ...form, parent: null }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bubbles'] });
      setOpen(false);
      setForm({ name: '', slug: '', bubble_type: 'campus', description: '' });
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  const canCreateRoot = user?.role === 'staff';

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bubbles</h1>
          <p className="text-sm text-slate-500">Browse the institutional hierarchy.</p>
        </div>
        {canCreateRoot && (
          <button className="btn-primary" onClick={() => setOpen(true)}>
            + New campus
          </button>
        )}
      </div>

      {isLoading && (
        <div className="flex justify-center p-12">
          <Spinner />
        </div>
      )}
      {!isLoading && (!roots || roots.length === 0) && (
        <EmptyState
          title="No bubbles yet"
          description={canCreateRoot ? 'Create the first campus to get started.' : 'Ask Staff to set up your campus.'}
        />
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {roots?.map((b) => (
          <Link key={b.id} to={`/bubbles/${b.id}`} className="card p-4 transition hover:border-brand-300 hover:shadow">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-lg">🏛️</span>
              <span className="badge bg-slate-100 text-slate-600">{b.bubble_type}</span>
            </div>
            <div className="font-semibold text-slate-800">{b.name}</div>
            {b.description && <div className="mt-1 line-clamp-2 text-sm text-slate-500">{b.description}</div>}
            <div className="mt-3 text-xs text-slate-400">{b.children_count} children</div>
          </Link>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Create campus"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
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
            <input
              className="input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value, slug: slugify(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Slug</label>
            <input className="input" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </div>
          <div>
            <label className="label">Type</label>
            <select
              className="input"
              value={form.bubble_type}
              onChange={(e) => setForm({ ...form, bubble_type: e.target.value as BubbleType })}
            >
              {(['campus', 'program', 'semester', 'section', 'subject', 'other'] as BubbleType[]).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Description</label>
            <textarea
              className="input"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
