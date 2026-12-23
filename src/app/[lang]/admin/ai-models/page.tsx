import { notFound } from 'next/navigation';
import { z } from 'zod';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { authedFetch } from '@/lib/session';
import { ModelCard } from '@/features/admin/ModelCard';
import { VoiceCard } from '@/features/admin/VoiceCard';

const schema = z.object({
  items: z.array(
    z.object({
      key: z.string(),
      displayName: z.string(),
      provider: z.string(),
      modelId: z.string().nullable(),
      status: z.enum(['ready', 'missing_credentials', 'missing_model']),
      active: z.boolean(),
    }),
  ),
});

const voiceSchema = z.object({
  engine: z.enum(['gemini', 'browser']),
  gemini: z.object({ status: z.enum(['ready', 'missing_credentials', 'missing_model']), modelId: z.string().nullable(), voice: z.string() }),
});

export default async function AiModels({ params }: PageProps<'/[lang]/admin/ai-models'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ admin: t }, { items }, voice] = await Promise.all([getDictionary(lang), authedFetch('/api/v1/admin/ai/models', schema), authedFetch('/api/v1/admin/ai/voice', voiceSchema)]);
  return (
    <Page>
      <PageHeader title={t.aiModels}>{t.aiModelsIntro}</PageHeader>
      <div className="grid gap-4 xl:grid-cols-2">
        {items.map((m) => (
          <ModelCard key={m.key} m={m} t={t} />
        ))}
      </div>
      {items.some((m) => m.status !== 'ready') ? <p className="mt-6 rounded-xl bg-field p-4 text-sm text-ink-muted">{t.configHint}</p> : null}
      {items.length === 0 ? <EmptyState title={t.aiModels} body={t.configHint} /> : null}
      <VoiceCard v={voice} t={t} />
    </Page>
  );
}
