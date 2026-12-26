import type { Dictionary } from '@/i18n/get-dictionary';
import type { Role } from '@/lib/session';
import type { IconName } from './icons';

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

export interface NavGroup {
  label?: string;
  /** The section's own icon in the sidebar. */
  icon?: IconName;
  items: NavItem[];
}

/** Role navigation. Visibility here is UX only; the backend authorizes every request. */
export function navFor(role: Role, lang: string, t: Dictionary['nav']): { primary?: NavItem; groups: NavGroup[]; settings: NavItem } {
  const b = `/${lang}/${role}`;
  // Shown in the sidebar footer, next to Sign out.
  const settings: NavItem = { href: `${b}/settings`, label: t.settings, icon: 'gear' };
  // Every role: browse public courses, the courses you joined, and your profile.
  const community: NavGroup = {
    label: t.groupCommunity, icon: 'compass',
    items: [
      { href: `/${lang}/explore`, label: t.explore, icon: 'compass' },
      { href: `/${lang}/learning`, label: t.myLearning, icon: 'prog' },
      ...(role === 'teacher' ? [{ href: `/${lang}/organizations`, label: t.myOrganizations, icon: 'grid' as const }] : []),
      ...(role === 'student' ? [{ href: `/${lang}/classes`, label: t.myClasses, icon: 'grid' as const }] : []),
      { href: `/${lang}/messages`, label: t.messages, icon: 'chat' },
      { href: `/${lang}/notifications`, label: t.notifications, icon: 'bell' },
      { href: `/${lang}/profile/me`, label: t.profile, icon: 'people' },
    ],
  };
  if (role === 'teacher')
    return {
      settings,
      primary: { href: `${b}/courses/new`, label: t.createCourse, icon: 'plus' },
      groups: [
        { label: t.groupTeach, icon: 'book', items: [{ href: b, label: t.home, icon: 'home' }, { href: `${b}/courses`, label: t.courses, icon: 'book' }, { href: `${b}/prompts`, label: t.prompts, icon: 'info' }, { href: `${b}/students`, label: t.students, icon: 'people' }] },
        { label: t.groupAssess, icon: 'exam', items: [{ href: `${b}/exams`, label: t.exams, icon: 'exam' }, { href: `${b}/exercises`, label: t.exercises, icon: 'task' }, { href: `${b}/question-bank`, label: t.questionBank, icon: 'task' }, { href: `${b}/grading`, label: t.grading, icon: 'spark' }] },
        { label: t.groupInsights, icon: 'chart', items: [{ href: `${b}/analytics`, label: t.analytics, icon: 'chart' }] },
        community,
      ],
    };
  // Organizations clone library courses, assign them to their teachers, and manage those teachers.
  if (role === 'organization')
    return {
      settings,
      primary: { href: `/${lang}/teacher/courses/new`, label: t.createCourse, icon: 'plus' },
      groups: [
        { label: t.groupOrganization, icon: 'grid', items: [{ href: b, label: t.teachers, icon: 'people' }, { href: `${b}/classes`, label: t.classes, icon: 'grid' }, { href: `${b}/students`, label: t.orgStudents, icon: 'people' }, { href: `/${lang}/teacher/courses`, label: t.courses, icon: 'book' }, { href: `/${lang}/teacher/exams`, label: t.exams, icon: 'exam' }, { href: `/${lang}/teacher/exercises`, label: t.exercises, icon: 'task' }] },
        community,
      ],
    };
  if (role === 'student')
    return {
      settings,
      groups: [
        { label: t.groupLearn, icon: 'book', items: [{ href: b, label: t.home, icon: 'home' }, { href: `${b}/courses`, label: t.courses, icon: 'book' }, { href: `${b}/prompts`, label: t.prompts, icon: 'info' }, { href: `/${lang}/exercises`, label: t.myExercises, icon: 'task' }, { href: `${b}/exams`, label: t.upcomingExams, icon: 'cal' }] },
        { label: t.groupMe, icon: 'people', items: [{ href: `${b}/grades`, label: t.grades, icon: 'grade' }, { href: `${b}/progress`, label: t.progress, icon: 'prog' }, { href: `${b}/bookmarks`, label: t.bookmarks, icon: 'mark' }] },
        community,
      ],
    };
  // Admins author library courses with the teacher course builder (the backend scopes them to their own courses).
  return {
    settings,
    primary: { href: `/${lang}/teacher/courses/new`, label: t.createCourse, icon: 'plus' },
    groups: [
      { label: t.groupTeach, icon: 'book', items: [{ href: `/${lang}/teacher/courses`, label: t.courses, icon: 'book' }, { href: `/${lang}/teacher/exams`, label: t.exams, icon: 'exam' }, { href: `/${lang}/teacher/exercises`, label: t.exercises, icon: 'task' }] },
      { label: t.groupPlatform, icon: 'chart', items: [{ href: b, label: t.overview, icon: 'chart' }, { href: `${b}/users`, label: t.users, icon: 'people' }] },
      { label: t.groupAi, icon: 'spark', items: [{ href: `${b}/ai-models`, label: t.aiModels, icon: 'spark' }, { href: `${b}/prompts`, label: t.prompts, icon: 'info' }, { href: `${b}/usage`, label: t.aiUsage, icon: 'prog' }] },
      { label: t.groupSecurity, icon: 'lock', items: [{ href: `${b}/audit`, label: t.audit, icon: 'task' }] },
      community,
    ],
  };
}
