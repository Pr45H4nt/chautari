import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { forums } from '@/api';
import { Spinner } from '@/components/Spinner';
import { EmptyState } from '@/components/EmptyState';
import { forumTone } from '@/lib/forum';
import { shortTime } from '@/lib/format';
import type { ForumType } from '@/api/types';

const filters: { value: ForumType | 'all'; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'notice', label: 'Notices' },
  { value: 'discussion', label: 'Discussions' },
  { value: 'poll', label: 'Polls' },
];

export default function ForumsIndex() {
  const [type, setType] = useState<ForumType | 'all'>('all');
  const { data, isLoading } = useQuery({
    queryKey: ['forums', 'all', type],
    queryFn: () => forums.list(type === 'all' ? undefined : { forum_type: type }),
  });

  const results = data?.results ?? [];

  return (
    <div>
      <header className="page pb-5 pt-[26px]">
        <div className="flex flex-wrap items-end gap-4">
          <h1 className="display text-[30px]">Forums</h1>
          <span className="mb-1.5 text-[12.5px] text-chalk-quiet">
            every forum you can reach, across all your bubbles
          </span>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <button
              key={f.value}
              onClick={() => setType(f.value)}
              className={clsx(
                'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                type === f.value
                  ? 'border-amber bg-amber text-board-900'
                  : 'border-board-500 text-chalk-quiet hover:border-amber hover:text-amber',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      <div className="page pb-10 pt-6">
        {isLoading && (
          <div className="flex justify-center p-12">
            <Spinner />
          </div>
        )}
        {!isLoading && results.length === 0 && (
          <EmptyState
            title="No forums here"
            description={
              type === 'all'
                ? 'Open a bubble you belong to and create the first one.'
                : `Nothing of this kind yet. Try another filter.`
            }
            action={
              <Link to="/bubbles" className="btn-ghost">
                Browse bubbles
              </Link>
            }
          />
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((f) => {
            const tone = forumTone[f.forum_type];
            return (
              <Link
                key={f.id}
                to={`/forums/${f.id}`}
                className={clsx(
                  'block px-5 py-4',
                  f.forum_type === 'notice' ? 'notice-cleared card-hover-amber' : 'card card-hover',
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={clsx('text-[10.5px] font-bold uppercase tracking-tag', tone.text)}
                  >
                    {tone.label}
                  </span>
                  {f.is_locked && <span className="badge-outline">Locked</span>}
                  {!f.allow_comments && f.forum_type !== 'notice' && (
                    <span className="badge-outline">Comments off</span>
                  )}
                </div>
                <div className="mt-2 font-serif text-lg leading-snug text-chalk-bright">{f.title}</div>
                <div className="mt-1 text-[11.5px] text-chalk-faint">{f.bubble_name}</div>
                {f.description && (
                  <div className="mt-2 line-clamp-2 text-[12.5px] leading-relaxed text-chalk-quiet">
                    {f.description}
                  </div>
                )}
                <div className="mt-3 text-[11.5px] text-chalk-faint">
                  {f.posts_count} post{f.posts_count === 1 ? '' : 's'} · {shortTime(f.created_at)}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
