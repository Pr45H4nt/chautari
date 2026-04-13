import clsx from 'clsx';
import { initials } from '@/lib/format';

interface Props {
  name?: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizes = {
  sm: 'h-7 w-7 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-14 w-14 text-base',
};

export function Avatar({ name = '?', src, size = 'md', className }: Props) {
  return (
    <div
      className={clsx(
        'inline-flex items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-700 ring-1 ring-inset ring-brand-200 overflow-hidden',
        sizes[size],
        className,
      )}
    >
      {src ? (
        <img src={src} alt={name} className="h-full w-full object-cover" />
      ) : (
        <span>{initials(name) || '?'}</span>
      )}
    </div>
  );
}
