import clsx from 'clsx';
import type { Role, PermissionLevel } from '@/api/types';

const roleClass: Record<Role, string> = {
  staff: 'bg-purple-100 text-purple-800',
  teacher: 'bg-emerald-100 text-emerald-800',
  cr: 'bg-amber-100 text-amber-800',
  student: 'bg-slate-100 text-slate-700',
};

const levelClass: Record<PermissionLevel, string> = {
  root: 'bg-purple-100 text-purple-800',
  owner: 'bg-emerald-100 text-emerald-800',
  mod: 'bg-amber-100 text-amber-800',
  member: 'bg-slate-100 text-slate-700',
};

export function RoleBadge({ role }: { role: Role }) {
  return <span className={clsx('badge', roleClass[role])}>{role.toUpperCase()}</span>;
}

export function LevelBadge({ level }: { level: PermissionLevel }) {
  return <span className={clsx('badge', levelClass[level])}>{level.toUpperCase()}</span>;
}
