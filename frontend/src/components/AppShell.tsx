import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { bubbles as bubblesApi, chat, postShares, posts as postsApi, reports } from '@/api';
import { useAuth } from '@/stores/auth';
import { Avatar } from './Avatar';
import { ChatDrawer } from './ChatDrawer';
import { Confirm } from './Confirm';
import { displayName } from '@/lib/format';
import type { PermissionLevel } from '@/api/types';

const levelRank: Record<PermissionLevel, number> = { member: 0, mod: 1, owner: 2, root: 3 };

/**
 * One header across the top, then a strip of boards - a board being the feed
 * of a bubble, plus "Everything", the feed across all of them. Switching
 * board is the app's main move, so it costs one click.
 *
 * Chat is deliberately not one of these tabs. It slides in from the side and
 * closes again: talk is not paper, and it doesn't belong on the board.
 */
export default function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [chatOpen, setChatOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);

  const { data: myBubbles } = useQuery({
    queryKey: ['bubbles', 'mine'],
    queryFn: bubblesApi.mine,
  });
  // Shares a cache key with the home board, so the strip's unread counts and
  // the board itself are one request between them.
  const { data: recent } = useQuery({
    queryKey: ['posts', 'board'],
    queryFn: () => postsApi.list(),
  });
  const { data: threads } = useQuery({
    queryKey: ['dms', 'list'],
    queryFn: chat.dms.list,
    refetchInterval: 20_000,
  });

  const unreadDMs =
    threads?.results.filter(
      (t) => t.last_message && !t.last_message.is_read && t.last_message.sender !== user?.id,
    ).length ?? 0;

  const topLevel = myBubbles?.length
    ? myBubbles.reduce<PermissionLevel | null>((best, b) => {
        if (!b.level) return best;
        if (!best || levelRank[b.level] > levelRank[best]) return b.level;
        return best;
      }, null)
    : null;
  const moderates = !!topLevel && topLevel !== 'member';

  const { data: openReports } = useQuery({
    queryKey: ['reports', 'open'],
    queryFn: () => reports.list({ status: 'open' }),
    enabled: moderates,
  });
  const { data: pendingShares } = useQuery({
    queryKey: ['post-shares', 'pending'],
    queryFn: () => postShares.list({ status: 'pending' }),
    enabled: moderates,
  });
  const queueCount = (openReports?.count ?? 0) + (pendingShares?.count ?? 0);

  // Unacknowledged notices per bubble: the number beside a tab is what that
  // board is still asking of you, not how busy it has been.
  const owed = new Map<number, number>();
  for (const p of recent?.results ?? []) {
    const bubble = p.forum_detail?.bubble;
    if (!bubble) continue;
    const type = p.forum_detail?.forum_type;
    const isOwed =
      (type === 'notice' && !p.is_read) || (type === 'poll' && p.my_poll_option === null);
    if (isOwed) owed.set(bubble, (owed.get(bubble) ?? 0) + 1);
  }

  // Bubbles you were actually added to. Ancestors are reachable from Campus and
  // from a breadcrumb; putting them in the strip would bury your own class.
  const tabs = [...(myBubbles ?? [])].sort(
    (a, b) => (owed.get(b.id) ?? 0) - (owed.get(a.id) ?? 0) || a.name.localeCompare(b.name),
  );

  const handleLogout = () => {
    setSignOutOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  const isCampus = location.pathname.startsWith('/bubbles');
  const isDrawer = location.pathname.startsWith('/drawer');

  return (
    <div className="flex min-h-screen flex-col bg-board-900">
      <div className="sticky top-0 z-20 border-b border-board-hairline bg-board-900">
        <div className="page flex items-center gap-4 pb-3 pt-4">
          <Link
            to="/"
            className="flex-none font-serif text-[23px] leading-none text-amber transition-colors hover:text-amber-light"
          >
            Chautari
          </Link>

          <Link
            to="/drawer"
            className="hidden min-w-0 flex-1 md:block md:max-w-[340px]"
            aria-label="Search the board"
          >
            <div className="well cursor-text truncate py-2">Search the board…</div>
          </Link>

          <div className="ml-auto flex items-center gap-2">
            <Link to="/bubbles" className={clsx('header-btn', isCampus && 'header-btn-on')}>
              Campus
            </Link>
            <Link
              to="/drawer"
              className={clsx('header-btn hidden sm:block', isDrawer && 'header-btn-on')}
            >
              Drawer
            </Link>
            {moderates && queueCount > 0 && (
              <NavLink
                to="/moderation"
                className={({ isActive }) => clsx('header-btn', isActive && 'header-btn-on')}
              >
                Queue
                <span className="ml-2 rounded-full bg-amber px-[6px] text-[11px] font-bold leading-[17px] text-board-850">
                  {queueCount}
                </span>
              </NavLink>
            )}
            <button
              onClick={() => setChatOpen((v) => !v)}
              className={clsx('header-btn', chatOpen && 'header-btn-on')}
            >
              Chat
              {unreadDMs > 0 && (
                <span className="ml-2 inline-block h-[7px] w-[7px] translate-y-[-1px] rounded-full bg-amber align-middle" />
              )}
            </button>
            <Link to="/me" className="flex-none" title={displayName(user)}>
              <Avatar name={displayName(user)} src={user?.avatar} size="sm" self />
            </Link>
            <button
              onClick={() => setSignOutOpen(true)}
              title="Sign out"
              aria-label="Sign out"
              className="flex-none px-1 text-[13px] text-chalk-faint transition-colors hover:text-amber"
            >
              ↩
            </button>
          </div>
        </div>

        <div className="no-bar page flex items-center gap-[7px] overflow-x-auto whitespace-nowrap pb-3">
          <span className="mr-1.5 flex-none text-[11px] font-bold uppercase tracking-tag text-chalk-faint">
            Boards
          </span>
          <NavLink
            to="/"
            end
            className={({ isActive }) => clsx('board-tab', isActive && 'board-tab-on')}
          >
            Everything
          </NavLink>
          {tabs.map((b) => (
            <NavLink
              key={b.id}
              to={`/bubbles/${b.id}`}
              className={({ isActive }) => clsx('board-tab', isActive && 'board-tab-on')}
            >
              {b.name}
              {(owed.get(b.id) ?? 0) > 0 && (
                <span className="ml-[7px] text-amber">{owed.get(b.id)}</span>
              )}
            </NavLink>
          ))}
          <Link
            to="/bubbles"
            className="flex-none whitespace-nowrap px-3 py-[7px] text-[12.5px] text-chalk-faint transition-colors hover:text-chalk-dim"
          >
            + find a bubble
          </Link>
        </div>
      </div>

      <main className="min-w-0 flex-1">
        <Outlet />
      </main>

      <ChatDrawer open={chatOpen} onClose={() => setChatOpen(false)} />

      <Confirm
        open={signOutOpen}
        title="Sign out?"
        body="You'll need your username and password to get back in."
        confirmLabel="Sign out"
        onConfirm={handleLogout}
        onCancel={() => setSignOutOpen(false)}
      />
    </div>
  );
}
