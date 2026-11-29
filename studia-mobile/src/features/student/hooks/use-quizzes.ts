// use-quizzes.ts — quiz list/detail + submitting an attempt.
import { cacheKey } from "@/core/data/cache/cache-keys";
import { queryCache, TTL } from "@/core/data/cache/query-cache";
import { withRetry } from "@/core/data/errors/app-error";
import { useMutation } from "@/core/data/repository/use-mutation";
import { useQuery } from "@/core/data/repository/use-query";
import { quizRepository } from "@/features/student/data/quizzes-repository";
import type { QuizAnswer } from "@/features/student/types/student";

export function useQuizzes(classId: string | null) {
  return useQuery(classId ? cacheKey("quizzes", classId) : null, () => quizRepository.listByClass(classId!), {
    ttlMs: TTL.live,
    enabled: !!classId,
  });
}

export function useQuiz(classId: string | null, id: string | null) {
  return useQuery(classId && id ? cacheKey("quiz", classId, id) : null, () => quizRepository.get(classId!, id!), {
    ttlMs: TTL.live,
    enabled: !!classId && !!id,
  });
}

/**
 * Opens (or resumes) the attempt AND loads its questions (readable only once it is open), so the
 * screen goes from the Start button straight to the questions.
 */
export function useStartQuizAttempt(classId: string) {
  return useMutation(
    async (quizId: string) => {
      const started = await quizRepository.startAttempt(quizId);
      if (!started.ok) return started;
      const since = Date.now();
      const quiz = await withRetry(() => quizRepository.get(classId, quizId));
      if (!quiz.ok) return quiz;
      queryCache.set(cacheKey("quiz", classId, quizId), quiz.value, TTL.live);
      // The server's clock kept running while the questions loaded.
      const { attemptId, secondsLeft } = started.value;
      const elapsed = Math.round((Date.now() - since) / 1000);
      return { ok: true as const, value: { attemptId, secondsLeft: secondsLeft === null ? null : Math.max(secondsLeft - elapsed, 0) } };
    },
    { invalidate: () => cacheKey("quizzes", classId) },
  );
}

export function useSubmitQuizAttempt(classId: string, quizId: string) {
  return useMutation((answers: QuizAnswer[]) => quizRepository.submitAttempt(classId, quizId, answers), {
    invalidate: () => [
      cacheKey("quiz", classId, quizId),
      cacheKey("quizzes", classId),
      cacheKey("tasks"),
      cacheKey("planner"),
    ],
  });
}
