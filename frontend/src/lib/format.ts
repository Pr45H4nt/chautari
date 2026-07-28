import { format, formatDistanceToNowStrict, isThisYear, isToday, isYesterday } from 'date-fns';
import type { Role, User } from '@/api/types';

export { nepaliDate } from './nepaliDate';

export const timeAgo = (iso: string) => formatDistanceToNowStrict(new Date(iso), { addSuffix: true });

/**
 * Compact recency, the way the design writes it: "40 min", "2 h", "yesterday",
 * "Jul 18". Timestamps sit in dense metadata rows, so "about 2 hours ago"
 * costs more width than it earns.
 */
export const shortTime = (iso: string) => {
  const d = new Date(iso);
  if (isToday(d)) {
    const mins = Math.round((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min`;
    return `${Math.round(mins / 60)} h`;
  }
  if (isYesterday(d)) return 'yesterday';
  return format(d, isThisYear(d) ? 'MMM d' : 'MMM d, yyyy');
};

/** Clock time for chat bubbles, where the day is already a separator. */
export const clockTime = (iso: string) => format(new Date(iso), 'HH:mm');

export const dayLabel = (iso: string) => {
  const d = new Date(iso);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, isThisYear(d) ? 'EEEE, d MMMM' : 'd MMMM yyyy');
};

export const roleLabel = (role: Role) =>
  ({ staff: 'Staff', teacher: 'Teacher', cr: 'Class Rep', student: 'Student' })[role];

/** Real name when we have one, username otherwise: never a blank byline. */
export const displayName = (u?: Pick<User, 'first_name' | 'last_name' | 'username'> | null) => {
  if (!u) return '';
  const full = `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim();
  return full || u.username;
};

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

export const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

export const apiErrorMessage = (e: unknown): string => {
  if (e && typeof e === 'object' && 'response' in e) {
    const data = (e as { response?: { data?: unknown } }).response?.data;
    if (typeof data === 'string') return data;
    if (data && typeof data === 'object') {
      const d = data as Record<string, unknown>;
      if (typeof d.detail === 'string') return d.detail;
      const first = Object.entries(d)[0];
      if (first) {
        const [k, v] = first;
        const val = Array.isArray(v) ? v[0] : v;
        return `${k}: ${String(val)}`;
      }
    }
  }
  if (e instanceof Error) return e.message;
  return 'Something went wrong.';
};
