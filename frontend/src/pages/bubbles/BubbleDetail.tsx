import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bubbles, chat, forums, posts as postsApi } from '@/api';
import { useAuth } from '@/stores/auth';
import { Modal } from '@/components/Modal';
import { Spinner } from '@/components/Spinner';
import { Avatar } from '@/components/Avatar';
import { NoticeCard, PostCard, PollCard } from '@/components/PostBits';
import { Compose } from '@/components/Compose';
import { answerFor } from '@/lib/forum';
import { apiErrorMessage, displayName, roleLabel, slugify } from '@/lib/format';
import type { BubbleType, ForumType } from '@/api/types';

const childTypeOf: Record<BubbleType, BubbleType> = {
  campus: 'program',
  program: 'semester',
  semester: 'section',
  section: 'subject',
  subject: 'other',
  other: 'other',
};

/** What to call the bubbles hanging under this one. */
const childLabel: Record<BubbleType, string> = {
  campus: 'Programs',
  program: 'Semesters',
  semester: 'Sections',
  section: 'Subjects',
  subject: 'Groups',
  other: 'Sub-bubbles',
};

const MEMBER_PREVIEW = 5;
// Each column previews its board; "all notices →" and the board pills below
// are the way to everything else.
const NOTICE_PREVIEW = 4;
const DISCUSSION_PREVIEW = 5;
const POLL_PREVIEW = 2;

