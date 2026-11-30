// ai-quiz-generator.ts — AI quiz synthesizer. The questions are written by studia-api
// (api/ai/quiz), which holds the AI key and reads the chosen class's lessons; the questions come
// only from those lessons. The app only reviews and saves them. Multiple Choice only.
import { z } from "zod";

import { callAi } from "@/core/data/supabase/ai-api";
import type { QuizQuestion } from "@/features/instructor/types/instructor";
import { newId } from "@/shared/utils/id";

/** `classIds`: every class the quiz goes to (the instructor teaches all). `materialIds`: lessons of
 * those classes to draw from; empty covers all of their lessons. */
export type GenerateParams = { classIds: string[]; materialIds: string[]; count: number };

const Reply = z.object({
  questions: z.array(
    z.object({
      text: z.string(),
      options: z.array(z.string()).length(4),
      correctIndex: z.number().int().min(0).max(3),
    }),
  ),
});

/** Rejects with an Error whose message is safe to show to the instructor. */
export async function generateQuiz({ classIds, materialIds, count }: GenerateParams): Promise<QuizQuestion[]> {
  const [classId, ...rest] = classIds;
  if (!classId) throw new Error("Choose at least one class.");
  const res = await callAi("quiz", { classId, classIds: rest, materialIds, count }, Reply);
  if (!res.ok) throw new Error(res.error.message);
  return res.value.questions.map((q) => ({
    id: newId("q"),
    type: "multiple_choice" as const,
    text: q.text,
    options: q.options,
    correctIndex: q.correctIndex,
    correctAnswer: null,
    points: 1,
  }));
}
