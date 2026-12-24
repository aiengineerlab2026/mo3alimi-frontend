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
  items: NavItem[];
}

/** Role navigation. Visibility here is UX only; the backend authorizes every request. */
export function navFor(role: Role, lang: string, t: Dictionary['nav']): { primary?: NavItem; groups: NavGroup[]; settings: NavItem } {
  const b = `/${lang}/${role}`;
  // Shown in the sidebar footer, next to Sign out.
  const settings: NavItem = { href: `${b}/settings`, label: t.settings, icon: 'gear' };
  if (role === 'teacher')
    return {
      settings,
      primary: { href: `${b}/courses/new`, label: t.createCourse, icon: 'plus' },
      groups: [
        { label: t.groupTeach, items: [{ href: b, label: t.home, icon: 'home' }, { href: `${b}/courses`, label: t.courses, icon: 'book' }, { href: `${b}/prompts`, label: t.prompts, icon: 'info' }, { href: `${b}/students`, label: t.students, icon: 'people' }] },
        { label: t.groupAssess, items: [{ href: `${b}/exams`, label: t.exams, icon: 'exam' }, { href: `${b}/question-bank`, label: t.questionBank, icon: 'task' }, { href: `${b}/grading`, label: t.grading, icon: 'spark' }] },
        { label: t.groupInsights, items: [{ href: `${b}/analytics`, label: t.analytics, icon: 'chart' }, { href: `${b}/notifications`, label: t.notifications, icon: 'bell' }] },
      ],
    };
  if (role === 'student')
    return {
      settings,
      groups: [
        { label: t.groupLearn, items: [{ href: b, label: t.home, icon: 'home' }, { href: `${b}/courses`, label: t.courses, icon: 'book' }, { href: `${b}/prompts`, label: t.prompts, icon: 'info' }, { href: `${b}/assignments`, label: t.assignments, icon: 'task' }, { href: `${b}/exams`, label: t.upcomingExams, icon: 'cal' }] },
        { label: t.groupMe, items: [{ href: `${b}/grades`, label: t.grades, icon: 'grade' }, { href: `${b}/progress`, label: t.progress, icon: 'prog' }, { href: `${b}/bookmarks`, label: t.bookmarks, icon: 'mark' }, { href: `${b}/notifications`, label: t.notifications, icon: 'bell' }] },
      ],
    };
  return {
    settings,
    groups: [
      { label: t.groupPlatform, items: [{ href: b, label: t.overview, icon: 'chart' }, { href: `${b}/users`, label: t.users, icon: 'people' }] },
      { label: t.groupAi, items: [{ href: `${b}/ai-models`, label: t.aiModels, icon: 'spark' }, { href: `${b}/prompts`, label: t.prompts, icon: 'info' }, { href: `${b}/usage`, label: t.aiUsage, icon: 'prog' }] },
      { label: t.groupSecurity, items: [{ href: `${b}/audit`, label: t.audit, icon: 'task' }] },
    ],
  };
}
