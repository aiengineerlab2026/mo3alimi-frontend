import { notFound } from 'next/navigation';
import { z } from 'zod';
import { Page, PageHeader } from '@/components/page-layout';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { authedFetch } from '@/lib/session';

const schema = z.object({ users: z.record(z.string(), z.number()), conversations: z.number() });

export default async function AdminOverview({ params }: PageProps<'/[lang]/admin'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ admin: t }, data] = await Promise.all([getDictionary(lang), authedFetch('/api/v1/admin/overview', schema)]);
  const nf = new Intl.NumberFormat(lang);
  const stats = [
    [t.teachers, data.users.teacher ?? 0],
    [t.students, data.users.student ?? 0],
    [t.admins, data.users.admin ?? 0],
    [t.conversations, data.conversations],
  ] as const;
  return (
    <Page>
      <PageHeader title={t.overview} />
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map(([label, n]) => (
          <div key={label} className="rounded-2xl border border-line p-4">
            <dt className="text-sm text-subtle">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold">{nf.format(n)}</dd>
          </div>
        ))}
      </dl>
    </Page>
  );
}
