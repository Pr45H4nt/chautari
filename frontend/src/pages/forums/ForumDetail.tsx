import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { bubbles, forums, posts } from '@/api';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { EmptyState } from '@/components/EmptyState';
import { Compose } from '@/components/Compose';
import { Spinner } from '@/components/Spinner';
import { BoardCard } from '@/components/PostBits';
import { forumTone } from '@/lib/forum';
import type { Forum } from '@/api/types';

/** The one-line explanation of what this kind of forum is for. */
function forumSummary(forum: Forum): string {
  const bits: string[] = [];
  if (forum.forum_type === 'notice') bits.push('one-way');
  if (!forum.allow_comments) bits.push('comments off');
  if (forum.is_locked) bits.push('locked');
  bits.push(`${forum.posts_count} post${forum.posts_count === 1 ? '' : 's'}`);
  return bits.join(' · ');
}

export default function ForumDetail() {
  const { id } = useParams();
  const forumId = Number(id);
  const qc = useQueryClient();
  const [composing, setComposing] = useState(false);

  const { data: forum, isLoading } = useQuery({
    queryKey: ['forum', forumId],
    queryFn: () => forums.get(forumId),
  });
  const { data: bubble } = useQuery({
    queryKey: ['bubble', forum?.bubble],
    queryFn: () => bubbles.get(forum!.bubble),
    enabled: !!forum,
  });
  const { data: postList } = useQuery({
    queryKey: ['posts', { forum: forumId }],
    queryFn: () => posts.list({ forum: forumId }),
  });

  const refreshPosts = () => qc.invalidateQueries({ queryKey: ['posts'] });
  const clear = useMutation({
    mutationFn: (pid: number) => posts.markRead(pid),
    onSuccess: refreshPosts,
  });
  const pollVote = useMutation({
    mutationFn: ({ post, option }: { post: number; option: number }) =>
      posts.pollVote(post, option),
    onSuccess: refreshPosts,
  });


  if (isLoading || !forum) {
    return (
      <div className="flex justify-center p-12">
        <Spinner />
      </div>
    );
  }

  const tone = forumTone[forum.forum_type];
  // The server decides. Re-deriving it here would get campus and programme
  // bubbles wrong: a student has no level on those bubbles but may still post
  // in their discussion forums.
  const canPost = forum.can_post;

  const results = postList?.results ?? [];

  return (
    <div>
      <header className="page pb-5 pt-[26px]">
        <Breadcrumbs
          items={[
            ...(bubble?.path ?? []).map((p) => ({ to: `/bubbles/${p.id}`, label: p.name })),
            { label: forum.title },
          ]}
        />
        <div className="mt-2.5 flex flex-wrap items-end gap-4">
          <h1 className="display text-[32px] md:text-[44px]">{forum.title}</h1>
          <span
            className={clsx(
              'mb-1.5 flex-none',
              forum.forum_type === 'notice' ? 'badge-solid' : 'badge-amber',
            )}
          >
            {tone.label}
          </span>
          <span className="mb-2 text-[12.5px] text-chalk-quiet">{forumSummary(forum)}</span>
          {canPost && (
            <button className="btn-primary btn-sm mb-1 ml-auto" onClick={() => setComposing(true)}>
              {forum.forum_type === 'notice' ? 'Post a notice' : forum.forum_type === 'poll' ? 'Ask a poll' : 'Write a post'}
            </button>
          )}
        </div>
        {forum.description && (
          <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-chalk-quiet">
            {forum.description}
          </p>
        )}
      </header>

      <div className="page pb-10 pt-6">
        {!results.length ? (
          <EmptyState
            title="Nothing posted yet"
            description={
              canPost
                ? 'Be the first to post here.'
                : forum.forum_type === 'notice'
                  ? 'Notices from your teachers and CR will appear here.'
                  : 'Nothing has been posted here yet.'
            }
            action={
              canPost ? (
                <button className="btn-ghost" onClick={() => setComposing(true)}>
                  Write a post
                </button>
              ) : undefined
            }
          />
        ) : (
          /* The forum's own column, in the same materials as everywhere else:
             a notice is amber until you clear it, a slip is paper. */
          <div className="flex flex-col gap-3">
            {results.map((p) => (
              <BoardCard
                key={p.id}
                post={p}
                showBoard={false}
                onClear={() => clear.mutate(p.id)}
                onVote={(o) => pollVote.mutate({ post: p.id, option: o })}
              />
            ))}
          </div>
        )}
      </div>

      {composing && (
        <Compose
          bubbleId={forum.bubble}
          bubbleName={forum.bubble_name}
          reach={bubble?.members_count ?? 0}
          forums={[forum]}
          initial={forum.forum_type}
          canOpenForum={false}
          onClose={() => setComposing(false)}
        />
      )}
    </div>
  );
}
