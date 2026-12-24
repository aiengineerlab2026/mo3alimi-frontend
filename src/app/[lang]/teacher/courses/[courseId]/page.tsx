import { ClipboardList, FileText, Layers, Settings } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cn } from 'cn';
import { EmptyState, Page } from '@/components/page-layout';
import { CourseSettingsForm } from '@/features/courses/CourseForms';
import { CourseReferences } from '@/features/courses/References';
import { CourseSectionsBridge, SectionList } from '@/features/courses/SectionForms';
import { getCourse, getVoice, listCourseAssessments } from '@/features/courses/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

const TABS = [
  { key: 'sections', icon: Layers },
  { key: 'references', icon: FileText },
  { key: 'assessments', icon: ClipboardList },
  { key: 'settings', icon: Settings },
] as const;
type Tab = (typeof TABS)[number]['key'];

export default async function CourseBuilder({ params, searchParams }: PageProps<'/[lang]/teacher/courses/[courseId]'>) {
  const { lang, courseId } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const tab: Tab = TABS.some((x) => x.key === sp.tab) ? (sp.tab as Tab) : 'sections';
  const [{ courses: t }, { course, sections }] = await Promise.all([getDictionary(lang), getCourse(courseId)]);
  const base = `/${lang}/teacher/courses/${course.id}`;
  const assessments = tab === 'assessments' ? (await listCourseAssessments(course.id)).items : [];
  const voice = tab === 'settings' ? await getVoice() : null;

  return (
    <Page>
      <CourseSectionsBridge
        lang={lang}
        courseId={course.id}
        untitled={t.untitledSection}
        pickLabel={t.pickSection}
        sections={sections.map((s) => ({ id: s.id, title: s.title }))}
      />
      <header className="mb-5 flex flex-col gap-1">
        <Link href={`/${lang}/teacher/courses`} className="text-sm text-subtle hover:underline">
          {t.myCourses}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight break-words">{course.title}</h1>
        {course.description ? <p className="text-[15px] break-words text-subtle">{course.description}</p> : null}
      </header>

      <nav aria-label={course.title} className="mb-5 flex flex-wrap gap-1 rounded-2xl bg-field p-1">
        {TABS.map(({ key, icon: Icon }) => (
          <Link
            key={key}
            href={`${base}?tab=${key}`}
            aria-current={tab === key ? 'page' : undefined}
            className={cn('flex h-9 flex-none items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-white', tab === key && 'bg-white text-brand shadow-card')}
          >
            <Icon className="size-4" aria-hidden="true" />
            {t.tabs[key]}
          </Link>
        ))}
      </nav>

      {tab === 'sections' ? (
        <div className="flex flex-col gap-4">
          {sections.length ? <SectionList t={t} lang={lang} courseId={course.id} sections={sections} /> : <EmptyState title={t.noSections} body={t.noSectionsBody} />}
        </div>
      ) : tab === 'references' ? (
        <CourseReferences t={t} courseId={course.id} />
      ) : tab === 'assessments' ? (
        assessments.length ? (
          <ul className="flex max-w-3xl flex-col gap-2">
            {assessments.map((a) => (
              <li key={a.id}>
                <Link href={`${base}/assessments/${a.id}`} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-card hover:border-brand-line">
                  <ClipboardList className="size-5 text-subtle" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{a.title}</p>
                    <p className="truncate text-sm text-subtle">
                      {t.assess.section}: {sections.find((s) => s.id === a.sectionId)?.title || t.untitledSection} · {a.questionCount} {t.assess.questions}
                    </p>
                  </div>
                  <span className="rounded-full bg-field px-2.5 py-0.5 text-xs text-ink-muted">{t.assess.source[a.source]}</span>
                  <span className="rounded-full bg-field px-2.5 py-0.5 text-xs text-ink-muted">{t.assess.status[a.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t.assess.title} body={t.assess.courseNone} />
        )
      ) : (
        <CourseSettingsForm t={t} lang={lang} course={course} voice={voice} />
      )}
    </Page>
  );
}
