import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { bubbles } from '@/api';
import { useAuth } from '@/stores/auth';
import { Modal } from '@/components/Modal';
import { Spinner } from '@/components/Spinner';
import { apiErrorMessage, slugify } from '@/lib/format';
import type { BubbleTree as Tree, BubbleType } from '@/api/types';

/**
 * Campus: every bubble there is.
 *
 * The tree itself is public - that is how you find a bubble to ask to join -
 * but nothing inside a bubble you're not in is readable, and the server
 * enforces that. Bubbles you're already in are marked, so the tree reads as
 * "where I am" as much as "what exists".
 */
export default function BubblesIndex() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    bubble_type: 'campus' as BubbleType,
    description: '',
  });
  const [error, setError] = useState<string | null>(null);

  const { data: roots, isLoading } = useQuery({
    queryKey: ['bubbles', 'roots'],
    queryFn: bubbles.roots,
  });
  const { data: mine } = useQuery({ queryKey: ['bubbles', 'mine'], queryFn: bubbles.mine });

  const trees = useQueries({
    queries: (roots ?? []).map((r) => ({
      queryKey: ['bubbles', 'tree', r.id],
      queryFn: () => bubbles.tree(r.id),
    })),
  });

  const searching = search.trim().length > 1;
  const { data: results, isFetching: searchLoading } = useQuery({
    queryKey: ['bubbles', 'search', search],
    queryFn: () => bubbles.list({ search: search.trim() }),
    enabled: searching,
  });


  const memberIds = useMemo(() => new Set((mine ?? []).map((b) => b.id)), [mine]);
  // Every step from a root down to a bubble you're in, so those branches are
  // already open and you land looking at your own class.
  const onMyPath = useMemo(() => {
    const ids = new Set<number>();
    for (const b of mine ?? []) for (const step of b.path) ids.add(step.id);
    return ids;
  }, [mine]);

  const create = useMutation({
    mutationFn: () => bubbles.create({ ...form, parent: null }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bubbles'] });
      setOpen(false);
      setForm({ name: '', slug: '', bubble_type: 'campus', description: '' });
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  const campus = roots?.[0];

  return (
    <div className="page pb-16 pt-[26px]">
      <div className="flex flex-wrap items-baseline gap-3.5 px-0.5">
        <h1 className="display text-[30px]">{campus?.name ?? 'Campus'}</h1>
        <div className="text-[13px] text-chalk-faint">
          {user?.institution && <span className="font-deva">{user.institution}</span>}
          {user?.institution && ' · '}
          {campus?.members_count ?? 0} people
        </div>
        {user?.role === 'staff' && (
          <button className="btn-ghost btn-sm ml-auto" onClick={() => setOpen(true)}>
            + New campus
          </button>
        )}
      </div>
      <p className="mt-1.5 px-0.5 text-sm text-chalk-quiet">
        Every bubble on campus. Visit the ones you're in, ask to join the rest.
      </p>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search for a bubble, a subject, or a person…"
        className="well mt-5 w-full max-w-[420px] text-chalk outline-none focus:border-amber"
      />

      {isLoading && <Spinner className="mx-auto my-16 h-6 w-6" />}

      {searching ? (
        <div className="mt-7">
          <div className="eyebrow">
            {searchLoading ? 'Searching…' : `${results?.count ?? 0} matches`}
          </div>
          <div className="mt-3 flex flex-col gap-0.5">
            {results?.results.map((b) => (
              <Link
                key={b.id}
                to={`/bubbles/${b.id}`}
                className="flex flex-wrap items-center gap-3 rounded-lg px-3.5 py-3 transition-colors hover:bg-board-800"
              >
                <span className="text-[15px] text-chalk">{b.name}</span>
                <span className="text-[12.5px] text-chalk-faint">
                  {b.path
                    .slice(0, -1)
                    .map((p) => p.name)
                    .join(' · ')}
                </span>
                {memberIds.has(b.id) && (
                  <span className="ml-auto flex-none text-[12.5px] text-amber">you're here</span>
                )}
              </Link>
            ))}
            {!searchLoading && !results?.results.length && (
              <div className="px-3.5 py-3 text-[13px] text-chalk-faint">
                Nothing on campus matches “{search.trim()}”.
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="eyebrow mt-8">Programs</div>
          <div className="mt-3 flex flex-col gap-2.5">
            {trees.map((q, i) =>
              q.data ? (
                q.data.children.length ? (
                  q.data.children.map((program) => (
                    <BoardBranch
                      key={program.id}
                      node={program}
                      depth={0}
                      memberIds={memberIds}
                      onMyPath={onMyPath}
                    />
                  ))
                ) : (
                  <div key={q.data.id} className="card px-[19px] py-4 text-[13px] text-chalk-faint">
                    No programs on this campus yet.
                  </div>
                )
              ) : (
                <div key={roots?.[i]?.id ?? i} className="card flex justify-center p-8">
                  <Spinner />
                </div>
              ),
            )}
          </div>

        </>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Create a campus"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={create.isPending}
              onClick={() => create.mutate()}
            >
              {create.isPending ? <Spinner className="h-4 w-4" /> : 'Create'}
            </button>
          </>
        }
      >
        {error && (
          <div className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-300">
            {error}
          </div>
        )}
        <label className="label">Name</label>
        <input
          className="input"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value, slug: slugify(e.target.value) })}
        />
        <label className="label mt-3">Slug</label>
        <input
          className="input"
          value={form.slug}
          onChange={(e) => setForm({ ...form, slug: e.target.value })}
        />
      </Modal>
    </div>
  );
}

/**
 * One branch of the campus tree. A bubble you're in is pulled out in amber
 * with a way straight in; the rest offer a way to ask.
 */
function BoardBranch({
  node,
  depth,
  memberIds,
  onMyPath,
}: {
  node: Tree;
  depth: number;
  memberIds: Set<number>;
  onMyPath: Set<number>;
}) {
  const [open, setOpen] = useState(() => onMyPath.has(node.id));
  const mine = memberIds.has(node.id);
  const hasChildren = node.children.length > 0;

  const row = (
    <div
      className={clsx(
        'flex items-center gap-3',
        depth === 0
          ? 'bg-board-750 px-[19px] py-[15px]'
          : 'border-t border-board-700 py-3 pr-[19px]',
        mine && depth > 0 && 'bg-gradient-to-r from-amber/[.07] to-transparent',
      )}
      style={depth > 0 ? { paddingLeft: `${19 + depth * 23}px` } : undefined}
    >
      {hasChildren ? (
        <button
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Collapse' : 'Expand'}
          className="flex-none text-xs text-chalk-faint transition-colors hover:text-chalk"
        >
          {open ? '▾' : '▸'}
        </button>
      ) : (
        <span className="w-2.5 flex-none" />
      )}

      <Link
        to={`/bubbles/${node.id}`}
        className={clsx(
          'truncate transition-colors',
          depth === 0
            ? 'text-base font-semibold text-chalk-bright hover:text-amber'
            : mine
              ? 'text-sm font-semibold text-amber'
              : 'text-sm text-chalk-dim hover:text-chalk',
        )}
      >
        {node.name}
      </Link>

      {mine && depth === 0 && (
        <span className="flex-none text-[12.5px] text-amber">you're here</span>
      )}

      <div className="ml-auto flex-none pl-3 text-[12.5px] text-chalk-faint">
        {mine ? (
          <Link to={`/bubbles/${node.id}`} className="font-semibold text-amber">
            open →
          </Link>
        ) : hasChildren ? (
          <span>
            {node.children.length} {node.children.length === 1 ? 'bubble' : 'bubbles'}
          </span>
        ) : (
          <Link
            to={`/bubbles/${node.id}`}
            className="whitespace-nowrap rounded-full border border-board-500 px-3.5 py-[5px] font-semibold text-chalk-muted transition-colors hover:border-amber hover:text-amber"
          >
            Ask to join
          </Link>
        )}
      </div>
    </div>
  );

  if (depth === 0) {
    return (
      <div
        className={clsx(
          'overflow-hidden rounded-lg border bg-board-800',
          onMyPath.has(node.id) ? 'border-board-500' : 'border-board-600',
        )}
      >
        {row}
        {open &&
          node.children.map((child) => (
            <BoardBranch
              key={child.id}
              node={child}
              depth={depth + 1}
              memberIds={memberIds}
              onMyPath={onMyPath}
            />
          ))}
      </div>
    );
  }

  return (
    <>
      {row}
      {open &&
        node.children.map((child) => (
          <BoardBranch
            key={child.id}
            node={child}
            depth={depth + 1}
            memberIds={memberIds}
            onMyPath={onMyPath}
          />
        ))}
    </>
  );
}
