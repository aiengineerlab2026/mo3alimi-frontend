import { z } from 'zod';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { authedFetch } from '@/lib/session';
import { PromptCard } from './PromptCard';

const schema = z.object({
  items: z.array(
    z.object({
      id: z.enum(['section-storyline', 'section-system', 'section-user', 'section-grounding-none', 'section-grounding-refs', 'section-review', 'tutor-system', 'section-diagram-regenerate', 'section-flow-assist', 'section-story-assist']),
      kind: z.enum(['system', 'user']),
      body: z.string(),
    }),
  ),
});

export async function PromptsPage({ lang }: { lang: Locale }) {
  const [{ prompts: t }, { items }] = await Promise.all([getDictionary(lang), authedFetch('/api/v1/prompts', schema)]);
  const titles = {
    'section-storyline': t.sectionStoryline,
    'section-system': t.sectionSystem,
    'section-user': t.sectionUser,
    'section-grounding-none': t.sectionGroundingNone,
    'section-grounding-refs': t.sectionGroundingRefs,
    'section-review': t.sectionReview,
    'tutor-system': t.tutorSystem,
    'section-diagram-regenerate': t.sectionDiagramRegenerate,
    'section-flow-assist': t.sectionFlowAssist,
    'section-story-assist': t.sectionStoryAssist,
  } as const;
  return (
    <Page>
      <PageHeader title={t.title}>{t.intro}</PageHeader>
      {items.length === 0 ? (
        <EmptyState title={t.empty} body={t.emptyBody} />
      ) : (
        <ol className="grid gap-4">
          {items.map((item) => (
            <PromptCard
              key={item.id}
              id={item.id}
              title={titles[item.id]}
              kindLabel={item.kind === 'system' ? t.kindSystem : t.kindUser}
              body={item.body}
              deleteLabel={t.delete}
              confirmDelete={t.confirmDelete}
            />
          ))}
        </ol>
      )}
    </Page>
  );
}
