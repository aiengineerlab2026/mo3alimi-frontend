import { cn } from 'cn';

// Growing book: a sprout from an open book, one saffron leaf (brand board "Word + icon · round 4", option 4).
// No inline style attributes: the production CSP uses style nonces, which don't cover attributes.
export function GrowingBook({ size = 24, className, color = 'currentColor' }: { size?: number; className?: string; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={cn('block flex-none', className)}>
      <path d="M3 42C14 35.5 26 36.5 32 43.5V61C26 55.5 14 54.5 3 57.5Z" fill={color} />
      <path d="M61 42C50 35.5 38 36.5 32 43.5V61C38 55.5 50 54.5 61 57.5Z" fill={color} opacity="0.82" />
      <path d="M32 43V22" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
      <path d="M32 31C23 31 16.5 24.5 16.5 15.5C25.5 15.5 32 22 32 31Z" fill={color} />
      <path d="M32 24C32 14.5 38.5 8 48 8C48 17.5 41.5 24 32 24Z" fill="#E9A23B" />
    </svg>
  );
}

const WORD_SIZE = { sm: 'text-lg', md: 'text-[22px]', lg: 'text-[28px]', xl: 'text-[44px]' } as const;
const ICON_PX = { sm: 19, md: 23, lg: 30, xl: 46 } as const;

/** Lockup: icon + Arabic wordmark معلمي (always RTL, Readex Pro bold), or the icon alone. */
export function Logo({ size = 'md', iconOnly = false, inverse = false }: { size?: keyof typeof WORD_SIZE; iconOnly?: boolean; /** White, for dark surfaces such as the menu. */ inverse?: boolean }) {
  return (
    <span role="img" aria-label="معلمي Mo3alimi" dir="rtl" className={cn('inline-flex flex-none items-center gap-1.5', inverse ? 'text-white' : 'text-brand')}>
      <GrowingBook size={ICON_PX[size]} />
      {iconOnly ? null : (
        <span lang="ar" className={cn('font-logo leading-[1.15] font-bold whitespace-nowrap', inverse ? 'text-white' : 'text-brand', WORD_SIZE[size])}>
          معلمي
        </span>
      )}
    </span>
  );
}
