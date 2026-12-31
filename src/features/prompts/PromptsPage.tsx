import { z } from 'zod';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { authedFetch } from '@/lib/session';
import { DeleteAllPrompts, PromptCard } from './PromptCard';

const schema = z.object({
  items: z.array(
    z.object({
      id: z.enum(['lesson-storyline', 'lesson-system', 'lesson-user', 'lesson-grounding-none', 'lesson-grounding-refs', 'lesson-review', 'tutor-system', 'lesson-diagram-regenerate', 'lesson-flow-assist', 'lesson-story-assist']),
      kind: z.enum(['system', 'user']),
      body: z.string(),
    }),
  ),
});

export async function PromptsPage({ lang }: { lang: Locale }) {
  const [{ prompts: t }, { items }] = await Promise.all([getDictionary(lang), authedFetch('/api/v1/prompts', schema)]);
  const titles = {
    'lesson-storyline': t.lessonStoryline,
    'lesson-system': t.lessonSystem,
    'lesson-user': t.lessonUser,
    'lesson-grounding-none': t.lessonGroundingNone,
    'lesson-grounding-refs': t.lessonGroundingRefs,
    'lesson-review': t.lessonReview,
    'tutor-system': t.tutorSystem,
    'lesson-diagram-regenerate': t.lessonDiagramRegenerate,
    'lesson-flow-assist': t.lessonFlowAssist,
    'lesson-story-assist': t.lessonStoryAssist,
  } as const;
  return (
    <Page>
      <PageHeader title={t.title}>{t.intro}</PageHeader>
      {items.length === 0 ? (
        <EmptyState title={t.empty} body={t.emptyBody} />
      ) : (
        <div className="flex flex-col gap-4">
        <DeleteAllPrompts label={t.deleteAll} confirmText={t.confirmDeleteAll} />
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
        </div>
      )}
    </Page>
  );
}
