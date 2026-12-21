export const locales = ['ar', 'en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'ar';

export const isLocale = (value: string): value is Locale => (locales as readonly string[]).includes(value);
export const dirOf = (locale: Locale) => (locale === 'ar' ? 'rtl' : 'ltr');

/** Native names stay in their own script so the switcher is recognizable in either UI language. */
export const localeLabels: Record<Locale, string> = { ar: 'العربية', en: 'English' };

/** Swap the first path segment when it is a locale. Reject protocol-relative paths. */
export function withLocale(pathname: string, locale: Locale): string {
  if (!pathname.startsWith('/') || pathname.startsWith('//')) return `/${locale}`;
  const next = pathname.replace(/^\/(ar|en)(?=\/|$)/, `/${locale}`);
  return next.startsWith(`/${locale}`) ? next : `/${locale}`;
}

// ponytail: takes the first supported primary tag in header order, ignoring q-values (browsers already send them sorted).
export function negotiateLocale(acceptLanguage: string | null): Locale {
  for (const part of (acceptLanguage ?? '').split(',')) {
    const tag = part.split(';')[0]?.trim().slice(0, 2).toLowerCase() ?? '';
    if (isLocale(tag)) return tag;
  }
  return defaultLocale;
}
