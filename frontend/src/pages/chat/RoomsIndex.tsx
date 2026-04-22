import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chat } from '@/api';
import { Modal } from '@/components/Modal';
import { Spinner } from '@/components/Spinner';
import { EmptyState } from '@/components/EmptyState';
import { apiErrorMessage } from '@/lib/format';

export default function RoomsIndex() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['rooms'], queryFn: () => chat.rooms.list() });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', is_private: false });
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => chat.rooms.create(form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['rooms'] });
      setOpen(false);
      setForm({ name: '', description: '', is_private: false });
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });
  const join = useMutation({
    mutationFn: (id: number) => chat.rooms.join(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rooms'] }),
  });

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Rooms</h1>
          <p className="text-sm text-slate-500">Group chat for academic coordination.</p>
        </div>
        <button className="btn-primary" onClick={() => setOpen(true)}>+ New room</button>
      </div>

      {isLoading && <div className="flex justify-center p-12"><Spinner /></div>}
      {!isLoading && (!data || data.results.length === 0) && (
        <EmptyState title="No rooms yet" description="Create one above to get started." />
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data?.results.map((r) => (
          <div key={r.id} className="card p-4">
            <div className="mb-1 flex items-center justify-between">
              <Link to={`/rooms/${r.id}`} className="font-semibold text-slate-800 hover:text-brand-700">
                {r.name}
              </Link>
              {r.is_private && <span className="badge bg-purple-100 text-purple-800">private</span>}
            </div>
            {r.description && <div className="line-clamp-2 text-sm text-slate-500">{r.description}</div>}
            <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
              <span>{r.members_count} members</span>
              {!r.is_member ? (
                <button className="btn-secondary" onClick={() => join.mutate(r.id)}>
                  Join
                </button>
              ) : (
                <Link to={`/rooms/${r.id}`} className="btn-secondary">Open</Link>
              )}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Create room"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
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
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.is_private} onChange={(e) => setForm({ ...form, is_private: e.target.checked })} />
            Private (invite only)
          </label>
        </div>
      </Modal>
    </div>
  );
}
