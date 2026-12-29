import 'server-only';
import { getCatalog } from './server';
import { courseImageSrc } from './types';

/** Signed-in home: the catalog's first page (the backend decides what the caller may see) as home-panel cards. */
export async function getHomeCourses() {
  const catalog = await getCatalog({});
  return catalog.items.map((c) => ({ id: c.id, title: c.title, description: c.description, grade: c.grade, lessonCount: c.lessonCount, lessons: c.lessons, teacher: c.owner.displayName, banner: courseImageSrc(c, 'banner') }));
}
