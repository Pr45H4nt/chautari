import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { bubbles as bubblesApi, posts as postsApi } from '@/api';
import { useAuth } from '@/stores/auth';
import { Spinner } from '@/components/Spinner';
import { NoticeCard, PostCard, PollCard } from '@/components/PostBits';
import { answerFor } from '@/lib/forum';
import { nepaliDate } from '@/lib/format';
import type { ForumType } from '@/api/types';

const MUST_READ = 4;
const TALKED_ABOUT = 5;
const ASKING = 3;

/**
 * Your board: everything from every bubble you're in, sorted into the three
 * questions a student actually has - what must I read, what is the class
 * talking about, and what is waiting on me.
 *
 * Deliberately not one reverse-chronological feed. A notice posted on Monday
 * is still a notice on Thursday, and a feed buries it under whatever came
 * after.
 */
export default function Home() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const today = new Date();
  const bs = nepaliDate(today);

  const { data: recent, isLoading } = useQuery({
    queryKey: ['posts', 'board'],
    queryFn: () => postsApi.list(),
  });
  const { data: myBubbles } = useQuery({ queryKey: ['bubbles', 'mine'], queryFn: bubblesApi.mine });

  const refresh = () => qc.invalidateQueries({ queryKey: ['posts'] });
  const clear = useMutation({ mutationFn: (id: number) => postsApi.markRead(id), onSuccess: refresh });
  const pollVote = useMutation({
    mutationFn: ({ post, option }: { post: number; option: number }) =>
      postsApi.pollVote(post, option),
    onSuccess: refresh,
  });

  const all = (recent?.results ?? []).filter((p) => !p.is_removed);
  const byType = (t: ForumType) => all.filter((p) => p.forum_detail?.forum_type === t);

  const notices = byType('notice');
  const owed = notices.filter((p) => !p.is_read);
  const cleared = notices.filter((p) => p.is_read);
  const discussions = byType('discussion').slice(0, TALKED_ABOUT);
  const polls = byType('poll');
  const openPolls = polls.filter((p) => p.my_poll_option === null);
  const toClear = owed.length + openPolls.length;

  // Pinned notices you've already read still belong on the wall - they're the
  // standing ones, not the new ones.
  const stillPinned = cleared.filter((p) => p.is_pinned).slice(0, 2);

  // The board renders when there is something on it, not when you hold a
  // membership: staff are in no bubble yet see the whole campus.
  const hasBoard = all.length > 0 || !!myBubbles?.length;

  return (
    <div className="page pb-10 pt-6">
      <div className="flex flex-wrap items-baseline gap-3.5 px-1 pb-5">
        <h1 className="display text-[30px]">
          Namaste, {user?.first_name || user?.username}
        </h1>
        <div className="text-[13px] text-chalk-faint">
          {format(today, 'EEEE d MMMM')}
          {bs && <span className="font-deva"> · {bs}</span>}
        </div>
        {toClear > 0 && (
          <div className="ml-auto text-[13px] text-amber">
            {toClear} post{toClear === 1 ? '' : 's'} to clear
          </div>
        )}
      </div>

      {isLoading && <Spinner className="mx-auto my-16 h-6 w-6" />}

      {!isLoading && !hasBoard && (
        <div className="max-w-xl px-1 py-10">
          <div className="font-serif text-[26px] text-chalk-bright">Your board is empty</div>
          <p className="mt-3 text-sm leading-relaxed text-chalk-quiet">
            You're not in any bubble yet. Find your section or a subject on the campus tree and ask
            to join. Everything on this screen fills in from there.
          </p>
          <Link to="/bubbles" className="btn-primary mt-5">
            Find a bubble
          </Link>
        </div>
      )}

      {!isLoading && hasBoard && (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          {/* ---------- what you must read ---------- */}
          <div className="flex flex-col gap-3">
            <div className="eyebrow-amber pl-1">Must read · {owed.length}</div>

            {owed.slice(0, MUST_READ).map((p) => (
              <NoticeCard key={p.id} post={p} onClear={() => clear.mutate(p.id)} />
            ))}

            {owed.length === 0 && (
              <div className="hint-box px-4 py-5 text-center text-[12.5px]">
                Nothing owed. You're clear.
              </div>
            )}

            <Link to="/drawer" className="hint-box block px-4 py-5 text-center text-[12.5px]">
              read posts fall into the drawer →
            </Link>

            {stillPinned.length > 0 && (
              <>
                <div className="eyebrow pl-1 pt-3">Still pinned</div>
                {stillPinned.map((p) => (
                  <NoticeCard key={p.id} post={p} />
                ))}
              </>
            )}
          </div>

          {/* ---------- what the class is talking about ---------- */}
          <div className="flex flex-col gap-3">
            <div className="eyebrow-quiet pl-1">Being talked about</div>
            {discussions.map((p) => (
              <PostCard key={p.id} post={p} answer={answerFor(p)} />
            ))}
            {discussions.length === 0 && (
              <div className="hint-box px-4 py-5 text-center text-[12.5px]">
                Nothing has been posted lately.
              </div>
            )}
          </div>

          {/* ---------- what is waiting on you ---------- */}
          <div className="flex flex-col gap-3">
            <div className="eyebrow-quiet pl-1">Asking you</div>
            {[...openPolls, ...polls.filter((p) => p.my_poll_option !== null)]
              .slice(0, ASKING)
              .map((p) => (
                <PollCard
                  key={p.id}
                  post={p}
                  onVote={(o) => pollVote.mutate({ post: p.id, option: o })}
                />
              ))}
            {polls.length === 0 && (
              <div className="hint-box px-4 py-5 text-center text-[12.5px]">
                Nothing is asking anything of you.
              </div>
            )}

            {!!myBubbles?.length && (
              <>
                <div className="eyebrow pl-1 pt-3">Your bubbles</div>
                <div className="flex flex-wrap gap-2">
                  {myBubbles.map((b) => (
                    <Link key={b.id} to={`/bubbles/${b.id}`} className="pill-mine">
                      {b.name}
                      {b.level && b.level !== 'member' && (
                        <span className="text-amber">{b.level}</span>
                      )}
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
