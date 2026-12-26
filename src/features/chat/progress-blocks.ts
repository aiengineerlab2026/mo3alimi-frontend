import { z } from 'zod';

const FENCE = /```progress[^\S\n]*\n([\s\S]*?)```/g;
const OPEN_TAIL = /```progress[\s\S]*$/; // a block still streaming in

const progressSchema = z.object({
  learner: z.string().trim().min(1).max(80).optional(),
  course: z.string().trim().min(1).max(160),
  percent: z.number().min(0).max(100),
  done: z.number().int().min(0).max(100_000),
  total: z.number().int().min(0).max(100_000),
});
export type ProgressBlock = z.output<typeof progressSchema>;

/**
 * Splits the tutor's ```progress blocks out of its reply. Model output is untrusted: a block is kept only when it
 * parses and validates; anything else (bad JSON, out-of-range numbers, a half-streamed block) is dropped from view.
 */
export function splitProgress(content: string): { text: string; charts: ProgressBlock[] } {
  const charts: ProgressBlock[] = [];
  const text = content
    .replace(FENCE, (_, body: string) => {
      try {
        const r = progressSchema.safeParse(JSON.parse(body));
        if (r.success) charts.push(r.data);
      } catch {
        // not JSON: drop it
      }
      return '';
    })
    .replace(OPEN_TAIL, '')
    .trim();
  return { text, charts };
}
