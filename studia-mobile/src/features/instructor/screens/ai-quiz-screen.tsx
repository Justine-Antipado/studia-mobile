// ai-quiz-screen.tsx — AI Quiz Synthesizer (Multiple Choice only), one page built on the same
// QuizForm as Create Quiz: title, "Post to" (check any number of classes; each gets its own copy),
// the AI panel (which lessons, how many questions, Generate), Schedule & rules (opens, late attempts,
// due, time limit), then a review of the questions with Remove, and Save draft / Publish.
// studia-api reads only the lessons of the checked classes, so the quiz never goes broader than them.
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton, FormField, useToast, type DropdownOption } from "@/shared/components/ui";
import { TONES } from "@/shared/constants/studia-colors";
import { SPACE, TYPE } from "@/shared/constants/tokens";
import { useRouteId } from "@/core/logic/route-params";
import { ClassMultiPicker } from "@/features/instructor/components/class-multi-picker";
import { QuizForm, type AiGeneratorContext } from "@/features/instructor/components/quiz-form";
import { useInstructorClasses } from "@/features/instructor/hooks/use-classes";
import { useMaterialsOfClasses } from "@/features/instructor/hooks/use-materials";
import { useCreateQuiz } from "@/features/instructor/hooks/use-quizzes";
import { generateQuiz } from "@/features/instructor/logic/ai-quiz-generator";
import type { Material } from "@/features/instructor/types/instructor";

const MAX_QUESTIONS = 30;

const KIND_LABEL: Record<Material["kind"], string> = { video: "Video link", pdf: "Document", slide: "Slides" };

export default function AiQuizScreen() {
  const presetClassId = useRouteId("classId");
  const router = useRouter();
  const toast = useToast();
  const createQuiz = useCreateQuiz();

  return (
    <QuizForm
      mode="create"
      source="ai"
      presetClassId={presetClassId}
      fallback={presetClassId ? { pathname: "/instructor/class-detail", params: { id: presetClassId, tab: "Assessments" } } : "/instructor/home"}
      loading={createQuiz.loading}
      generator={(ctx) => <AiGenerator {...ctx} />}
      onSubmit={async (draft, publish) => {
        const result = await createQuiz.run({ draft, publish });
        if (!result.ok) return { ok: false, message: result.error.message };
        const count = 1 + (draft.extraClasses?.length ?? 0);
        const where = count > 1 ? ` to ${count} classes` : "";
        toast.show(publish ? `"${result.value.title}" published${where}` : `Draft saved${where}`, { tone: "green" });
        router.replace({ pathname: "/instructor/quiz-detail", params: { id: result.value.id } });
        return { ok: true };
      }}
    />
  );
}

function AiGenerator({ classIds, hasQuestions, onGenerated }: AiGeneratorContext) {
  const classes = useInstructorClasses();
  const materials = useMaterialsOfClasses(classIds);
  const [materialIds, setMaterialIds] = useState<string[]>([]);
  const [countText, setCountText] = useState("5");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const list = useMemo(() => materials.data ?? [], [materials.data]);
  const multiClass = classIds.length > 1;
  const materialOptions = useMemo<DropdownOption<string>[]>(() => {
    const classCode = (id: string) => {
      const c = classes.data?.find((x) => x.id === id);
      return c ? `${c.code} · ${c.section}` : "";
    };
    return list.map((m) => {
      const state = m.processing === "processing" ? " · still processing" : m.processing === "failed" ? " · couldn't be read" : "";
      return {
        value: m.id,
        label: m.title,
        description: `${multiClass ? `${classCode(m.classId)} · ` : ""}${KIND_LABEL[m.kind]}${state}`,
      };
    });
  }, [list, classes.data, multiClass]);

  // A lesson of a class that was unchecked can't be used any more; only these are shown and sent.
  const validIds = materialIds.filter((id) => list.some((m) => m.id === id));

  const generate = async () => {
    if (classIds.length === 0) return setError("Check at least one class in Post to. The questions come from its lessons.");
    if (!materials.loading && list.length === 0) {
      return setError("The checked classes have no lessons yet. Add a file or video link in the Materials tab first.");
    }
    const count = Number(countText);
    if (!Number.isInteger(count) || count < 1 || count > MAX_QUESTIONS) {
      return setError(`Number of questions must be a whole number from 1 to ${MAX_QUESTIONS}.`);
    }
    setError(null);
    setLoading(true);
    try {
      const questions = await generateQuiz({ classIds, materialIds: validIds, count });
      if (!alive.current) return;
      const picked = list.filter((m) => validIds.includes(m.id));
      const first = classes.data?.find((c) => c.id === classIds[0]);
      onGenerated(questions, `AI Quiz: ${picked.length === 1 ? picked[0]!.title : first?.title ?? "Lessons"}`);
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : "Couldn't generate the quiz. Check your connection and try again.");
    } finally {
      if (alive.current) setLoading(false);
    }
  };

  return (
    <View style={s.wrap}>
      <Text style={TYPE.h2}>AI questions</Text>
      {classIds.length > 0 ? (
        <ClassMultiPicker
          label="Lessons (optional)"
          placeholder={materials.loading ? "Loading lessons…" : "All lessons in the checked classes"}
          caption="Pick the files or links the quiz is about. Leave empty to cover all of them."
          emptyText="The checked classes have no lessons yet. Add a file or video link in the Materials tab."
          options={materialOptions}
          value={validIds}
          onChange={(ids) => { setMaterialIds(ids); setError(null); }}
        />
      ) : (
        <Text style={TYPE.muted}>Check a class in Post to first. The questions come only from its lessons.</Text>
      )}
      <FormField
        label="Number of questions"
        value={countText}
        onChangeText={(v) => setCountText(v.replace(/\D/g, "").slice(0, 2))}
        keyboardType="number-pad"
        maxLength={2}
        helper={`1 to ${MAX_QUESTIONS} multiple-choice questions`}
      />
      <ActionButton
        label={hasQuestions ? "Regenerate" : "Generate questions"}
        icon="sparkles-outline"
        variant={hasQuestions ? "secondary" : "primary"}
        loading={loading}
        onPress={generate}
      />
      {error ? <Text style={[TYPE.body, s.error]}>{error}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: SPACE.md },
  error: { color: TONES.red.strong },
});
