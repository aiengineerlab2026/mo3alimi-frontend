import 'server-only';
import Link from 'next/link';
import { cn } from 'cn';
import { ArrowRight, Presentation } from 'lucide-react';
import { GrowingBook } from '@/components/brand/Logo';
import { buttonVariants } from '@/components/ui/button';
import { AppShell } from '@/features/shell/AppShell';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** Home for visitors who are not signed in: explore workspace only (the AI guide is for signed-in users). */
export async function PublicHome({ lang }: { lang: Locale }) {
  const d = await getDictionary(lang);
  const p = d.public;
  const home = `/${lang}`;
  const signUp = `/${lang}/register`;
  const signIn = `/${lang}/login`;

  return (
    <AppShell
      lang={lang}
      t={{ shell: d.shell, nav: d.nav, signOut: d.auth.signOut }}
      guest={{ signUpHref: signUp, signInHref: signIn, t: p }}
      nav={{
        groups: [
          {
            items: [
              { href: home, label: p.explore, icon: 'compass' },
              { href: signUp, label: p.forTeachers, icon: 'book' },
            ],
          },
        ],
      }}
      homeHref={home}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-5 lg:px-7 lg:pt-2 lg:pb-5">
        <header>
          <h1 className="text-[26px] font-semibold tracking-tight">{p.explore}</h1>
        </header>

        {/* No catalog yet: say so instead of showing invented courses. */}
        <section className="relative flex flex-none flex-col justify-center gap-2 overflow-hidden rounded-[22px] bg-hero px-7 py-5 text-white shadow-hero [@media(max-height:760px)]:py-4">
          <div aria-hidden="true" className="absolute -end-10 -top-15 size-[300px] rounded-full bg-brand opacity-55" />
          <div aria-hidden="true" className="absolute end-[30px] top-2.5 hidden opacity-90 sm:block">
            <GrowingBook size={104} color="#FFFFFF" />
          </div>
          <span className="relative self-start rounded-full bg-amber/20 px-3 py-1 text-[13px] text-[#F6C878]">{p.soon}</span>
          <h2 className="relative max-w-[460px] text-[22px] font-semibold">{p.catalogTitle}</h2>
          <p className="relative max-w-[470px] text-sm leading-normal text-[#C9D6F5]">{p.catalogBody}</p>
        </section>

        <section className="flex flex-none flex-wrap items-center gap-4 rounded-[22px] bg-amber-soft px-5 py-4 shadow-card [@media(max-height:760px)]:py-3">
          <span className="flex size-12 flex-none items-center justify-center rounded-2xl bg-panel text-[#7A4E06] shadow-card [@media(max-height:760px)]:hidden">
            <Presentation className="size-6" aria-hidden="true" />
          </span>
          <div className="flex min-w-[200px] flex-1 flex-col gap-1">
            <h2 className="text-[17px] font-semibold">{p.teachTitle}</h2>
            <p className="text-sm leading-normal text-ink-muted">{p.teachBody}</p>
          </div>
          <Link href={signUp} className={cn(buttonVariants(), 'h-11 flex-none rounded-xl px-5 text-[15px] shadow-brand')}>
            {p.teachCta}
            <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        </section>
      </div>
    </AppShell>
  );
}
