import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { bubbles as bubblesApi, posts as postsApi } from '@/api';
import { Spinner } from '@/components/Spinner';
import { ActivityRow } from '@/components/PostBits';
import type { ForumType, Post } from '@/api/types';

const filters: { value: ForumType | 'all'; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'notice', label: 'Notices only' },
  { value: 'discussion', label: 'Slips' },
  { value: 'poll', label: 'Polls' },
];

/**
 * The drawer.
 *
 * Clearing a notice off your board doesn't destroy it - it ends up in here,
 * with everything else ever posted in a bubble you're in. That is
 * what makes clearing safe: the board stays about what is still owed, and
 * nothing is lost by tidying it.
 */
export default function Drawer() {
  const [type, setType] = useState<ForumType | 'all'>('all');
  const [bubble, setBubble] = useState<number | 'all'>('all');
  const [search, setSearch] = useState('');

  const searching = search.trim().length > 1;
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['posts', 'drawer', type, bubble, search.trim()],
    queryFn: () =>
      postsApi.list({
        ...(type === 'all' ? {} : { forum__forum_type: type }),
        ...(bubble === 'all' ? {} : { forum__bubble: bubble }),
        ...(searching ? { search: search.trim() } : {}),
      }),
  });
  const { data: myBubbles } = useQuery({ queryKey: ['bubbles', 'mine'], queryFn: bubblesApi.mine });

  const rows = data?.results ?? [];
  const groups = groupByAge(rows);

  return (
    <div className="page pb-16 pt-[26px]">
      <div className="flex flex-wrap items-baseline gap-3.5 px-0.5">
        <h1 className="display text-[30px]">The drawer</h1>
        <div className="text-[13px] text-chalk-faint">
          everything ever posted in your bubbles
        </div>
      </div>
      <p className="mt-1.5 px-0.5 text-sm text-chalk-quiet">
        Posts you clear don't disappear. They end up in here, searchable.
      </p>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search every notice, post and reply…"
        className="well mt-5 w-full max-w-[420px] text-chalk outline-none focus:border-amber"
      />

      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        {filters.map((f) => (
          <button
            key={f.value}
            onClick={() => setType(f.value)}
            className={
              type === f.value
                ? 'rounded-full border border-board-500 bg-board-750 px-[15px] py-[7px] text-[13px] text-chalk-bright'
                : 'rounded-full border border-board-600 px-[15px] py-[7px] text-[13px] text-chalk-quiet transition-colors hover:border-board-500 hover:text-chalk'
            }
          >
            {f.label}
          </button>
        ))}

        <span className="mx-1.5 h-5 w-px bg-board-600" />

        <select
          value={bubble}
          onChange={(e) => setBubble(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="rounded-full border border-board-600 bg-transparent px-[15px] py-[7px] text-[13px] text-chalk-quiet outline-none transition-colors hover:border-board-500 hover:text-chalk"
        >
          <option value="all" className="bg-board-800">
            All bubbles
          </option>
          {myBubbles?.map((b) => (
            <option key={b.id} value={b.id} className="bg-board-800">
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {(isLoading || isFetching) && <Spinner className="mx-auto my-14 h-6 w-6" />}

      {!isLoading &&
        groups.map(
          (g) =>
            g.rows.length > 0 && (
              <div key={g.label}>
                <div className="eyebrow mt-7">{g.label}</div>
                <div className="mt-2.5 flex flex-col gap-0.5">
                  {g.rows.map((p) => (
                    <ActivityRow key={p.id} post={p} />
                  ))}
                </div>
              </div>
            ),
        )}

      {!isLoading && rows.length === 0 && (
        <div className="mt-12 text-[13px] text-chalk-faint">
          {searching
            ? `Nothing in your drawer matches “${search.trim()}”.`
            : 'Your drawer is empty. Anything posted in your bubbles ends up here.'}
        </div>
      )}

      {!isLoading && data && data.count > rows.length && (
        <div className="mt-6 pl-3.5 text-[13px] text-chalk-faint">
          Showing {rows.length} of {data.count}.{' '}
          <span className="text-amber">Search</span> to find something older.
        </div>
      )}
    </div>
  );
}

/** This week / this month / earlier - the way you'd actually look for a thing. */
function groupByAge(rows: Post[]) {
  const now = Date.now();
  const day = 86_400_000;
  const buckets = [
    { label: 'This week', rows: [] as Post[], max: 7 * day },
    { label: 'Earlier this month', rows: [] as Post[], max: 31 * day },
    { label: 'Older', rows: [] as Post[], max: Infinity },
  ];
  for (const p of rows) {
    const age = now - new Date(p.created_at).getTime();
    (buckets.find((b) => age <= b.max) ?? buckets[2]).rows.push(p);
  }
  return buckets;
}
