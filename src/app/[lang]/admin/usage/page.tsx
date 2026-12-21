import { notFound } from 'next/navigation';
import { z } from 'zod';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { authedFetch } from '@/lib/session';

const schema = z.object({
  pricingConfigured: z.boolean(),
  byModel: z.array(z.object({ modelKey: z.string(), feature: z.string(), requests: z.number(), errors: z.number(), inputTokens: z.number(), outputTokens: z.number(), costUsd: z.string().nullable() })),
  recentErrors: z.array(z.object({ id: z.string(), modelKey: z.string(), feature: z.string(), errorCode: z.string().nullable(), createdAt: z.string() })),
});

export default async function Usage({ params }: PageProps<'/[lang]/admin/usage'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ admin: t }, data] = await Promise.all([getDictionary(lang), authedFetch('/api/v1/admin/ai/usage', schema)]);
  const nf = new Intl.NumberFormat(lang);
  const usd = new Intl.NumberFormat(lang, { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
  const df = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <Page>
      <PageHeader title={t.usage}>{data.pricingConfigured ? null : t.pricingOff}</PageHeader>
      {data.byModel.length === 0 ? (
        <EmptyState title={t.noUsage} body="" />
      ) : (
        <div className="rounded-2xl border border-line">
          <Table>
            <TableHeader className="bg-field">
              <TableRow>
                {[t.modelId, t.feature, t.requests, t.errors, t.tokensIn, t.tokensOut, t.cost].map((h) => (
                  <TableHead key={h} className="text-subtle">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.byModel.map((r) => (
                <TableRow key={r.modelKey + r.feature}>
                  <TableCell dir="ltr">{r.modelKey}</TableCell>
                  <TableCell>{r.feature}</TableCell>
                  <TableCell>{nf.format(r.requests)}</TableCell>
                  <TableCell>{nf.format(r.errors)}</TableCell>
                  <TableCell>{nf.format(r.inputTokens)}</TableCell>
                  <TableCell>{nf.format(r.outputTokens)}</TableCell>
                  <TableCell>{r.costUsd ? usd.format(Number(r.costUsd)) : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <h2 className="mt-8 mb-3 font-semibold">{t.recentErrors}</h2>
      {data.recentErrors.length === 0 ? (
        <p className="text-sm text-subtle">—</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {data.recentErrors.map((e) => (
            <li key={e.id} className="flex gap-3">
              <span className="text-subtle">{df.format(new Date(e.createdAt))}</span>
              <span dir="ltr">{e.modelKey}</span>
              <span className="font-mono">{e.errorCode}</span>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
