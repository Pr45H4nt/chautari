import { useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import type { BubbleTree as TreeNode } from '@/api/types';

const typeIcon: Record<string, string> = {
  campus: '🏛️',
  program: '📚',
  semester: '📅',
  section: '🪧',
  subject: '📖',
  other: '🫧',
};

function Node({ node, depth }: { node: TreeNode; depth: number }) {
  const [open, setOpen] = useState(depth < 1);
  const hasChildren = node.children.length > 0;
  return (
    <div>
      <div
        className={clsx('flex items-center gap-1 rounded px-1 py-0.5 hover:bg-slate-100')}
        style={{ paddingLeft: depth * 12 }}
      >
        <button
          onClick={() => setOpen((o) => !o)}
          className={clsx('w-5 text-center text-xs text-slate-400', !hasChildren && 'invisible')}
          aria-label="toggle"
        >
          {open ? '▾' : '▸'}
        </button>
        <span className="text-sm">{typeIcon[node.bubble_type] ?? '🫧'}</span>
        <Link to={`/bubbles/${node.id}`} className="truncate text-sm font-medium text-slate-700 hover:text-brand-700">
          {node.name}
        </Link>
        <span className="ml-auto text-[10px] uppercase tracking-wide text-slate-400">{node.bubble_type}</span>
      </div>
      {open && hasChildren && (
        <div>
          {node.children.map((c) => (
            <Node key={c.id} node={c} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function BubbleTree({ tree }: { tree: TreeNode }) {
  return (
    <div className="card p-3">
      <Node node={tree} depth={0} />
    </div>
  );
}
