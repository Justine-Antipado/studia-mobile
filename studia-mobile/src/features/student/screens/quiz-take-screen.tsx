// quiz-take-screen.tsx — modal: a Start screen first, then timer, progress and the questions; instant
// rationale on the result screen. Before the opening time it only says when the quiz opens.
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";

import { ActionButton, Card, ConfirmDialog, EmptyState, ListState, PageTitle, ProgressBar, formatDateTime, useToast } from "@/shared/components/ui";
import { Screen } from "@/shared/components/ui/screen";
import { SPACE, TYPE } from "@/shared/constants/tokens";
import { useRouteIds } from "@/core/logic/route-params";
import { useForceBack, useSafeBack } from "@/shared/hooks/use-safe-back";
import { QuizQuestionCard } from "@/features/student/components/quiz-question-card";
import { useQuiz, useStartQuizAttempt, useSubmitQuizAttempt } from "@/features/student/hooks/use-quizzes";
import type { Quiz, QuizAnswer } from "@/features/student/types/student";

// The countdown is the server's, not this device's. `start_quiz` (migration 033) stamps started_at
// from the database clock and returns the seconds left, so reopening the screen -- or the whole app --
// resumes the same clock, and submit_quiz measures the limit against the same row. It is called only
// when the student taps Start, and the questions are not readable before that (migration 049).

/** Longest delay setTimeout accepts. */
const MAX_DELAY = 2_147_483_647;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function StartCard({ quiz, loading, onStart }: { quiz: Quiz; loading: boolean; onStart: () => void }) {
  return (
    <View style={{ gap: SPACE.lg }}>
      <Card>
        <View style={{ gap: SPACE.xs }}>
          <Text style={TYPE.h3}>{quiz.inProgress ? "You already started this quiz" : "Ready when you are"}</Text>
          <Text style={TYPE.body}>
            {plural(quiz.questionCount, "question")}
            {quiz.totalPoints ? ` · ${plural(quiz.totalPoints, "point")}` : ""}
          </Text>
          <Text style={TYPE.body}>{quiz.timeLimitMin ? `Time limit: ${plural(quiz.timeLimitMin, "minute")}` : "No time limit"}</Text>
          {quiz.dueAt ? <Text style={TYPE.body}>{`Due ${formatDateTime(new Date(quiz.dueAt))}`}</Text> : null}
          <Text style={[TYPE.muted, { marginTop: SPACE.sm }]}>
            {quiz.inProgress
              ? quiz.timeLimitMin
                ? "The timer has kept running since you started."
                : "Pick up where you left off. Answers that were not submitted are not saved."
              : quiz.timeLimitMin
                ? "The timer starts when you tap Start and keeps running even if you leave."
                : "The questions appear when you tap Start."}
          </Text>
        </View>
      </Card>
      <ActionButton label={quiz.inProgress ? "Resume quiz" : "Start quiz"} icon="play" loading={loading} onPress={onStart} />
    </View>
  );
}

