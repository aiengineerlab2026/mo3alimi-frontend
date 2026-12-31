import 'server-only';
import Link from 'next/link';
import { cn } from 'cn';
import type { ReactNode } from 'react';
import { Layers, MessageCircle, Plus, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { buttonVariants } from '@/components/ui/button';
import { AppShell } from '@/features/shell/AppShell';
import type { Locale } from '@/i18n/config';
import { getDictionary, type Dictionary } from '@/i18n/get-dictionary';

export interface PublicCourse {
  id: string;
  title: string;
  description: string;
  grade: string;
  lessonCount: number;
  teacher: string;
  /** Same-origin image URL, or null for the gradient cover. */
  banner: string | null;
  /** Lesson titles, signed in only. */
  lessons?: string[];
}

/** Search over the first catalog page. ponytail: a backend `q` when the catalog outgrows a page. */
export function searchCourses<C extends { title: string; description: string; teacher: string }>(list: C[], raw: unknown) {
  const q = (typeof raw === 'string' ? raw : '').trim().slice(0, 100);
  const needle = q.toLocaleLowerCase();
  return { q, courses: list.filter((c) => !needle || `${c.title} ${c.description} ${c.teacher}`.toLocaleLowerCase().includes(needle)) };
}
const COVERS = ['bg-linear-135 from-[#0F2A5E] to-[#2456D6]', 'bg-linear-135 from-[#8B6A4A] to-[#E8D3B0]', 'bg-linear-135 from-[#1C6B3A] to-[#7FC79A]'];

/** Home for visitors who are not signed in: the pitch in three steps, then every published course. */
export async function PublicHome({ lang, courses, q }: { lang: Locale; courses: PublicCourse[]; q: string }) {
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
            label: p.groupLearn,
            items: [
              { href: home, label: p.home, icon: 'compass' },
              { href: `${home}#courses`, label: p.allCourses, icon: 'layers', count: courses.length },
            ],
          },
          {
            label: p.groupTeach,
            items: [
              { href: signUp, label: p.forTeachers, icon: 'book' },
              { href: `${signUp}?build=1`, label: p.buildWithAi, icon: 'chat' },
            ],
          },
        ],
      }}
      homeHref={home}
    >
      <HomePanel lang={lang} p={p} courses={courses} q={q} action={home} cta={{ href: signUp, label: p.teachCta }} yourCourse={signUp} />
    </AppShell>
  );
}

