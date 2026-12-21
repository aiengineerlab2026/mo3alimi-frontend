import { Check, ChevronDown, Globe } from 'lucide-react';
import Link from 'next/link';
import { cn } from 'cn';
import { isLocale, localeLabels, locales, withLocale, type Locale } from '@/i18n/config';

const trigger = {
  chip: 'h-10 gap-2 rounded-xl border-[1.5px] border-input bg-white px-3 text-[15px] font-medium shadow-card hover:bg-surface',
  icon: 'size-10 justify-center rounded-xl hover:bg-surface',
} as const;

/** Language menu (not a nav widget). Native names; links keep the current path. */
export function LanguageSwitcher({
  lang,
  pathname,
  label,
  variant = 'chip',
  className,
}: {
  lang: string;
  pathname: string;
  label: string;
  variant?: keyof typeof trigger;
  className?: string;
}) {
  const current: Locale = isLocale(lang) ? lang : 'ar';

  return (
    <nav aria-label={label} className={cn('relative', className)}>
      <details className="group">
        <summary
          aria-label={variant === 'icon' ? label : undefined}
          className={cn(
            'flex cursor-pointer list-none touch-manipulation items-center text-ink marker:hidden',
            'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
            '[&::-webkit-details-marker]:hidden',
            trigger[variant],
          )}
        >
          <Globe className="size-4 text-brand" aria-hidden="true" />
          {variant === 'chip' ? (
            <>
              <span lang={current} translate="no">
                {localeLabels[current]}
              </span>
              <ChevronDown className="size-4 text-subtle transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
            </>
          ) : null}
        </summary>
        <ul className="absolute end-0 z-50 mt-2 min-w-[13.5rem] rounded-2xl border border-line bg-white p-1.5 shadow-lift overscroll-contain">
          {locales.map((locale) => {
            const active = locale === current;
            return (
              <li key={locale}>
                {active ? (
                  <span
                    aria-current="true"
                    lang={locale}
                    translate="no"
                    className="flex items-center gap-3 rounded-xl bg-brand-soft px-3 py-2.5 text-sm font-medium text-brand-strong"
                  >
                    <Check className="size-4" aria-hidden="true" />
                    {localeLabels[locale]}
                  </span>
                ) : (
                  <Link
                    href={withLocale(pathname, locale)}
                    hrefLang={locale}
                    lang={locale}
                    translate="no"
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-muted hover:bg-surface hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <span className="size-4" aria-hidden="true" />
                    {localeLabels[locale]}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </details>
    </nav>
  );
}
