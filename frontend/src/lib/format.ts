import { formatDistanceToNow } from 'date-fns';

export const timeAgo = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true });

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
