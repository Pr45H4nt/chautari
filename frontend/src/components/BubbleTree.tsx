import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import type { BubbleTree as TreeNode, BubbleType } from '@/api/types';

/* Only the structural levels get a type tag. Subjects are the leaves and there
   are six of them per section: tagging every one turns the tree into noise. */
const taggedTypes: BubbleType[] = ['campus', 'program', 'semester', 'section'];

const tagClass: Record<string, string> = {
  campus: 'badge-amber',
  program: 'badge-outline',
  semester: 'badge-outline',
  section: 'badge-amber',
};

const INDENT = 24;
const BASE_INDENT = 20;

function childSummary(node: TreeNode): string | null {
  if (!node.children.length) return null;
  const kinds = new Set(node.children.map((c) => c.bubble_type));
  const n = node.children.length;
  if (kinds.size === 1) {
    const kind = [...kinds][0];
    const word = kind === 'other' ? 'bubble' : kind;
    return `${n} ${word}${n === 1 ? '' : 's'}`;
  }
  return `${n} bubbles`;
}

/**
 * Ids on a path down to a bubble the viewer belongs to. The tree is five
 * levels deep, so opening it to the default depth would leave a student's own
 * section buried behind two collapsed rows.
 */
function pathsToMembers(node: TreeNode, memberIds: Set<number>, acc: Set<number>): boolean {
  const hit = node.children.reduce(
    (found, c) => (pathsToMembers(c, memberIds, acc) ? true : found),
    false,
  );
  if (hit) acc.add(node.id);
  return hit || memberIds.has(node.id);
}

function Node({
  node,
  depth,
  memberIds,
  openPath,
  defaultOpenDepth,
}: {
  node: TreeNode;
  depth: number;
  memberIds: Set<number>;
  openPath: Set<number>;
  defaultOpenDepth: number;
}) {
  const [open, setOpen] = useState(
    () => depth < defaultOpenDepth || memberIds.has(node.id) || openPath.has(node.id),
  );
  const navigate = useNavigate();
  const hasChildren = node.children.length > 0;
  const isMine = memberIds.has(node.id);
  const isLeaf = node.bubble_type === 'subject' || !hasChildren;
  const summary = childSummary(node);

  return (
    <div>
      <div
        className={clsx(
          'flex cursor-pointer items-center gap-3 border-t transition-colors first:border-t-0',
          depth === 0 ? 'border-board-600 bg-board-750' : 'border-board-hairline',
          isMine && 'bg-gradient-to-r from-amber/[.06] to-transparent',
          isLeaf ? 'py-2.5' : 'py-3',
          'pr-5 hover:bg-board-750',
        )}
        style={{ paddingLeft: BASE_INDENT + depth * INDENT }}
        onClick={() => navigate(`/bubbles/${node.id}`)}
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            setOpen((o) => !o);
          }}
          className={clsx(
            'w-3 flex-none text-xs text-chalk-faint transition-colors hover:text-chalk',
            !hasChildren && 'invisible',
          )}
          aria-label={open ? 'Collapse' : 'Expand'}
          aria-expanded={open}
        >
          {open ? '▾' : '▸'}
        </button>

        <span
          className={clsx(
            'truncate',
            depth === 0 && 'font-serif text-lg text-chalk-bright',
            depth === 1 && 'text-sm font-semibold',
            depth > 1 && !isLeaf && 'text-[13.5px] font-semibold',
            isLeaf && depth > 1 && 'text-[13.5px] text-chalk-quiet',
            isMine && 'text-amber',
          )}
        >
          {node.name}
        </span>

        {taggedTypes.includes(node.bubble_type) && (
          <span className={clsx(tagClass[node.bubble_type], 'flex-none')}>{node.bubble_type}</span>
        )}
        {isMine && <span className="badge-solid flex-none">Yours</span>}

        {summary && (
          <span className="ml-auto flex-none text-[11.5px] text-chalk-faint">{summary}</span>
        )}
      </div>

      {open &&
        node.children.map((c) => (
          <Node
            key={c.id}
            node={c}
            depth={depth + 1}
            memberIds={memberIds}
            openPath={openPath}
            defaultOpenDepth={defaultOpenDepth}
          />
        ))}
    </div>
  );
}

export default function BubbleTree({
  tree,
  memberIds,
  defaultOpenDepth = 2,
}: {
  tree: TreeNode;
  /** Bubbles the viewer belongs to: highlighted and auto-expanded. */
  memberIds?: Set<number>;
  defaultOpenDepth?: number;
}) {
  const ids = useMemo(() => memberIds ?? new Set<number>(), [memberIds]);
  const openPath = useMemo(() => {
    const acc = new Set<number>();
    pathsToMembers(tree, ids, acc);
    return acc;
  }, [tree, ids]);

  return (
    <div className="card overflow-hidden">
      <Node
        node={tree}
        depth={0}
        memberIds={ids}
        openPath={openPath}
        defaultOpenDepth={defaultOpenDepth}
      />
    </div>
  );
}