export default function BubbleDetail() {
  const { id } = useParams();
  const bubbleId = Number(id);
  const { user } = useAuth();
  const qc = useQueryClient();
  const [createBubbleOpen, setCreateBubbleOpen] = useState(false);
  const [compose, setCompose] = useState<ForumType | null>(null);
  const [newForumOpen, setNewForumOpen] = useState(false);
  const [joinMessage, setJoinMessage] = useState('');
  const [joinOpen, setJoinOpen] = useState(false);

  const { data: bubble, isLoading } = useQuery({
    queryKey: ['bubble', bubbleId],
    queryFn: () => bubbles.get(bubbleId),
  });
  const { data: myLevel, isLoading: levelLoading } = useQuery({
    queryKey: ['bubble-my-level', bubbleId],
    queryFn: () => bubbles.myLevel(bubbleId),
  });
  const level = myLevel?.level ?? null;
  const isMember = !!level;
  // Three states, not two. `level` inherits downward only, so the programme
  // above your section reports null exactly like a sibling section does - but
  // one broadcasts its notices to you and the other is closed. Only the server
  // can tell them apart, and `can_read` is its answer.
  const canRead = bubble?.can_read ?? false;

  const { data: children } = useQuery({
    queryKey: ['bubbles', 'children', bubbleId],
    queryFn: () => bubbles.list({ parent: bubbleId }),
  });

  // Content follows `can_read`, so a bubble above yours shows its notices here
  // rather than hiding behind an "ask to join" wall. Gating the queries keeps
  // a visit to a closed bubble at one clean request instead of a burst of 403s.
  const { data: forumList } = useQuery({
    queryKey: ['forums', { bubble: bubbleId }],
    queryFn: () => forums.list({ bubble: bubbleId }),
    enabled: canRead,
  });
  const { data: bubblePosts } = useQuery({
    queryKey: ['posts', { bubble: bubbleId }],
    queryFn: () => postsApi.list({ forum__bubble: bubbleId }),
    enabled: canRead,
  });
  // The roster is deliberately stricter than content on the server: a campus
  // notice is addressed to you, a directory of every student on campus is not.
  const { data: members } = useQuery({
    queryKey: ['bubble-memberships', bubbleId],
    queryFn: () => bubbles.memberships(bubbleId),
    enabled: isMember,
  });
  const { data: roomList } = useQuery({
    queryKey: ['rooms', { bubble: bubbleId }],
    queryFn: () => chat.rooms.list({ bubble: bubbleId }),
    enabled: canRead,
  });
  const { data: joinReqs } = useQuery({
    queryKey: ['join-requests', bubbleId],
    queryFn: () => bubbles.joinRequests.list({ bubble: bubbleId, status: 'pending' }),
    enabled: isMember,
  });

  const requestJoin = useMutation({
    mutationFn: () => bubbles.joinRequests.create(bubbleId, joinMessage),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['join-requests'] });
      setJoinOpen(false);
      setJoinMessage('');
    },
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
  const refreshPosts = () => qc.invalidateQueries({ queryKey: ['posts'] });
  const clear = useMutation({
    mutationFn: (pid: number) => postsApi.markRead(pid),
    onSuccess: refreshPosts,
  });
  const pollVote = useMutation({
    mutationFn: ({ post, option }: { post: number; option: number }) =>
      postsApi.pollVote(post, option),
    onSuccess: refreshPosts,
  });

  // Wait for the level too, or a member sees the locked state flash first.
  if (isLoading || levelLoading || !bubble) {
    return (
      <div className="flex justify-center p-12">
        <Spinner />
      </div>
    );
  }

  const isMod = level === 'mod' || level === 'owner' || level === 'root' || user?.role === 'staff';
  const isOwner = level === 'owner' || level === 'root' || user?.role === 'staff';

  const all = (bubblePosts?.results ?? []).filter((p) => !p.is_removed);
  // Split by what a post *is*, not by when it arrived. A notice buried under
  // three days of chatter is a notice nobody read.
  const byType = (t: ForumType) => all.filter((p) => p.forum_detail?.forum_type === t);

  const allNotices = byType('notice');
  // Uncleared first, then pinned: the column reads top-down as what you owe.
  const notices = [...allNotices]
    .sort(
      (a, b) =>
        Number(a.is_read) - Number(b.is_read) || Number(b.is_pinned) - Number(a.is_pinned),
    )
    .slice(0, NOTICE_PREVIEW);
  const unreadNotices = allNotices.filter((p) => !p.is_read).length;
  const discussions = byType('discussion').slice(0, DISCUSSION_PREVIEW);
  const polls = byType('poll')
    .sort((a, b) => Number(a.my_poll_option !== null) - Number(b.my_poll_option !== null))
    .slice(0, POLL_PREVIEW);

  // A number on a subject pill is what that subject still wants from you.
  const owedPerChild = new Map<number, number>();
  for (const p of all) {
    const b = p.forum_detail?.bubble;
    const t = p.forum_detail?.forum_type;
    if (!b || b === bubbleId) continue;
    if ((t === 'notice' && !p.is_read) || (t === 'poll' && p.my_poll_option === null)) {
      owedPerChild.set(b, (owedPerChild.get(b) ?? 0) + 1);
    }
  }

  const noticeForum = forumList?.results.find((f) => f.forum_type === 'notice');

  const pending = joinReqs?.results ?? [];
  const shownMembers = members?.slice(0, MEMBER_PREVIEW);

  return (
    <div className="page pb-10 pt-6">
      <div className="flex flex-wrap items-baseline gap-3.5 px-1 pb-5">
        <h1 className="display text-[30px]">{bubble.name}</h1>
        <div className="text-[13px] text-chalk-faint">
          {bubble.path.length > 1 &&
            bubble.path
              .slice(0, -1)
              .map((p) => p.name)
              .join(' · ') + ' · '}
          {bubble.members_count} {bubble.members_count === 1 ? 'person' : 'people'}
          {level && level !== 'member' && <span className="text-amber"> · you moderate this bubble</span>}
        </div>

        <div className="ml-auto flex flex-none flex-wrap gap-2.5">
          {isMod && (
            <button className="btn-primary btn-sm" onClick={() => setCompose('notice')}>
              Post a notice
            </button>
          )}
          {canRead && (
            <button className="btn-ghost btn-sm" onClick={() => setCompose('discussion')}>
              Write a post
            </button>
          )}
          {isMod && (
            <button className="btn-ghost btn-sm" onClick={() => setNewForumOpen(true)}>
              + New forum
            </button>
          )}
          {isOwner && (
            <button className="btn-ghost btn-sm" onClick={() => setCreateBubbleOpen(true)}>
              + Sub-bubble
            </button>
          )}
          {!level && canRead && (
            <button className="btn-ghost btn-sm" onClick={() => setJoinOpen(true)}>
              Ask to join
            </button>
          )}
        </div>
      </div>

      {bubble.description && (
        <p className="max-w-2xl px-1 pb-5 text-sm leading-relaxed text-chalk-quiet">
          {bubble.description}
        </p>
      )}

      {/* A bubble you can read but aren't in. Say which, and why. */}
      {canRead && !isMember && (
        <div className="mb-5 max-w-3xl rounded-[3px] border border-board-500 bg-board-800 px-4 py-3.5 text-[12.5px] leading-relaxed text-chalk-quiet">
          <b className="text-amber">This board is above yours.</b> Anything pinned here reaches you
          and everyone on the boards beneath it, and you can write a post. Notices and polls stay
          with the people who keep it, and its member list isn't yours to see.
        </div>
      )}

      {!canRead ? (
        /* A closed door, not an empty room. That the bubble exists is how you
           find one to ask to join; nothing on it is readable, and the server
           enforces that too. */
        <div className="max-w-[560px] py-10">
          <div className="font-serif text-[26px] leading-tight text-chalk-bright">
            You're not in {bubble.name}
          </div>
          <p className="mt-3 text-sm leading-relaxed text-chalk-quiet">
            Its notices, posts and members are for the people in this bubble. Ask to join and its
            moderators will see your request.
          </p>
          <div className="mt-5 flex gap-2.5">
            <button className="btn-primary" onClick={() => setJoinOpen(true)}>
              Ask to join
            </button>
            {bubble.path.length > 1 && (
              <Link
                to={`/bubbles/${bubble.path[bubble.path.length - 2].id}`}
                className="btn-ghost"
              >
                Back up a level
              </Link>
            )}
          </div>
          {requestJoin.isSuccess && (
            <div className="mt-4 text-[13px] text-amber">
              Sent. You're waiting at the edge of this bubble now.
            </div>
          )}

          {children?.results.length ? (
            <>
              <div className="eyebrow mt-10">{childLabel[bubble.bubble_type]} under it</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {children.results.map((c) => (
                  <Link key={c.id} to={`/bubbles/${c.id}`} className="pill">
                    {c.name}
                    <span className="text-chalk-faint">{c.members_count}</span>
                  </Link>
                ))}
              </div>
            </>
          ) : null}
        </div>
      ) : (
        <>
          {isMod && pending.length > 0 && (
            <div className="mb-5 max-w-3xl">
              <div className="text-[11px] font-bold uppercase tracking-eyebrow text-moss">
                Waiting at the edge · {pending.length}
              </div>
              <div className="mt-3 flex flex-col gap-0.5">
                {pending.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center gap-3.5 rounded-lg px-3.5 py-3 transition-colors hover:bg-board-800"
                  >
                    <Avatar
                      name={displayName(r.user_detail)}
                      src={r.user_detail.avatar}
                      size="md"
                      quiet
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/users/${r.user_detail.id}`}
                        className="text-[15px] text-chalk hover:text-amber"
                      >
                        {displayName(r.user_detail)}
                      </Link>
                      {r.message && (
                        <div className="mt-0.5 truncate text-[12.5px] text-chalk-quiet">
                          “{r.message}”
                        </div>
                      )}
                    </div>
                    <div className="flex flex-none gap-2">
                      <button
                        className="btn-primary btn-sm"
                        disabled={approve.isPending}
                        onClick={() => approve.mutate(r.id)}
                      >
                        Let in
                      </button>
                      <button
                        className="btn-ghost btn-sm"
                        disabled={reject.isPending}
                        onClick={() => reject.mutate(r.id)}
                      >
                        Not now
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid items-start gap-4 lg:grid-cols-3">
            {/* ---------- notices ---------- */}
            <div className="flex flex-col gap-3">
              <div className="eyebrow-amber pl-1">
                Notices{unreadNotices > 0 && ` · ${unreadNotices} unread`}
              </div>
              {notices.map((p) => (
                <NoticeCard
                  key={p.id}
                  post={p}
                  showBoard={false}
                  onClear={() => clear.mutate(p.id)}
                />
              ))}
              {notices.length === 0 && (
                <div className="hint-box px-4 py-5 text-center text-[12.5px]">
                  Nothing pinned up here.
                </div>
              )}
              {noticeForum && allNotices.length > NOTICE_PREVIEW && (
                <Link
                  to={`/forums/${noticeForum.id}`}
                  className="pl-1 text-[13px] text-amber transition-colors hover:text-amber-light"
                >
                  all {allNotices.length} notices →
                </Link>
              )}
            </div>

            {/* ---------- slips ---------- */}
            <div className="flex flex-col gap-3">
              <div className="eyebrow-quiet pl-1">Discussions</div>
              {discussions.map((p) => (
                <PostCard key={p.id} post={p} showBoard={false} answer={answerFor(p)} />
              ))}
              {canRead && (
                <button
                  onClick={() => setCompose('discussion')}
                  className="hint-box px-[18px] py-4 text-left text-[13.5px]"
                >
                  Write a post…
                </button>
              )}
            </div>

            {/* ---------- everything else that wants you ---------- */}
            <div className="flex flex-col gap-3">
              {polls.length > 0 && (
                <>
                  <div className="eyebrow-quiet pl-1">Asking you</div>
                  {polls.map((p) => (
                    <PollCard
                      key={p.id}
                      post={p}
                      onVote={(o) => pollVote.mutate({ post: p.id, option: o })}
                    />
                  ))}
                </>
              )}

              {children?.results.length ? (
                <>
                  <div className="eyebrow pl-1 pt-2">
                    {childLabel[bubble.bubble_type]} in this bubble
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {children.results.map((c) => (
                      <Link key={c.id} to={`/bubbles/${c.id}`} className="pill">
                        {c.name}
                        {(owedPerChild.get(c.id) ?? 0) > 0 && (
                          <span className="text-amber">{owedPerChild.get(c.id)}</span>
                        )}
                      </Link>
                    ))}
                  </div>
                </>
              ) : null}

              {roomList?.results.length ? (
                <>
                  <div className="eyebrow pl-1 pt-2">Talk</div>
                  {roomList.results.slice(0, 2).map((r) => (
                    <Link key={r.id} to={`/rooms/${r.id}`} className="card card-hover block px-[18px] py-4">
                      <div className="text-[12.5px] text-chalk-faint">
                        {r.name}
                        {r.is_private && ' · private room'}
                      </div>
                      {r.last_message ? (
                        <div className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-chalk-muted">
                          <b className="text-chalk">{r.last_message.sender_name}</b>{' '}
                          {r.last_message.body}
                        </div>
                      ) : (
                        <div className="mt-2.5 text-[13px] text-chalk-faint">
                          {r.members_count} member{r.members_count === 1 ? '' : 's'} · say
                          something…
                        </div>
                      )}
                    </Link>
                  ))}
                </>
              ) : null}

              {isMember && (
                <>
                  <div className="eyebrow pl-1 pt-2">Who sits here · {members?.length ?? 0}</div>
                  <div className="flex flex-col gap-[11px]">
                    {shownMembers?.map((m) => (
                      <Link
                        key={m.id}
                        to={`/users/${m.user_detail.id}`}
                        className="flex items-center gap-2.5"
                      >
                        <Avatar
                          name={displayName(m.user_detail)}
                          src={m.user_detail.avatar}
                          size="xs"
                          self={m.user_detail.id === user?.id}
                          quiet={m.level === 'member'}
                        />
                        <span className="truncate text-[13.5px] text-chalk">
                          {displayName(m.user_detail)}
                        </span>
                        {m.user_detail.id === user?.id ? (
                          <span className="ml-auto flex-none text-xs text-chalk-quiet">you</span>
                        ) : m.user_detail.role !== 'student' ? (
                          <span className="ml-auto flex-none text-xs text-amber">
                            {roleLabel(m.user_detail.role)}
                          </span>
                        ) : (
                          m.level !== 'member' && (
                            <span className="ml-auto flex-none text-xs text-chalk-quiet">
                              {m.level}
                            </span>
                          )
                        )}
                      </Link>
                    ))}
                    {!members?.length && (
                      <div className="text-xs text-chalk-faint">Nobody here yet.</div>
                    )}
                    {members && members.length > MEMBER_PREVIEW && (
                      <Link
                        to={`/bubbles/${bubbleId}/members`}
                        className="text-[13px] text-amber transition-colors hover:text-amber-light"
                      >
                        everyone →
                      </Link>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Forums, under their own name. The columns above preview each one;
              this is how you open one and see all of it. A forum comes into
              existence when a moderator posts the first thing of that kind. */}
          {forumList?.results.length ? (
            <div className="mt-9">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="eyebrow">Forums in this bubble</span>
                <span className="text-[11.5px] text-chalk-faint">
                  a forum holds one kind of post: notices, discussions or polls
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {(forumList?.results ?? []).map((f) => (
                  <Link key={f.id} to={`/forums/${f.id}`} className="pill">
                    <span
                      className={
                        f.forum_type === 'notice'
                          ? 'text-amber'
                          : f.forum_type === 'poll'
                            ? 'text-amber-soft'
                            : 'text-chalk-faint'
                      }
                    >
                      {f.forum_type}
                    </span>
                    {f.title}
                    <span className="text-chalk-faint">{f.posts_count}</span>
                  </Link>
                ))}
                {!forumList?.results.length && (
                  <span className="text-[13px] text-chalk-faint">
                    No forums yet. One opens the first time somebody posts.
                  </span>
                )}
              </div>
            </div>
          ) : null}
        </>
      )}

      <NewForum
        open={newForumOpen}
        onClose={() => setNewForumOpen(false)}
        bubbleId={bubbleId}
        bubbleName={bubble.name}
      />

      {compose && (
        <Compose
          bubbleId={bubbleId}
          bubbleName={bubble.name}
          reach={bubble.members_count}
          forums={forumList?.results ?? []}
          initial={compose}
          canOpenForum={isMod}
          onClose={() => setCompose(null)}
        />
      )}

      <Modal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        title={`Ask to join ${bubble.name}`}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setJoinOpen(false)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={requestJoin.isPending}
              onClick={() => requestJoin.mutate()}
            >
              {requestJoin.isPending ? <Spinner className="h-4 w-4" /> : 'Ask to join'}
            </button>
          </>
        }
      >
        <label className="label">Message to the moderators</label>
        <textarea
          className="textarea"
          rows={3}
          autoFocus
          placeholder="e.g. Transferred from Section B this week."
          value={joinMessage}
          onChange={(e) => setJoinMessage(e.target.value)}
        />
      </Modal>

      <CreateSubBubble
        open={createBubbleOpen}
        onClose={() => setCreateBubbleOpen(false)}
        parentId={bubbleId}
        defaultType={childTypeOf[bubble.bubble_type]}
      />
    </div>
  );
}
function CreateSubBubble({
  open,
  onClose,
  parentId,
  defaultType,
}: {
  open: boolean;
  onClose: () => void;
  parentId: number;
  defaultType: BubbleType;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    name: '',
    slug: '',
    bubble_type: defaultType,
    description: '',
  });
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => bubbles.create({ ...form, parent: parentId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bubbles'] });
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
      title="Create a sub-bubble"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={create.isPending} onClick={() => create.mutate()}>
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
          <input
            className="input"
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
          />
        </div>
        <div>
          <label className="label">Type</label>
          <select
            className="input"
            value={form.bubble_type}
            onChange={(e) => setForm({ ...form, bubble_type: e.target.value as BubbleType })}
          >
            {(['campus', 'program', 'semester', 'section', 'subject', 'other'] as BubbleType[]).map(
              (t) => (
                <option key={t} value={t} className="bg-board-800">
                  {t}
                </option>
              ),
            )}
          </select>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Opening a forum.
 *
 * Which forums a bubble has is what keeps it legible, so it is a moderator's
 * decision and gets a real dialog: you pick what goes in it and what it is
 * called. Posting into a kind that has none will still open a default one, but
 * that is the fallback, not the way you set a bubble up.
 */
function NewForum({
  open,
  onClose,
  bubbleId,
  bubbleName,
}: {
  open: boolean;
  onClose: () => void;
  bubbleId: number;
  bubbleName: string;
}) {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [forumType, setForumType] = useState<ForumType>('discussion');
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setTitle('');
    setError(null);
    onClose();
  };

  const create = useMutation({
    mutationFn: () =>
      forums.create({
        bubble: bubbleId,
        title: title.trim(),
        forum_type: forumType,
        allow_comments: forumType !== 'notice',
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['forums'] });
      close();
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  return (
    <Modal
      open={open}
      onClose={close}
      title={`New forum in ${bubbleName}`}
      footer={
        <>
          <button className="btn-ghost" onClick={close}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={!title.trim() || create.isPending}
            onClick={() => create.mutate()}
          >
            {create.isPending ? <Spinner className="h-4 w-4" /> : 'Open it'}
          </button>
        </>
      }
    >
      {error && (
        <div className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-300">
          {error}
        </div>
      )}
      <label className="label">What goes in it</label>
      <select
        className="input"
        value={forumType}
        onChange={(e) => setForumType(e.target.value as ForumType)}
      >
        <option value="discussion" className="bg-board-800">
          Discussions: anyone here can post, anyone can reply
        </option>
        <option value="notice" className="bg-board-800">
          Notices: moderators post, everyone reads
        </option>
        <option value="poll" className="bg-board-800">
          Polls: moderators ask, everyone votes
        </option>
      </select>
      <label className="label mt-3">Name</label>
      <input
        className="input"
        autoFocus
        placeholder={
          forumType === 'notice' ? 'Exam notices' : forumType === 'poll' ? 'Class polls' : 'Study group'
        }
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <p className="mt-3 text-[12.5px] leading-relaxed text-chalk-faint">
        Everyone in {bubbleName} and every bubble beneath it will see this forum.
      </p>
    </Modal>
  );
}
