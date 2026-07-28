import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { bubbles as bubblesApi, posts as postsApi, users } from '@/api';
import { useAuth } from '@/stores/auth';
import { Avatar } from '@/components/Avatar';
import { NoticeCard, PostCard } from '@/components/PostBits';
import { Confirm } from '@/components/Confirm';
import { Spinner } from '@/components/Spinner';
import { displayName, roleLabel } from '@/lib/format';

/** Who someone is, in terms of the bubbles they're in and what they've put up. */
export default function UserProfile() {
  const { id } = useParams();
  const me = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const [signOutOpen, setSignOutOpen] = useState(false);
  const userId = id ? Number(id) : me?.id;
  const isMe = userId === me?.id;

  const { data: user, isLoading } = useQuery({
    queryKey: ['user', userId],
    queryFn: () => users.get(userId!),
    enabled: !!userId,
  });
  const { data: authored } = useQuery({
    queryKey: ['posts', { author: userId }],
    queryFn: () => postsApi.list({ author: userId }),
    enabled: !!userId,
  });
  // Only your own bubbles are knowable - the roster of someone else's section
  // is not yours to read, so this block is for you alone.
  const { data: myBubbles } = useQuery({
    queryKey: ['bubbles', 'mine'],
    queryFn: bubblesApi.mine,
    enabled: isMe,
  });

  if (isLoading || !user) {
    return (
      <div className="flex justify-center p-12">
        <Spinner />
      </div>
    );
  }

  const written = authored?.results.slice(0, 6) ?? [];
  const first = user.first_name || user.username;

  return (
    <div className="page pb-16 pt-9">
      <div className="flex flex-wrap items-center gap-5">
        <Avatar name={displayName(user)} src={user.avatar} size="lg" self={isMe} />
        <div className="min-w-0">
          <h1 className="display text-[36px]">{displayName(user)}</h1>
          <div className="mt-2 text-sm text-chalk-quiet">
            {user.role !== 'student' && `${roleLabel(user.role)} · `}
            {user.institution || 'Patan Multiple Campus'}
          </div>
        </div>
        {isMe && (
          <Link to="/me/settings" className="btn-ghost btn-sm ml-auto">
            Edit
          </Link>
        )}
      </div>

      {user.bio && <p className="mt-6 text-base leading-[1.7] text-chalk-muted">{user.bio}</p>}

      {isMe && !!myBubbles?.length && (
        <>
          <div className="eyebrow mt-8">Your bubbles</div>
          <div className="mt-3.5 flex flex-wrap gap-2">
            {myBubbles.map((b) => (
              <Link key={b.id} to={`/bubbles/${b.id}`} className="pill-mine">
                {b.name}
                {b.level && b.level !== 'member' && (
                  <span className="text-amber">moderator</span>
                )}
              </Link>
            ))}
          </div>
        </>
      )}

      {written.length > 0 && (
        <>
          <div className="eyebrow mt-8">
            {isMe ? 'What you have put up' : `Slips ${first} has written`}
          </div>
          <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
            {written.map((p) =>
              p.forum_detail?.forum_type === 'notice' ? (
                <NoticeCard key={p.id} post={p} />
              ) : (
                <PostCard key={p.id} post={p} />
              ),
            )}
          </div>
        </>
      )}

      {written.length === 0 && (
        <div className="mt-8 text-[13px] text-chalk-faint">
          {isMe ? "You haven't put anything up yet." : `${first} hasn't put anything up yet.`}
        </div>
      )}

      {isMe && (
        <div className="mt-10 flex gap-5 text-[13.5px] text-chalk-faint">
          <Link to="/me/settings" className="transition-colors hover:text-amber">
            Settings
          </Link>
          <button
            onClick={() => setSignOutOpen(true)}
            className="transition-colors hover:text-amber"
          >
            Sign out
          </button>
        </div>
      )}

      <Confirm
        open={signOutOpen}
        title="Sign out?"
        body="You'll need your username and password to get back in."
        confirmLabel="Sign out"
        onConfirm={() => {
          logout();
          navigate('/login', { replace: true });
        }}
        onCancel={() => setSignOutOpen(false)}
      />
    </div>
  );
}
