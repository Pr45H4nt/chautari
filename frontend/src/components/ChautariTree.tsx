import clsx from 'clsx';

/**
 * The chautari itself: a broad shade tree on the raised stone platform built
 * around its trunk. The platform is the whole point: a tree alone is just a
 * tree; the masonry ring is what makes it the place people stop and talk. It
 * stays in every size, which is why even the small mark keeps two slab lines.
 *
 * Drawn with `currentColor` for the canopy so it inherits the accent, and a
 * muted stroke for the stonework.
 */
export function ChautariTree({
  className,
  variant = 'mark',
}: {
  className?: string;
  /** `mark` is the logo glyph; `full` adds branch detail and hanging leaves. */
  variant?: 'mark' | 'full';
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={clsx('flex-none', className)}
    >
      {/* canopy: three overlapping masses so it reads organic, not a lollipop.
          Sized to dominate: at 24px the crown is what identifies the glyph. */}
      <g fill="currentColor">
        <ellipse cx="32" cy="19" rx="17" ry="14" />
        <ellipse cx="16" cy="26" rx="10.5" ry="9" />
        <ellipse cx="48" cy="26" rx="10.5" ry="9" />
        {variant === 'full' && (
          <>
            <ellipse cx="24" cy="10.5" rx="8" ry="6.5" opacity=".85" />
            <ellipse cx="41" cy="12" rx="7" ry="6" opacity=".85" />
          </>
        )}
      </g>

      {/* trunk + roots flaring into the platform */}
      <path
        d="M29.6 31h4.8v13.5c0 1.4.7 2.2 2.2 2.6H27.4c1.5-.4 2.2-1.2 2.2-2.6V31z"
        fill="currentColor"
        opacity=".55"
      />
      {variant === 'full' && (
        <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".45">
          <path d="M32 36l-5.5-5" />
          <path d="M32 40l6-5.5" />
        </g>
      )}

      {/* the platform: two stone courses, the lower one wider */}
      <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" opacity=".75">
        <path d="M13 47.2h38a1.6 1.6 0 011.6 1.6v3.4a1.6 1.6 0 01-1.6 1.6H13a1.6 1.6 0 01-1.6-1.6v-3.4A1.6 1.6 0 0113 47.2z" />
        <path d="M9.5 53.8h45a1.6 1.6 0 011.6 1.6v3.2a1.6 1.6 0 01-1.6 1.6h-45a1.6 1.6 0 01-1.6-1.6v-3.2a1.6 1.6 0 011.6-1.6z" />
      </g>
      {variant === 'full' && (
        <g stroke="currentColor" strokeWidth="1.2" opacity=".3">
          {/* joints between the stones */}
          <path d="M24 47.2v6.6M40 47.2v6.6M17 53.8v6.4M32 53.8v6.4M47 53.8v6.4" />
        </g>
      )}
    </svg>
  );
}
