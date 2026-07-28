import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chat } from '@/api';
import { Modal } from '@/components/Modal';
import { Spinner } from '@/components/Spinner';
import { PaneHeader, PaneItem } from '@/components/ChatPanes';
import { apiErrorMessage } from '@/lib/format';

/** The left pane of the Rooms screen: shared by the index and a single room. */
export function RoomsListPane() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', is_private: false });
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['rooms', search],
    queryFn: () => chat.rooms.list(search.trim() ? { search: search.trim() } : undefined),
  });

  const create = useMutation({
    mutationFn: () => chat.rooms.create(form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['rooms'] });
      setOpen(false);
      setForm({ name: '', description: '', is_private: false });
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  const rooms = data?.results ?? [];

  return (
    <>
      <PaneHeader
        title="Rooms"
        searchValue={search}
        onSearch={setSearch}
        placeholder="Search rooms…"
      />
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3">
        {isLoading && <Spinner className="mx-auto mt-6 h-5 w-5" />}
        {rooms.map((r) => (
          <PaneItem
            key={r.id}
            to={`/rooms/${r.id}`}
            title={r.name}
            tag={
              r.bubble_name ? (
                <span className="badge-outline flex-none">{r.bubble_name}</span>
              ) : r.is_private ? (
                <span className="flex-none text-[10px] text-chalk-faint" title="Private">
                  🔒
                </span>
              ) : null
            }
            subtitle={
              r.last_message
                ? r.last_message.is_deleted
                  ? 'Message deleted'
                  : `${r.last_message.sender_name ?? 'Someone'}: ${r.last_message.body}`
                : `${r.members_count} member${r.members_count === 1 ? '' : 's'}`
            }
            muted={!r.last_message}
          />
        ))}
        {!isLoading && rooms.length === 0 && (
          <div className="px-3.5 py-4 text-[12.5px] text-chalk-faint">
            {search.trim() ? 'No rooms match that.' : 'No rooms yet.'}
          </div>
        )}
      </div>
      <button
        onClick={() => setOpen(true)}
        className="flex-none px-5 py-4 text-left text-xs font-semibold text-amber transition-colors hover:text-amber-light"
      >
        + New room
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Create room"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={create.isPending} onClick={() => create.mutate()}>
              {create.isPending ? <Spinner className="h-4 w-4 text-board-900" /> : 'Create'}
            </button>
          </>
        }
      >
        {error && (
          <div className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-300">
            {error}
          </div>
        )}
        <div className="space-y-3">
          <div>
            <label className="label">Name</label>
            <input
              className="input"
              autoFocus
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea
              className="textarea"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-chalk-quiet">
            <input
              type="checkbox"
              className="accent-amber"
              checked={form.is_private}
              onChange={(e) => setForm({ ...form, is_private: e.target.checked })}
            />
            Private (invite only)
          </label>
        </div>
      </Modal>
    </>
  );
}
