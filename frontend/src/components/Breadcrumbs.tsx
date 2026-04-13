import { Link } from 'react-router-dom';

interface Crumb {
  to?: string;
  label: string;
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav className="mb-4 flex flex-wrap items-center gap-1 text-sm text-slate-500">
      {items.map((c, i) => (
        <span key={i} className="flex items-center gap-1">
          {c.to ? (
            <Link to={c.to} className="hover:text-brand-700 hover:underline">
              {c.label}
            </Link>
          ) : (
            <span className="font-medium text-slate-700">{c.label}</span>
          )}
          {i < items.length - 1 && <span className="text-slate-300">/</span>}
        </span>
      ))}
    </nav>
  );
}
