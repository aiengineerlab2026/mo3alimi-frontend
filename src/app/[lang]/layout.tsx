import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { IBM_Plex_Sans_Arabic, Inter, Readex_Pro } from 'next/font/google';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { ThemeProvider } from '@/components/ThemeProvider';
import { TopLoader } from '@/components/TopLoader';
import { dirOf, isLocale, locales } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { parseUi, THEME_COOKIE } from '@/lib/theme';
import '../globals.css';

// Text: IBM Plex Sans Arabic (ar) and Inter (en); globals.css picks the order by :lang().
// Each stack keeps the other script as a fallback, so mixed Arabic/English text never drops to a system or serif font.
const plexArabic = IBM_Plex_Sans_Arabic({ variable: '--font-plex-arabic', subsets: ['arabic', 'latin'], weight: ['400', '500', '600', '700'], display: 'swap' });
const inter = Inter({ variable: '--font-inter', subsets: ['latin'], display: 'swap' });
// Logo wordmark only (brand lockup from the design): one weight, Arabic glyphs.
const readex = Readex_Pro({ variable: '--font-readex', subsets: ['arabic'], weight: '700', display: 'swap', preload: false });

export async function generateMetadata({ params }: LayoutProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { meta } = await getDictionary(lang);
  return {
    title: { default: meta.title, template: `%s | ${meta.title}` },
    description: meta.description,
    alternates: { languages: Object.fromEntries(locales.map((l) => [l, `/${l}`])) },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  // Nonce-based CSP needs per-request rendering (see .claude/rules/frontend-architecture.md).
  await connection();
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ theme }, ui] = await Promise.all([
    getDictionary(lang),
    cookies().then((store) => parseUi(store.get(THEME_COOKIE)?.value)),
  ]);

  return (
    <html
      lang={lang}
      dir={dirOf(lang)}
      data-accent={ui.accent}
      className={`${plexArabic.variable} ${inter.variable} ${readex.variable} h-full antialiased${ui.mode === 'dark' ? ' dark' : ''}`}
    >
      <body className="min-h-full">
        <TopLoader />
        {/* shadcn/Base UI components read direction from here (keyboard nav, sheet side) in RTL Arabic. */}
        <DirectionProvider direction={dirOf(lang)}>
          <ThemeProvider initial={ui} labels={theme}>
            {children}
          </ThemeProvider>
        </DirectionProvider>
      </body>
    </html>
  );
}
