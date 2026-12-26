import { isLocale } from '@/i18n/config';

const COURSE = /\/teacher\/courses\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i;
const LESSON = /\/teacher\/courses\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/lessons\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i;

export function teacherCourseId(path: string): string | undefined {
  return COURSE.exec(path)?.[1]?.toLowerCase();
}

export function teacherLessonId(path: string): string | undefined {
  return LESSON.exec(path)?.[1]?.toLowerCase();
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

export function teacherLessonHref(path: string, courseId: string, lessonId: string): string {
  return `/${teacherLang(path)}/teacher/courses/${courseId}/lessons/${lessonId}`;
}

export function teacherAssessmentHref(path: string, courseId: string, assessmentId: string): string {
  return `/${teacherLang(path)}/teacher/courses/${courseId}/assessments/${assessmentId}`;
}