/** The home panel, signed in or not: the pitch in three steps, then the published courses with a search. */
export function HomePanel({ lang, p, courses, q, action, cta, yourCourse, newCourse, notice }: { lang: string; p: Dictionary['public']; courses: PublicCourse[]; q: string; action: string; /** Visitors only: shows the pitch banner with this action. */ cta?: { href: string; label: string }; yourCourse?: string; newCourse?: { href: string; label: string }; notice?: ReactNode }) {
  const steps = [
    { icon: MessageCircle, tile: 'bg-white text-brand', title: p.step1Title, body: p.step1Body },
    { icon: Layers, tile: 'bg-[#FCF1DE] text-[#7A4E06]', title: p.step2Title, body: p.step2Body },
    { icon: ShieldCheck, tile: 'bg-[#E4F4E9] text-[#1C6B3A]', title: p.step3Title, body: p.step3Body },
  ];
  return (
    <div className="flex h-full min-h-0 flex-col gap-[18px] overflow-hidden p-5 lg:px-7 lg:pt-2 lg:pb-5">
      {notice}
      {/* The pitch banner is for visitors only. */}
      {cta ? (
        <section className="flex flex-none flex-col gap-[18px] rounded-[22px] bg-[radial-gradient(120%_160%_at_0%_0%,var(--brand)_0%,var(--hero)_65%)] px-7 py-6 text-white shadow-hero [@media(max-height:760px)]:gap-3 [@media(max-height:760px)]:py-4">
          <div className="flex flex-wrap items-end gap-5">
            <div className="flex min-w-[260px] flex-1 flex-col gap-2.5">
              <span className="self-start">
                <Logo inverse size="sm" />
              </span>
              <h1 className="text-[32px] leading-[1.15] font-bold tracking-[-0.02em] text-balance [@media(max-height:760px)]:text-[26px]">{p.heroTitle}</h1>
              <p className="text-[14.5px] text-white/80">{p.heroBody}</p>
            </div>
            <Link href={cta.href} className={cn(buttonVariants(), 'h-11 rounded-xl bg-amber px-[18px] text-[14.5px] font-semibold text-[#2A1A02] hover:bg-amber/90')}>
              <Sparkles aria-hidden="true" />
              {cta.label}
            </Link>
          </div>
          <ol className="grid gap-3 sm:grid-cols-3">
            {steps.map((s) => (
              <li key={s.title} className="flex flex-col gap-2 rounded-2xl border border-white/18 bg-white/10 p-3.5 [@media(max-height:760px)]:flex-row [@media(max-height:760px)]:items-center">
                <span className={cn('flex size-9 flex-none items-center justify-center rounded-[11px]', s.tile)}>
                  <s.icon className="size-[18px]" aria-hidden="true" />
                </span>
                <span className="flex flex-col gap-1">
                  <strong className="text-sm">{s.title}</strong>
                  <span className="text-[12.5px] leading-[1.45] text-white/80">{s.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div className="flex flex-none flex-wrap items-center gap-2.5">
        <h2 id="courses" className="scroll-mt-4 text-xl font-bold">{p.explore}</h2>
        <span className="text-[13px] text-ink-muted">{(courses.length === 1 ? p.oneCourse : p.courseCount).replace('{n}', String(courses.length))}</span>
        {/* With New course beside it, the search shrinks so the row still fits the panel. */}
        <form action={action} role="search" className={cn('ms-auto', newCourse ? 'min-w-40 flex-1 sm:max-w-60' : 'w-full sm:w-60')}>
          <label className="flex h-11 items-center gap-2.5 rounded-xl border-[1.5px] border-[#DDD3BF] bg-white px-3.5 text-sm focus-within:ring-3 focus-within:ring-ring/50 dark:bg-panel">
            <Search className="size-4 flex-none text-subtle" aria-hidden="true" />
            <span className="sr-only">{p.search}</span>
            <input type="search" name="q" defaultValue={q} placeholder={p.search} className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-subtle" />
          </label>
        </form>
        {newCourse ? (
          <Link href={newCourse.href} className={cn(buttonVariants(), 'h-11 rounded-xl px-4')}>
            <Plus aria-hidden="true" />
            {newCourse.label}
          </Link>
        ) : null}
      </div>

      {/* The course list scrolls inside the panel; the pitch stays put. */}
      <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-3 overflow-y-auto pb-1">
        {courses.map((c, i) => (
          <li key={c.id}>
            <Link href={`/${lang}/explore/${c.id}`} className="group flex h-full flex-col overflow-hidden rounded-[18px] border border-[#EFE6D4] bg-white focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none dark:border-line dark:bg-panel">
              <span className={cn('relative block h-[150px] flex-none', c.banner ? 'bg-brand-soft' : COVERS[i % COVERS.length])}>
                {/* eslint-disable-next-line @next/next/no-img-element -- same-origin, served per listed course */}
                {c.banner ? <img src={c.banner} alt="" className="absolute inset-0 size-full object-cover" /> : null}
                {c.grade ? (
                  <span className="absolute end-2.5 top-2.5 inline-flex h-[22px] items-center rounded-md bg-white/92 px-2 text-[11.5px] font-medium text-ink" dir="auto">
                    {c.grade}
                  </span>
                ) : null}
              </span>
              <span className="flex flex-1 flex-col gap-2.5 px-3.5 py-4">
                <strong className="text-[15.5px] font-semibold group-hover:underline" dir="auto">{c.title}</strong>
                {c.description ? <span className="line-clamp-2 text-[12.5px] leading-[1.45] text-ink-muted" dir="auto">{c.description}</span> : null}
                {c.lessons?.length ? (
                  <ol className="flex list-inside list-decimal flex-col gap-0.5 text-[12.5px] text-ink-muted">
                    {c.lessons.slice(0, 3).map((l, j) => (
                      <li key={j} className="truncate" dir="auto">{l}</li>
                    ))}
                  </ol>
                ) : null}
                <span className="mt-auto flex items-center gap-1.5 text-xs whitespace-nowrap text-ink-muted">
                  <span className="flex size-[22px] flex-none items-center justify-center rounded-full bg-amber text-[11px] font-bold text-[#2A1A02]" aria-hidden="true">
                    {c.teacher.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="truncate" dir="auto">{c.teacher}</span>
                  <span className="flex-1" />
                  <Layers className="size-3.5 flex-none" aria-hidden="true" />
                  {(c.lessonCount === 1 ? p.oneLesson : p.lessons).replace('{n}', String(c.lessonCount))}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {yourCourse ? (
        <li>
          <Link href={yourCourse} className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2 rounded-[18px] border-2 border-dashed border-[#DDD3BF] p-4 text-center text-[13.5px] text-ink-muted hover:border-brand focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <Sparkles className="size-5 text-brand" aria-hidden="true" />
            <b className="text-ink">{p.yourCourseTitle}</b>
            <span className="text-[12.5px]">{p.yourCourseBody}</span>
          </Link>
        </li>
        ) : null}
      </ul>
    </div>
  );
}
