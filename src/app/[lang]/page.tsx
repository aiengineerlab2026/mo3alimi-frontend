import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { courseImageSrc } from '@/features/courses/types';
import { PublicHome, searchCourses } from '@/features/public/PublicHome';
import { isLocale } from '@/i18n/config';
import { apiFetch } from '@/lib/api/server';
import { getUser, homeFor } from '@/lib/session';

const publicCatalog = z.object({
  items: z.array(z.object({ id: z.uuid(), title: z.string(), description: z.string(), grade: z.string().catch(''), lessonCount: z.number(), logoAt: z.string().nullable(), bannerAt: z.string().nullable(), logoUrl: z.url({ protocol: /^https$/ }).nullable().catch(null), bannerUrl: z.url({ protocol: /^https$/ }).nullable().catch(null), teacher: z.string() })),
});

export default async function Landing({ params, searchParams }: PageProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const user = await getUser().catch(() => null); // backend down: still show the public home
  if (user) redirect(user.mustChangePassword ? `/${lang}/change-password` : homeFor(lang, user.role));
  const catalog = await apiFetch('/api/v1/public/catalog', publicCatalog).catch(() => ({ items: [] }));
  const { q, courses: found } = searchCourses(catalog.items, (await searchParams).q);
  const courses = found
    .map((c) => ({ id: c.id, title: c.title, description: c.description, grade: c.grade, lessonCount: c.lessonCount, teacher: c.teacher, banner: courseImageSrc(c, 'banner', true) }));
  return <PublicHome lang={lang} courses={courses} q={q} />;
}
