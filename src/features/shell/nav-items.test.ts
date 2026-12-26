import { describe, expect, it } from 'vitest';
import type { Dictionary } from '@/i18n/get-dictionary';
import { navFor } from './nav-items';

const t = {
  createCourse: 'Create course',
  home: 'Home',
  courses: 'Courses',
  students: 'Students',
  exams: 'Exams',
  questionBank: 'Bank',
  grading: 'Grading',
  analytics: 'Analytics',
  notifications: 'Notes',
  assignments: 'Assignments',
  upcomingExams: 'Upcoming',
  grades: 'Grades',
  progress: 'Progress',
  bookmarks: 'Bookmarks',
  overview: 'Overview',
  users: 'Users',
  aiModels: 'Models',
  aiUsage: 'Usage',
  audit: 'Audit',
  groupTeach: 'Teach',
  groupAssess: 'Assess',
  groupInsights: 'Insights',
  groupLearn: 'Learn',
  groupMe: 'You',
  groupPlatform: 'Platform',
  groupAi: 'AI',
  groupSecurity: 'Security',
  prompts: 'Prompts',
  settings: 'Settings',
} as Dictionary['nav'];

describe('navFor', () => {
  it('adds a settings link for every authenticated role', () => {
    for (const role of ['teacher', 'student', 'admin'] as const) {
      expect(navFor(role, 'en', t).settings.href).toBe(`/en/${role}/settings`);
    }
  });

  it('adds a prompts link for every authenticated role', () => {
    for (const role of ['teacher', 'student', 'admin'] as const) {
      const hrefs = navFor(role, 'en', t).groups.flatMap((g) => g.items.map((i) => i.href));
      expect(hrefs).toContain(`/${'en'}/${role}/prompts`);
    }
  });

  it('gives organizations their teachers and courses (the library is their Explore); teachers a My organizations link', () => {
    const organization = navFor('organization', 'en', t).groups.flatMap((g) => g.items.map((i) => i.href));
    expect(organization).toEqual(expect.arrayContaining(['/en/organization', '/en/teacher/courses', '/en/explore']));
    expect(organization).not.toContain('/en/explore?library=1');
    expect(navFor('teacher', 'en', t).groups.flatMap((g) => g.items.map((i) => i.href))).toContain('/en/organizations');
    expect(navFor('student', 'en', t).groups.flatMap((g) => g.items.map((i) => i.href))).not.toContain('/en/organizations');
  });
});
