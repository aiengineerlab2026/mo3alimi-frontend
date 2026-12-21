import 'server-only';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { Suspense } from 'react';
import { z } from 'zod';
import { cn } from 'cn';
import { ArrowRight, Atom, Code, LogIn, FlaskConical, KeyRound, Languages, Leaf, Presentation, Sigma } from 'lucide-react';
import { GrowingBook } from '@/components/brand/Logo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { buttonVariants } from '@/components/ui/button';
import { ChatPanel } from '@/features/chat/ChatPanel';
import { AppShell } from '@/features/shell/AppShell';
import { Icon } from '@/features/shell/icons';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { apiFetch } from '@/lib/api/server';
import { GUEST_COOKIE, validGuestId } from '@/lib/guest';

const quotaSchema = z.object({ limit: z.number(), remaining: z.number() });
// Literal class strings so Tailwind can see them.
const SUBJECTS = [
  { key: 'physics', Icon: Atom, tone: 'bg-brand-soft text-brand' },
  { key: 'math', Icon: Sigma, tone: 'bg-amber-soft text-[#7A4E06]' },
  { key: 'biology', Icon: Leaf, tone: 'bg-[#E4F4E9] text-[#1C6B3A]' },
  { key: 'chemistry', Icon: FlaskConical, tone: 'bg-violet-soft text-[#5B3FB0]' },
  { key: 'languages', Icon: Languages, tone: 'bg-[#FEF0E3] text-[#9A3F07]' },
  { key: 'programming', Icon: Code, tone: 'bg-[#E6F4F5] text-[#14646B]' },
] as const;

/** Home for visitors who are not signed in: course guide chat (limited free questions) + explore workspace. */
export async function PublicHome({ lang }: { lang: Locale }) {
  const d = await getDictionary(lang);
  const p = d.public;
  const guestId = validGuestId((await cookies()).get(GUEST_COOKIE)?.value) ?? crypto.randomUUID();
  const quota = await apiFetch('/api/v1/guest/quota', quotaSchema, { headers: { 'x-guest-id': guestId } }).catch(() => ({ limit: 5, remaining: 5 }));
  const home = `/${lang}`;
  const signUp = `/${lang}/register`;
  const signIn = `/${lang}/login`;

  return (
    <AppShell
      lang={lang}
      t={{ shell: d.shell, nav: d.nav, signOut: d.auth.signOut }}
      guest={{ signUpHref: signUp, signInHref: signIn, t: p }}
      nav={{
        items: [
          { href: `${home}?c=new`, label: p.newChat, icon: 'chat' },
          { href: home, label: p.explore, icon: 'compass' },
          { href: `${home}#subjects`, label: p.categories, icon: 'grid' },
          { href: signIn, label: p.joinCode, icon: 'key' },
          { href: signUp, label: p.forTeachers, icon: 'book' },
        ],
      }}
      recent={[]}
      homeHref={home}
      chat={
        <>
          <p className="flex items-center gap-1.5 px-4 pb-2 text-xs text-subtle">
            <Icon name="info" size={14} />
            {p.guideLine}
          </p>
          <Suspense>
            <ChatPanel t={d.chat} role="guest" suggestions={[p.s1, p.s2, p.s3]} guest={{ ...quota, signUpHref: signUp, tags: p.tags, t: p }} />
          </Suspense>
        </>
      }
    >
      <div className="flex min-h-full flex-col gap-4 p-5 lg:px-7 lg:py-5">
        <header className="flex flex-wrap items-center gap-3">
          <h2 className="text-[26px] font-semibold tracking-tight">{p.explore}</h2>
          <span className="flex-1" />
          <LanguageSwitcher lang={lang} pathname={home} label={d.shell.language} className="hidden lg:block" />
          <Link href={signIn} className={cn(buttonVariants({ variant: 'outline' }), 'h-10 rounded-xl border-[1.5px] border-input px-4 text-[15px] shadow-card')}>
            <LogIn className="rtl:-scale-x-100" aria-hidden="true" />
            {p.signIn}
          </Link>
        </header>

        {/* No catalog yet: say so instead of showing invented courses. */}
        <section className="relative flex flex-none flex-col justify-center gap-2 overflow-hidden rounded-[22px] bg-[#10296E] px-7 py-5 text-white shadow-hero [@media(max-height:760px)]:py-4">
          <div aria-hidden="true" className="absolute -end-10 -top-15 size-[300px] rounded-full bg-brand opacity-55" />
          <div aria-hidden="true" className="absolute end-[30px] top-2.5 hidden opacity-90 sm:block">
            <GrowingBook size={104} color="#FFFFFF" />
          </div>
          <span className="relative self-start rounded-full bg-amber/20 px-3 py-1 text-[13px] text-[#F6C878]">{p.soon}</span>
          <h3 className="relative max-w-[460px] text-[22px] font-semibold">{p.catalogTitle}</h3>
          <p className="relative max-w-[470px] text-sm leading-normal text-[#C9D6F5]">{p.catalogBody}</p>
          <Link href={signIn} className={cn(buttonVariants({ variant: 'outline' }), 'relative mt-1 h-10 self-start rounded-xl shadow-card border-0 bg-white px-[18px] text-[15px] text-brand hover:bg-white/90 hover:text-brand-strong')}>
            <KeyRound className="size-4" aria-hidden="true" />
            {p.joinCode}
          </Link>
        </section>

        <section id="subjects" className="flex min-h-0 flex-1 scroll-mt-6 flex-col gap-2.5">
          <div>
            <h3 className="mb-0.5 text-lg font-semibold">{p.browse}</h3>
            <p className="text-sm text-subtle">{p.browseHint}</p>
          </div>
          <div className="grid flex-1 auto-rows-fr grid-cols-2 gap-3 sm:grid-cols-3">
            {SUBJECTS.map(({ key, Icon, tone }) => (
              <Link
                key={key}
                href={`${home}?q=${encodeURIComponent(p.askAbout.replace('{subject}', p.subjects[key]))}`}
                scroll={false}
                className={cn('flex min-h-[68px] flex-col [@media(max-height:760px)]:min-h-14 justify-between rounded-[18px] border border-white/60 px-4 py-3 shadow-card transition-[box-shadow,translate] duration-200 hover:shadow-lift motion-safe:hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none', tone)}
              >
                <Icon className="size-[22px]" aria-hidden="true" />
                <strong className="text-base font-semibold">{p.subjects[key]}</strong>
              </Link>
            ))}
          </div>
        </section>

        <section className="flex flex-none flex-wrap items-center gap-4 rounded-[22px] bg-amber-soft px-5 py-4 shadow-card [@media(max-height:760px)]:py-3">
          <span className="flex size-12 flex-none items-center justify-center rounded-2xl bg-white text-[#7A4E06] shadow-card [@media(max-height:760px)]:hidden">
            <Presentation className="size-6" aria-hidden="true" />
          </span>
          <div className="flex min-w-[200px] flex-1 flex-col gap-1">
            <h3 className="text-[17px] font-semibold">{p.teachTitle}</h3>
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
