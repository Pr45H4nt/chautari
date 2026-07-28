import { Link } from 'react-router-dom';
import clsx from 'clsx';

interface Crumb {
  to?: string;
  label: string;
}

/**
 * The trail back up the bubble tree. Five levels deep is normal, so the middle
 * is collapsed to an ellipsis when the trail runs long: the campus and the
 * last two steps are the ones people actually navigate by.
 */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const shown: (Crumb | 'gap')[] =
    items.length > 4 ? [items[0], 'gap', ...items.slice(-2)] : items;

  return (
    <nav className={clsx('flex flex-wrap items-center gap-2 text-xs text-chalk-quiet', className)}>
      {shown.map((c, i) => (
        <span key={i} className="flex items-center gap-2">
          {c === 'gap' ? (
            <span className="text-chalk-faint">…</span>
          ) : c.to ? (
            <Link to={c.to} className="text-chalk-quiet transition-colors hover:text-amber">
              {c.label}
            </Link>
          ) : (
            <span className="text-amber">{c.label}</span>
          )}
          {i < shown.length - 1 && <span className="opacity-40">·</span>}
        </span>
      ))}
    </nav>
  );
}
