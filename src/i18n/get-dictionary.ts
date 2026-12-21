import 'server-only';
import type { Locale } from './config';

const dictionaries = {
  ar: () => import('./dictionaries/ar.json').then((m) => m.default),
  en: () => import('./dictionaries/en.json').then((m) => m.default),
} satisfies Record<Locale, unknown>;

export type Dictionary = Awaited<ReturnType<(typeof dictionaries)['en']>>;
export const getDictionary = (locale: Locale): Promise<Dictionary> => dictionaries[locale]();
