import clsx from 'clsx';
import { initials } from '@/lib/format';

interface Props {
  name?: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** Amber fill: reserved for the signed-in user, so "you" is scannable in a thread. */
  self?: boolean;
  /** Dimmer fill for people who aren't the subject of the surrounding block. */
  quiet?: boolean;
  className?: string;
}

const sizes = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-[30px] w-[30px] text-[10px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-[68px] w-[68px] font-serif text-[25px] font-normal',
};

export function Avatar({ name = '?', src, size = 'md', self, quiet, className }: Props) {
  return (
    <div
      className={clsx(
        'inline-flex flex-none items-center justify-center overflow-hidden rounded-full font-bold',
        self
          ? 'bg-amber text-board-850'
          : quiet
            ? 'bg-board-700 text-chalk-muted'
            : 'bg-board-600 text-chalk-muted',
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

/** Stands in for a deleted comment or message: dashed and empty, clearly a gap. */
export function TombstoneAvatar({ size = 'xs' }: { size?: 'xs' | 'sm' }) {
  return (
    <div
      className={clsx(
        'flex-none rounded-full border border-dashed border-board-500 bg-board-800',
        size === 'xs' ? 'h-7 w-7' : 'h-[30px] w-[30px]',
      )}
    />
  );
}