export default function StudentQuizTake() {
  const { classId, quizId } = useRouteIds("classId", "quizId");
  const router = useRouter();
  const toast = useToast();
  const { data: latest, loading, error, refetch } = useQuiz(classId, quizId);
  const startAttempt = useStartQuizAttempt(classId ?? "");
  const submitAttempt = useSubmitQuizAttempt(classId ?? "", quizId ?? "");

  // Live updates refetch the quiz while it is open. From the first answer on, the paper stops
  // changing under the student (an edit or a passing deadline would swap or hide the questions).
  const [frozen, setFrozen] = useState<typeof latest>(undefined);
  const quiz = frozen && frozen.id === quizId ? frozen : latest;

  const [answers, setAnswers] = useState<Record<string, string | number | null>>({});
  /** Set by Start: which quiz was started on this visit. */
  const [startedId, setStartedId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);

  const started = !!quiz && startedId === quiz.id;
  const ready = started && quiz.questions.length > 0;

  const start = async () => {
    if (!quiz) return;
    const res = await startAttempt.run(quiz.id);
    if (res.ok) {
      setSecondsLeft(res.value.secondsLeft);
      setStartedId(quiz.id);
    } else {
      // No attempts left, not open, closed, or offline.
      toast.show(res.error.message, { tone: "red" });
      refetch();
    }
  };

  // Waiting on the "not open yet" message: reload once the opening time arrives.
  const opensAt = latest?.notYetOpen ? latest.opensAt : null;
  useEffect(() => {
    if (!opensAt) return;
    const wait = Math.max(new Date(opensAt).getTime() - Date.now(), 0) + 1000;
    const timer = setTimeout(refetch, Math.min(wait, MAX_DELAY));
    return () => clearTimeout(timer);
  }, [opensAt, refetch]);

  const answeredCount = Object.values(answers).filter((v) => v !== null && v !== "").length;

  // `submitting` blocks a second submit while one is in flight and after one succeeded (the screen
  // re-renders before router.replace lands). `autoSubmitted` lets time-up submit only once: if that
  // try fails (offline), the student taps Submit instead of the timer retrying in a loop.
  const submitting = useRef(false);
  const autoSubmitted = useRef(false);
  const runSubmit = submitAttempt.run;

  const submit = useCallback(async () => {
    if (!quiz || submitting.current) return;
    submitting.current = true;
    const list: QuizAnswer[] = quiz.questions.map((q) => ({ questionId: q.id, response: answers[q.id] ?? null }));
    const result = await runSubmit(list);
    if (result.ok) {
      router.replace({ pathname: "/student/quiz-result", params: { classId, quizId, attemptId: result.value.id } });
    } else {
      submitting.current = false;
      toast.show(result.error.message, { tone: "red" });
    }
  }, [quiz, answers, runSubmit, router, classId, quizId, toast]);

  useEffect(() => {
    if (secondsLeft === null) return;
    if (secondsLeft <= 0) {
      // Time ran out while away: wait for the questions, so the submit lists every one of them.
      if (ready && !autoSubmitted.current) {
        autoSubmitted.current = true;
        void submit();
      }
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => (s ?? 1) - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft, ready, submit]);

  const dirty = answeredCount > 0 && !latest?.attempt;
  const fallback = classId ? { pathname: "/student/course-detail" as const, params: { id: classId } } : "/student/courses";
  const goBack = useSafeBack(fallback, { blocked: dirty, onBlocked: () => setConfirmExit(true) });
  const forceBack = useForceBack(fallback);

  useEffect(() => {
    if (latest?.attempt) {
      router.replace({ pathname: "/student/quiz-result", params: { classId, quizId, attemptId: latest.attempt.id } });
    }
  }, [latest?.attempt, router, classId, quizId]);

  const body = () => {
    if (!quiz) return null;
    if (quiz.closed && !quiz.attempt) {
      return (
        <EmptyState
          icon="lock-closed-outline"
          title="This quiz is closed"
          message="The deadline has passed and it no longer accepts submissions. Ask your instructor if you need more time."
        />
      );
    }
    if (quiz.notYetOpen && !quiz.inProgress && !started && quiz.opensAt) {
      return (
        <EmptyState
          icon="time-outline"
          title="This quiz is not open yet"
          message={`It opens on ${formatDateTime(new Date(quiz.opensAt))}. Come back then to start.`}
        />
      );
    }
    // Start loads the questions before it marks the quiz started, so there is no in-between screen.
    if (!ready) return <StartCard quiz={quiz} loading={startAttempt.loading} onStart={start} />;
    return (
      <View style={{ gap: SPACE.lg }}>
        <ProgressBar value={answeredCount / quiz.questions.length} label={`${answeredCount}/${quiz.questions.length} answered`} />
        {quiz.questions.map((q, i) => (
          <QuizQuestionCard
            key={q.id}
            index={i}
            question={q}
            value={answers[q.id] ?? null}
            onChange={(response) => {
              setFrozen(quiz);
              setAnswers((a) => ({ ...a, [q.id]: response }));
            }}
            mode="take"
          />
        ))}
        <ActionButton label="Submit quiz" icon="checkmark-done-outline" loading={submitAttempt.loading} onPress={submit} />
        <Text style={[TYPE.caption, { textAlign: "center" }]}>Submitting locks your answers — review before you tap Submit.</Text>
      </View>
    );
  };

  return (
    <Screen role="student" scope="student/quiz-take">
      <PageTitle
        title={quiz?.title ?? "Quiz"}
        subtitle={secondsLeft !== null ? `${Math.floor(secondsLeft / 60)}:${(secondsLeft % 60).toString().padStart(2, "0")} left` : undefined}
        onBack={goBack}
      />
      <ListState loading={loading} error={error} empty={!loading && !quiz} onRetry={refetch} emptyIcon="help-circle-outline" emptyTitle="Quiz not found">
        {body()}
      </ListState>

      <ConfirmDialog
        visible={confirmExit}
        title="Leave this quiz?"
        message={
          quiz?.timeLimitMin
            ? "Your answers will not be saved, and the timer keeps running. You can resume while there is time left."
            : "Your answers will not be saved. You can come back and finish before the deadline."
        }
        confirmLabel="Leave"
        onConfirm={() => {
          setConfirmExit(false);
          forceBack();
        }}
        onCancel={() => setConfirmExit(false)}
      />
    </Screen>
  );
}
