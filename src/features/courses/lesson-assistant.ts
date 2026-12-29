import { z } from 'zod';
import { bff } from './client-api';
import { diagramFocusSchema, PART_TYPES } from './types';

const questions = z.object({ instruction: z.string(), count: z.number().int(), types: z.array(z.enum(['free_text', 'multiple_choice', 'matching'])) });
/** What the lesson assistant read from the teacher's message: one action (already checked by the server) or a reply. */
export const assistantSchema = z.object({
  kind: z.enum(['add_part', 'edit_lesson', 'edit_part', 'create_exam', 'add_exam_questions', 'answer', 'chat', 'ask']),
  reply: z.string(),
  lesson: z.object({ title: z.string().optional(), description: z.string().optional() }).nullable().default(null),
  edit: z
    .object({
      index: z.number().int(),
      changes: z.object({
        type: z.enum(PART_TYPES).optional(),
        title: z.string().optional(),
        content: z.string().optional(),
        question: z.string().optional(),
        attachmentRequired: z.boolean().optional(),
        diagramFocus: diagramFocusSchema.nullable().optional(),
        material: z.enum(['diagram', 'visual']).nullable().optional(),
      }),
    })
    .nullable()
    .default(null),
  part: z.object({ description: z.string(), type: z.enum(PART_TYPES), after: z.number().int().nullable(), visual: z.object({ documentId: z.uuid(), unit: z.number().int() }).nullable(), attachmentRequired: z.boolean() }).nullable(),
  exam: z.object({ title: z.string(), description: z.string(), totalMarks: z.number().int(), questions: questions.nullable() }).nullable(),
  questions: questions.extend({ examId: z.uuid() }).nullable(),
});
export type AssistantAction = z.output<typeof assistantSchema>;
export type AssistantMessage = { role: 'user' | 'assistant'; content: string };

export const askLessonAssistant = (lessonId: string, messages: AssistantMessage[], examId?: string | null, selectedPart?: number | null) =>
  bff(`/lessons/${lessonId}/assistant`, assistantSchema, { method: 'POST', body: { messages: messages.slice(-12).map((m) => ({ role: m.role, content: m.content.slice(0, 4000) })), examId: examId ?? null, selectedPart: selectedPart ?? null } });

const created = z.object({ id: z.uuid() });
/** Creates the lesson's exam and starts the AI writing its questions (the exam page shows them as they arrive). */
export async function createLessonExam(courseId: string, lessonId: string, exam: NonNullable<AssistantAction['exam']>) {
  const e = await bff('/exams', created, { method: 'POST', body: { title: exam.title, description: exam.description, totalMarks: exam.totalMarks, courseId, lessonId } });
  if (exam.questions) await bff(`/exams/${e.id}/generate`, z.unknown(), { method: 'POST', body: { instruction: exam.questions.instruction, count: exam.questions.count, types: exam.questions.types } });
  return e.id;
}
export const writeExamQuestions = (q: NonNullable<AssistantAction['questions']>) => bff(`/exams/${q.examId}/generate`, z.unknown(), { method: 'POST', body: { instruction: q.instruction, count: q.count, types: q.types } });
