import { notFound } from 'next/navigation';
import { z } from 'zod';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { authedFetch } from '@/lib/session';

const schema = z.object({
  items: z.array(z.object({ id: z.string(), actor: z.string().nullable(), action: z.string(), targetType: z.string().nullable(), targetId: z.string().nullable(), createdAt: z.string() })),
});

export default async function Audit({ params }: PageProps<'/[lang]/admin/audit'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ admin: t }, { items }] = await Promise.all([getDictionary(lang), authedFetch('/api/v1/admin/audit-logs?limit=100', schema)]);
  const df = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'medium' });
  return (
    <Page>
      <PageHeader title={t.audit} />
      {items.length === 0 ? (
        <EmptyState title={t.noAudit} body="" />
      ) : (
        <div className="rounded-2xl border border-line">
          <Table>
            <TableHeader className="bg-field">
              <TableRow>
                {[t.when, t.actor, t.action, t.target].map((h) => (
                  <TableHead key={h} className="text-subtle">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="whitespace-nowrap">{df.format(new Date(e.createdAt))}</TableCell>
                  <TableCell dir="ltr">{e.actor ?? '—'}</TableCell>
                  <TableCell className="font-mono" dir="ltr">{e.action}</TableCell>
                  <TableCell className="font-mono text-xs" dir="ltr">{e.targetType ? `${e.targetType}:${e.targetId ?? ''}` : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Page>
  );
}
