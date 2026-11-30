// ai-quiz-screen.tsx — AI Quiz Synthesizer: Multiple Choice only. The questions come only from the
// chosen class's lessons (studia-api reads them); the topic is an optional focus inside them.
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton, Badge, Card, CustomDropdown, FormField, PageTitle, useToast, type DropdownOption } from "@/shared/components/ui";
import { TONES } from "@/shared/constants/studia-colors";
import { Screen } from "@/shared/components/ui/screen";
import { FONT, SPACE, TYPE } from "@/shared/constants/tokens";
import { useRouteId } from "@/core/logic/route-params";
import { useUnsavedGuard } from "@/shared/hooks/use-unsaved-guard";
import { useInstructorClasses } from "@/features/instructor/hooks/use-classes";
import { useCreateQuiz } from "@/features/instructor/hooks/use-quizzes";
import { generateQuiz } from "@/features/instructor/logic/ai-quiz-generator";
import { OPTION_LABELS } from "@/features/instructor/logic/quiz-validation";
import type { QuizQuestion } from "@/features/instructor/types/instructor";

const MAX_QUESTIONS = 30;

export default function AiQuizScreen() {
  const toast = useToast();
  const presetClassId = useRouteId("classId");
  const classes = useInstructorClasses();
  const createQuiz = useCreateQuiz();
  const classOptions = useMemo<DropdownOption<string>[]>(
    () => (classes.data ?? []).map((c) => ({ value: c.id, label: `${c.code} · ${c.section}`, description: c.title })),
    [classes.data],
  );

  const [topic, setTopic] = useState("");
  const [classId, setClassId] = useState<string | null>(presetClassId);
  const [countText, setCountText] = useState("5");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { goBack, forceBack, discardDialog } = useUnsavedGuard(
    presetClassId ? { pathname: "/instructor/class-detail", params: { id: presetClassId, tab: "Assessments" } } : "/instructor/home",
    topic.trim().length > 0 || questions.length > 0,
    "Discard this quiz?",
    "The generated questions have not been saved.",
  );

  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  // Questions belong to the class whose lessons they came from, so a new class starts over.
  const changeClass = (next: string) => {
    if (next === classId) return;
    setClassId(next);
    setQuestions([]);
    setError(null);
  };

  const generate = async () => {
    if (!classId) return setError("Choose a class first. The questions come from its lessons.");
    const count = Number(countText);
    if (!Number.isInteger(count) || count < 1 || count > MAX_QUESTIONS) {
      return setError(`Number of questions must be a whole number from 1 to ${MAX_QUESTIONS}.`);
    }
    setError(null);
    setLoading(true);
    try {
      const result = await generateQuiz({ classId, topic: topic.trim(), count });
      if (alive.current) setQuestions(result);
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : "Couldn't generate the quiz. Check your connection and try again.");
    } finally {
      if (alive.current) setLoading(false);
    }
  };

  const save = async (publish: boolean) => {
    const cls = classes.data?.find((c) => c.id === classId);
    const title = `AI Quiz: ${topic.trim() || cls?.title || "Lessons"}`;
    const result = await createQuiz.run({
      draft: { title, classId, questions, source: "ai" },
      publish,
    });
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    toast.show(publish ? "Quiz published" : "Draft saved", { tone: "green" });
    forceBack(); // saved, so nothing to discard: skip the unsaved-changes guard
  };

  return (
    <Screen role="instructor" scope="instructor/ai-quiz">
      <PageTitle title="AI Quiz" subtitle="Generate questions from your class's lessons, review them, then save." onBack={goBack} />

      <CustomDropdown
        label="Class"
        placeholder="Choose a class"
        options={classOptions}
        value={classId ?? ""}
        onChange={changeClass}
        helper="Questions come only from this class's lessons."
      />

      <FormField
        label="Topic (optional)"
        value={topic}
        onChangeText={setTopic}
        placeholder="e.g. Network security basics"
        maxLength={80}
        helper="Narrows the quiz to part of the lessons. Leave blank to cover all of them."
      />

      <FormField
        label="Number of questions"
        value={countText}
        onChangeText={(v) => setCountText(v.replace(/\D/g, "").slice(0, 2))}
        keyboardType="number-pad"
        maxLength={2}
        helper={`1 to ${MAX_QUESTIONS} questions`}
      />

      <ActionButton label={questions.length ? "Regenerate" : "Generate quiz"} icon="sparkles-outline" loading={loading} onPress={generate} />
      {error ? <Text style={[TYPE.body, s.error]}>{error}</Text> : null}

      {questions.length > 0 ? (
        <>
          <Text style={TYPE.h2}>Review ({questions.length})</Text>
          {questions.map((q, i) => (
            <Card key={q.id}>
              <View style={{ gap: SPACE.sm }}>
                <Text style={TYPE.bodyStrong}>{i + 1}. {q.text}</Text>
                {(q.options ?? []).map((o, k) => (
                  <View key={k} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm }}>
                    <Text style={[TYPE.body, k === q.correctIndex && s.correct]}>
                      {OPTION_LABELS[k]}. {o}
                    </Text>
                    {k === q.correctIndex ? <Badge label="Correct" tone="green" /> : null}
                  </View>
                ))}
                <ActionButton label="Remove" icon="trash-outline" variant="danger" onPress={() => setQuestions((qs) => qs.filter((x) => x.id !== q.id))} />
              </View>
            </Card>
          ))}
          <View style={{ flexDirection: "row", gap: SPACE.md }}>
            <View style={{ flex: 1 }}>
              <ActionButton label="Save draft" variant="secondary" loading={createQuiz.loading} onPress={() => save(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton label="Publish" loading={createQuiz.loading} onPress={() => save(true)} />
            </View>
          </View>
        </>
      ) : null}
      {discardDialog}
    </Screen>
  );
}

const s = StyleSheet.create({
  error: { color: TONES.red.strong },
  correct: { color: TONES.green.strong, fontFamily: FONT.semibold },
});
