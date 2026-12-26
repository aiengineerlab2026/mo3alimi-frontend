import { ArrowRight, Users } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cn } from 'cn';
import { Page, PageHeader } from '@/components/page-layout';
import { buttonVariants } from '@/components/ui/button';
import { getOrganizationStudents } from '@/features/organizations/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** Every student connected to the organization, grouped by class (a student in two classes is listed in both). */
export default async function OrganizationStudents({ params }: PageProps<'/[lang]/organization/students'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ organizations: t }, { items }] = await Promise.all([getDictionary(lang), getOrganizationStudents()]);
  const groups = new Map<string, { name: string; students: (typeof items)[number][] }>();
  for (const s of items) for (const c of s.classes) (groups.get(c.id) ?? groups.set(c.id, { name: c.name, students: [] }).get(c.id))?.students.push(s);
  const sorted = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, lang));
  const loose = items.filter((s) => !s.classes.length);
  const pendingIn = (s: (typeof items)[number], name: string) => s.classes.find((c) => c.name === name)?.status === 'pending';

  return (
    <Page>
      <PageHeader title={t.studentsPageTitle}>{t.studentsPageIntro}</PageHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <Link href={`/${lang}/organization/classes`} className={cn(buttonVariants({ variant: 'outline' }), 'h-10 self-start rounded-xl')}>
          {t.manageClasses}
          <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
        </Link>
        {items.length === 0 ? (
          <div className="flex flex-col gap-1 rounded-2xl border border-dashed border-line bg-field p-8">
            <p className="font-medium">{t.noStudentsYet}</p>
            <p className="text-sm text-subtle">{t.noStudentsYetBody}</p>
          </div>
        ) : (
          // The groups scroll inside the panel; the page itself stays put.
          <div className="grid min-h-0 flex-1 auto-rows-min gap-3 overflow-y-auto lg:grid-cols-2">
            {[...sorted.map((g) => ({ key: g.name, title: g.name, hint: null as string | null, students: g.students })), ...(loose.length ? [{ key: '\0loose', title: t.notInClass, hint: t.notInClassHint, students: loose }] : [])].map((g) => (
              <section key={g.key} aria-label={g.title} className="flex flex-col gap-2 rounded-[18px] border border-line bg-white p-[18px] shadow-card dark:bg-panel">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <span className="flex size-8 items-center justify-center rounded-[9px] bg-brand-soft text-brand" aria-hidden="true">
                    <Users className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 truncate" dir="auto">
                    {g.title}
                  </span>
                  <span className="font-normal text-subtle tabular-nums">{g.students.length}</span>
                </h2>
                {g.hint ? <p className="text-xs text-subtle">{g.hint}</p> : null}
                <ul className="flex flex-col divide-y divide-line-soft">
                  {g.students.map((s) => (
                    <li key={s.id} className="flex items-center gap-2 py-1.5">
                      <Link href={`/${lang}/profile/${s.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline" dir="auto">
                        {s.displayName}
                      </Link>
                      <span className="truncate text-xs text-subtle" dir="ltr">
                        @{s.username}
                      </span>
                      {pendingIn(s, g.title) ? <span className="rounded-full bg-amber-soft px-2 py-0.5 text-xs text-[#7A4E06]">{t.pending}</span> : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </Page>
  );
}
