import clsx from 'clsx';
import type { Role, PermissionLevel } from '@/api/types';

const roleLabel: Record<Role, string> = {
  staff: 'Staff',
  teacher: 'Teacher',
  cr: 'Class Rep',
  student: 'Student',
};

/* Only the roles that carry authority get colour. If everyone is badged in
   amber the badge stops meaning anything. */
const roleClass: Record<Role, string> = {
  staff: 'badge-solid',
  teacher: 'badge-amber',
  cr: 'badge-outline',
  student: 'badge-outline',
};

const levelClass: Record<PermissionLevel, string> = {
  root: 'badge-solid',
  owner: 'badge-amber',
  mod: 'badge-outline',
  member: 'badge-outline',
};

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  return <span className={clsx(roleClass[role], className)}>{roleLabel[role]}</span>;
}

export function LevelBadge({ level, className }: { level: PermissionLevel; className?: string }) {
  return <span className={clsx(levelClass[level], className)}>{level}</span>;
}

/** Inline role marker for bylines: no pill, just the word in the role's colour. */
export function RoleMark({ role }: { role: Role }) {
  if (role === 'student') return null;
  return (
    <span className={clsx('font-semibold', role === 'cr' ? 'text-chalk-dim' : 'text-amber')}>
      {roleLabel[role]}
    </span>
  );
}
