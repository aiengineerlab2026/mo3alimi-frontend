import { describe, expect, it } from 'vitest';
import { teacherAssessmentHref, teacherCourseHome, teacherCourseHref, teacherCourseId, teacherLessonHref, teacherLessonId } from './teacher-course-path';

const id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

describe('teacher course path', () => {
  it('reads the course id from a lesson editor URL', () => {
    expect(teacherCourseId(`/en/teacher/courses/${id}/lessons/${id}`)).toBe(id);
    expect(teacherLessonId(`/en/teacher/courses/${id}/lessons/${id}`)).toBe(id);
    expect(teacherLessonId(`/en/teacher/courses/${id}`)).toBeUndefined();
    expect(teacherCourseHome(`/en/teacher/courses/${id}/lessons/${id}`, id)).toBe(false);
    expect(teacherCourseHome(`/en/teacher/courses/${id}`, id)).toBe(true);
  });

  it('builds a same-locale course home href', () => {
    expect(teacherCourseHref(`/ar/teacher/courses/${id}/lessons/${id}`, id)).toBe(`/ar/teacher/courses/${id}`);
    expect(teacherLessonHref(`/ar/teacher/courses/${id}`, id, id)).toBe(`/ar/teacher/courses/${id}/lessons/${id}`);
    expect(teacherAssessmentHref(`/en/teacher/courses/${id}`, id, id)).toBe(`/en/teacher/courses/${id}/assessments/${id}`);
  });
});
