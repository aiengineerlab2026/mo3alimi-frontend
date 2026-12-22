import { describe, expect, it } from 'vitest';
import { teacherAssessmentHref, teacherCourseHome, teacherCourseHref, teacherCourseId, teacherSectionHref, teacherSectionId } from './teacher-course-path';

const id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

describe('teacher course path', () => {
  it('reads the course id from a section editor URL', () => {
    expect(teacherCourseId(`/en/teacher/courses/${id}/sections/${id}`)).toBe(id);
    expect(teacherSectionId(`/en/teacher/courses/${id}/sections/${id}`)).toBe(id);
    expect(teacherSectionId(`/en/teacher/courses/${id}`)).toBeUndefined();
    expect(teacherCourseHome(`/en/teacher/courses/${id}/sections/${id}`, id)).toBe(false);
    expect(teacherCourseHome(`/en/teacher/courses/${id}`, id)).toBe(true);
  });

  it('builds a same-locale course home href', () => {
    expect(teacherCourseHref(`/ar/teacher/courses/${id}/sections/${id}`, id)).toBe(`/ar/teacher/courses/${id}`);
    expect(teacherSectionHref(`/ar/teacher/courses/${id}`, id, id)).toBe(`/ar/teacher/courses/${id}/sections/${id}`);
    expect(teacherAssessmentHref(`/en/teacher/courses/${id}`, id, id)).toBe(`/en/teacher/courses/${id}/assessments/${id}`);
  });
});
