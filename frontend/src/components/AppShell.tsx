import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { useAuth } from '@/stores/auth';
import { Avatar } from './Avatar';
import { RoleBadge } from './RoleBadge';

const navItems = [
  { to: '/', label: 'Home', icon: '🏠' },
  { to: '/bubbles', label: 'Bubbles', icon: '🫧' },
  { to: '/forums', label: 'Forums', icon: '💬' },
  { to: '/rooms', label: 'Rooms', icon: '👥' },
  { to: '/dms', label: 'Direct messages', icon: '✉️' },
];

export default function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-30 w-64 transform border-r border-slate-200 bg-white p-4 transition-transform md:relative md:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        )}
      >
        <Link to="/" className="mb-6 flex items-center gap-2 px-2">
          <span className="text-2xl">🫧</span>
          <span className="text-lg font-bold tracking-tight text-slate-900">CHAUTARI</span>
        </Link>
        <nav className="flex flex-col gap-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition',
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100',
                )
              }
              onClick={() => setSidebarOpen(false)}
            >
              <span>{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Backdrop on mobile */}
      {sidebarOpen && <div className="fixed inset-0 z-20 bg-slate-900/30 md:hidden" onClick={() => setSidebarOpen(false)} />}

      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4">
          <button
            className="rounded p-2 text-slate-500 hover:bg-slate-100 md:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            ☰
          </button>
          <div className="flex-1" />
          <div className="relative">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-slate-100"
            >
              <Avatar name={user?.username} src={user?.avatar} />
              <div className="hidden text-left sm:block">
                <div className="text-sm font-medium text-slate-800">{user?.username}</div>
                <div className="text-xs text-slate-500">
                  {user && <RoleBadge role={user.role} />}
                </div>
              </div>
            </button>
            {menuOpen && (
              <div
                className="absolute right-0 top-12 z-30 w-48 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg"
                onMouseLeave={() => setMenuOpen(false)}
              >
                <Link to="/me" className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50" onClick={() => setMenuOpen(false)}>
                  Your profile
                </Link>
                <Link to="/me/settings" className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50" onClick={() => setMenuOpen(false)}>
                  Account settings
                </Link>
                {user?.role === 'staff' && (
                  <a
                    href="/admin/"
                    target="_blank"
                    rel="noreferrer"
                    className="block border-t border-slate-100 px-4 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50"
                    onClick={() => setMenuOpen(false)}
                  >
                    Open admin panel ↗
                  </a>
                )}
                <button
                  className="block w-full border-t border-slate-100 px-4 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"
                  onClick={handleLogout}
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto bg-slate-50 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
