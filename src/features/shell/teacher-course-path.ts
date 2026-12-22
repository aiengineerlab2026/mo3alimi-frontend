import { isLocale } from '@/i18n/config';

const COURSE = /\/teacher\/courses\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i;
const SECTION = /\/teacher\/courses\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/sections\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i;

export function teacherCourseId(path: string): string | undefined {
  return COURSE.exec(path)?.[1]?.toLowerCase();
}

export function teacherSectionId(path: string): string | undefined {
  return SECTION.exec(path)?.[1]?.toLowerCase();
}

export function teacherCourseHome(path: string, courseId: string): boolean {
  return new RegExp(`/teacher/courses/${courseId}/?$`, 'i').test(path);
}

function teacherLang(path: string): string {
  const lang = path.split('/').filter(Boolean)[0] ?? '';
  return isLocale(lang) ? lang : 'en';
}

export function teacherCourseHref(path: string, courseId: string): string {
  return `/${teacherLang(path)}/teacher/courses/${courseId}`;
}

export function teacherSectionHref(path: string, courseId: string, sectionId: string): string {
  return `/${teacherLang(path)}/teacher/courses/${courseId}/sections/${sectionId}`;
}

export function teacherAssessmentHref(path: string, courseId: string, assessmentId: string): string {
  return `/${teacherLang(path)}/teacher/courses/${courseId}/assessments/${assessmentId}`;
}
