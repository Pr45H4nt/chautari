import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bubbles } from '@/api';
import { useAuth } from '@/stores/auth';
import { Avatar } from '@/components/Avatar';
import { Spinner } from '@/components/Spinner';
import { displayName, roleLabel } from '@/lib/format';

/**
 * Who's in this bubble.
 *
 * Split by what someone can actually do here rather than alphabetically:
 * moderators first, then everyone else, then anyone waiting at the edge for a
 * moderator to let them in.
 */
export default function BubbleMembers() {
  const { id } = useParams();
  const bubbleId = Number(id);
  const { user } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');

  const { data: bubble } = useQuery({
    queryKey: ['bubble', bubbleId],
    queryFn: () => bubbles.get(bubbleId),
  });
  const { data: members, isLoading } = useQuery({
    queryKey: ['bubble-memberships', bubbleId],
    queryFn: () => bubbles.memberships(bubbleId),
  });
  const { data: myLevel } = useQuery({
    queryKey: ['bubble-my-level', bubbleId],
    queryFn: () => bubbles.myLevel(bubbleId),
  });
  const level = myLevel?.level ?? null;
  const isMod = level === 'mod' || level === 'owner' || level === 'root' || user?.role === 'staff';

  const { data: joinReqs } = useQuery({
    queryKey: ['join-requests', bubbleId],
    queryFn: () => bubbles.joinRequests.list({ bubble: bubbleId, status: 'pending' }),
    enabled: isMod,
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

  const q = search.trim().toLowerCase();
  const rows = (members ?? []).filter(
    (m) => !q || displayName(m.user_detail).toLowerCase().includes(q),
  );
  const keepers = rows.filter((m) => m.level !== 'member' || m.user_detail.role !== 'student');
  const classmates = rows.filter((m) => !keepers.includes(m));
  const pending = joinReqs?.results ?? [];

  return (
    <div className="page pb-16 pt-[26px]">
      <Link
        to={`/bubbles/${bubbleId}`}
        className="block pb-3.5 text-[13px] text-chalk-faint transition-colors hover:text-chalk-dim"
      >
        ← {bubble?.name ?? 'bubble'}
      </Link>

      <div className="flex flex-wrap items-baseline gap-3.5">
        <h1 className="display text-[30px]">Who's in this bubble</h1>
        <div className="text-[13px] text-chalk-faint">
          {members?.length ?? 0} people · {bubble?.name}
        </div>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Find someone…"
        className="well mt-5 w-full max-w-[380px] py-2.5 text-chalk outline-none focus:border-amber"
      />

      {isLoading && <Spinner className="mx-auto my-14 h-6 w-6" />}

      {keepers.length > 0 && (
        <>
          <div className="eyebrow-amber mt-7">Moderates this bubble</div>
          <div className="mt-3 flex flex-col gap-0.5">
            {keepers.map((m) => (
              <Link
                key={m.id}
                to={`/users/${m.user_detail.id}`}
                className="flex items-center gap-3.5 rounded-lg px-3.5 py-3 transition-colors hover:bg-board-800"
              >
                <Avatar
                  name={displayName(m.user_detail)}
                  src={m.user_detail.avatar}
                  size="md"
                  self={m.user_detail.id === user?.id}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] text-chalk">{displayName(m.user_detail)}</div>
                  <div className="mt-0.5 text-[12.5px] text-chalk-faint">
                    {describe(m.level, m.user_detail.role)}
                  </div>
                </div>
                <div className="flex-none text-[12.5px] text-amber">
                  {m.user_detail.id === user?.id
                    ? 'you'
                    : m.user_detail.role !== 'student'
                      ? roleLabel(m.user_detail.role)
                      : m.level}
                </div>
              </Link>
            ))}
          </div>
        </>
      )}

      {classmates.length > 0 && (
        <>
          <div className="eyebrow mt-7">Classmates · {classmates.length}</div>
          <div className="mt-3 grid gap-0.5 sm:grid-cols-2">
            {classmates.map((m) => (
              <Link
                key={m.id}
                to={`/users/${m.user_detail.id}`}
                className="flex items-center gap-3 rounded-lg px-3.5 py-[11px] transition-colors hover:bg-board-800"
              >
                <Avatar
                  name={displayName(m.user_detail)}
                  src={m.user_detail.avatar}
                  size="sm"
                  self={m.user_detail.id === user?.id}
                  quiet={m.user_detail.id !== user?.id}
                />
                <span className="truncate text-[14.5px] text-chalk-muted">
                  {displayName(m.user_detail)}
                </span>
                {m.user_detail.id === user?.id && (
                  <span className="ml-auto flex-none text-xs text-chalk-faint">you</span>
                )}
              </Link>
            ))}
          </div>
        </>
      )}

      {!isLoading && rows.length === 0 && (
        <div className="mt-10 text-[13px] text-chalk-faint">
          {q ? `Nobody here matches “${search.trim()}”.` : "Nobody's in this bubble yet."}
        </div>
      )}

      {isMod && pending.length > 0 && (
        <>
          <div className="mt-9 text-[11px] font-bold uppercase tracking-eyebrow text-moss">
            Waiting at the edge · {pending.length}
          </div>
          <div className="mt-3 flex max-w-[560px] flex-col gap-0.5">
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
                  <div className="text-[15px] text-chalk">{displayName(r.user_detail)}</div>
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
        </>
      )}
    </div>
  );
}

/** What this person can actually do here, in words rather than a rank. */
function describe(level: string, role: string): string {
  if (role === 'teacher') return 'teaches here · can post notices';
  if (role === 'staff') return 'campus staff · can post anywhere';
  if (level === 'owner' || level === 'root') return 'owns this bubble · can let people in';
  if (level === 'mod') return 'class rep · can post notices and let people in';
  return 'reads and takes part';
}
