import { ChevronLeft, ClipboardList, FileText, Layers, Plus, Settings, Users } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cn } from 'cn';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState, Page } from '@/components/page-layout';
import { CourseSharing } from '@/features/courses/CommunityActions';
import { CourseSaveBar } from '@/features/courses/CourseSaveBar';
import { CourseSettingsForm } from '@/features/courses/CourseForms';
import { CourseReferences } from '@/features/courses/References';
import { LessonList } from '@/features/courses/LessonForms';
import { getCertLabels, getCertStats, getCourse, getMembers, getVoice, listCourseAssessments } from '@/features/courses/server';
import { CourseStaff } from '@/features/organizations/OrganizationActions';
import { getCourseStaff } from '@/features/organizations/server';
import { getUser } from '@/lib/session';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

const TABS = [
  { key: 'lessons', icon: Layers },
  { key: 'references', icon: FileText },
  { key: 'assessments', icon: ClipboardList },
  { key: 'people', icon: Users },
  { key: 'settings', icon: Settings },
] as const;
type Tab = (typeof TABS)[number]['key'];

export default async function CourseBuilder({ params, searchParams }: PageProps<'/[lang]/teacher/courses/[courseId]'>) {
  const { lang, courseId } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const [{ courses: t, community, inbox, organizations }, { course, lessons }] = await Promise.all([getDictionary(lang), getCourse(courseId)]);
  // A teacher an organization assigned (without editing rights) teaches: lessons to read, and people. An organization previewing a
  // library course only reads its lessons.
  const canEdit = course.access === 'owner' || course.access === 'editor';
  const tabs = canEdit ? TABS : TABS.filter((x) => x.key === 'lessons' || (x.key === 'people' && course.access === 'teacher'));
  const tab: Tab = tabs.some((x) => x.key === sp.tab) ? (sp.tab as Tab) : 'lessons';
  const base = `/${lang}/teacher/courses/${course.id}`;
  const assessments = tab === 'assessments' ? (await listCourseAssessments(course.id)).items : [];
  const [voice, cert] = tab === 'settings' ? await Promise.all([getVoice(), Promise.all([getCertStats(course.id), getCertLabels()]).then(([stats, labels]) => ({ stats, labels, lessons: lessons.length }))]) : [null, null];
  const [members, user] = tab === 'people' ? await Promise.all([getMembers(course.id), getUser()]) : [null, null];
  // The owning organization assigns its teachers here.
  const staff = tab === 'people' && course.access === 'owner' && user?.role === 'organization' ? await getCourseStaff(course.id) : null;

  return (
    <Page>
      <header className="mb-5 flex flex-col gap-1">
        <Link href={course.access === 'viewer' ? `/${lang}/explore` : `/${lang}/teacher/courses`} className="flex items-center gap-1 self-start text-sm text-subtle hover:underline">
          <ChevronLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          {course.access === 'viewer' ? t.allCourses : t.myCourses}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight break-words">{course.title}</h1>
        {course.description ? <p className="text-[15px] break-words text-subtle">{course.description}</p> : null}
        {course.access !== 'owner' ? <p className="text-sm text-ink-muted">{organizations.assignedBadge[course.access]}{canEdit ? '' : ` · ${course.access === 'viewer' ? organizations.libraryReadOnly : organizations.readOnly}`}</p> : null}
      </header>
      {canEdit ? <CourseSaveBar t={t} courseId={course.id} status={course.status} unsaved={lessons.filter((s) => s.status === 'review').length} /> : null}

      <nav aria-label={course.title} className="mb-5 flex flex-wrap gap-1 rounded-2xl bg-field p-1">
        {tabs.map(({ key, icon: Icon }) => (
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

      {tab === 'lessons' ? (
        <div className="flex flex-col gap-4">
          {canEdit ? (
            <Link href={`${base}/lessons/new`} className={cn(buttonVariants(), 'h-[38px] self-end rounded-[10px] px-3.5 shadow-brand')}>
              <Plus aria-hidden="true" />
              {t.addLesson}
            </Link>
          ) : null}
          {lessons.length ? <LessonList t={t} lang={lang} courseId={course.id} lessons={lessons} canEdit={canEdit} /> : <EmptyState title={t.noLessons} body={t.noLessonsBody} />}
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
                      {t.assess.lesson}: {lessons.find((s) => s.id === a.lessonId)?.title || t.untitledLesson} · {a.questionCount} {t.assess.questions}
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
      ) : tab === 'people' && members ? (
        <div className="flex flex-col gap-4">
          {staff ? (
            <div className="max-w-3xl">
              <CourseStaff t={organizations} lang={lang} courseId={course.id} initial={staff} />
            </div>
          ) : null}
          <CourseSharing t={community} inbox={inbox} lang={lang} course={course} initial={members} isAdmin={user?.role === 'admin'} canEdit={canEdit} />
        </div>
      ) : (
        cert ? <CourseSettingsForm t={t} lang={lang} course={course} voice={voice} cert={cert} /> : null
      )}
    </Page>
  );
}
