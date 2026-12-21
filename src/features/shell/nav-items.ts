import type { Dictionary } from '@/i18n/get-dictionary';
import type { Role } from '@/lib/session';
import type { IconName } from './icons';

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

/** Role navigation. Visibility here is UX only; the backend authorizes every request. */
export function navFor(role: Role, lang: string, t: Dictionary['nav']): { primary?: NavItem; items: NavItem[] } {
  const b = `/${lang}/${role}`;
  if (role === 'teacher')
    return {
      primary: { href: `${b}/courses/new`, label: t.createCourse, icon: 'plus' },
      items: [
        { href: b, label: t.home, icon: 'home' },
        { href: `${b}/courses`, label: t.courses, icon: 'book' },
        { href: `${b}/students`, label: t.students, icon: 'people' },
        { href: `${b}/exams`, label: t.exams, icon: 'exam' },
        { href: `${b}/question-bank`, label: t.questionBank, icon: 'task' },
        { href: `${b}/grading`, label: t.grading, icon: 'spark' },
        { href: `${b}/analytics`, label: t.analytics, icon: 'chart' },
        { href: `${b}/notifications`, label: t.notifications, icon: 'bell' },
      ],
    };
  if (role === 'student')
    return {
      items: [
        { href: b, label: t.home, icon: 'home' },
        { href: `${b}/courses`, label: t.courses, icon: 'book' },
        { href: `${b}/assignments`, label: t.assignments, icon: 'task' },
        { href: `${b}/exams`, label: t.upcomingExams, icon: 'cal' },
        { href: `${b}/grades`, label: t.grades, icon: 'grade' },
        { href: `${b}/progress`, label: t.progress, icon: 'prog' },
        { href: `${b}/bookmarks`, label: t.bookmarks, icon: 'mark' },
        { href: `${b}/notifications`, label: t.notifications, icon: 'bell' },
      ],
    };
  return {
    items: [
      { href: b, label: t.overview, icon: 'chart' },
      { href: `${b}/users`, label: t.users, icon: 'people' },
      { href: `${b}/ai-models`, label: t.aiModels, icon: 'spark' },
      { href: `${b}/usage`, label: t.aiUsage, icon: 'prog' },
      { href: `${b}/audit`, label: t.audit, icon: 'task' },
    ],
  };
}
