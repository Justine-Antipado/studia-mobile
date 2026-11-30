// ai-quiz-screen.tsx — AI Quiz Synthesizer (Multiple Choice only), one page built on the same
// QuizForm as Create Quiz: title, "Post to" (check any number of classes; each gets its own copy),
// the AI fields (which lessons, how many questions), Schedule & rules (opens, late attempts, due,
// time limit), the review of the questions with Remove, then Generate questions right above
// Save draft / Publish. studia-api reads only the lessons of the checked classes, so the quiz never
// goes broader than them.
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

/** What the fields and the Generate button share (they render in two places of the form). */
type GenState = {
  materialIds: string[];
  setMaterialIds: (ids: string[]) => void;
  countText: string;
  setCountText: (v: string) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
  error: string | null;
  setError: (v: string | null) => void;
};

export default function AiQuizScreen() {
  const presetClassId = useRouteId("classId");
  const router = useRouter();
  const toast = useToast();
  const createQuiz = useCreateQuiz();

  const [materialIds, setMaterialIds] = useState<string[]>([]);
  const [countText, setCountText] = useState("5");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const gen: GenState = { materialIds, setMaterialIds, countText, setCountText, loading, setLoading, error, setError };

  return (
    <QuizForm
      mode="create"
      source="ai"
      presetClassId={presetClassId}
      fallback={presetClassId ? { pathname: "/instructor/class-detail", params: { id: presetClassId, tab: "Assessments" } } : "/instructor/home"}
      loading={createQuiz.loading}
      generator={{
        fields: (ctx) => <AiFields ctx={ctx} gen={gen} />,
        action: (ctx) => <AiGenerateButton ctx={ctx} gen={gen} />,
      }}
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

/** Lessons of the checked classes; an id from a class that was unchecked is dropped. */
function useLessons(classIds: string[], materialIds: string[]) {
  const materials = useMaterialsOfClasses(classIds);
  const list = useMemo(() => materials.data ?? [], [materials.data]);
  const validIds = materialIds.filter((id) => list.some((m) => m.id === id));
  return { list, validIds, loading: materials.loading };
}

function AiFields({ ctx, gen }: { ctx: AiGeneratorContext; gen: GenState }) {
  const classes = useInstructorClasses();
  const { list, validIds, loading } = useLessons(ctx.classIds, gen.materialIds);
  const multiClass = ctx.classIds.length > 1;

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

  return (
    <View style={s.wrap}>
      <Text style={TYPE.h2}>AI questions</Text>
      {ctx.classIds.length > 0 ? (
        <ClassMultiPicker
          label="Lessons (optional)"
          placeholder={loading ? "Loading lessons…" : "All lessons in the checked classes"}
          caption="Pick the files or links the quiz is about. Leave empty to cover all of them."
          emptyText="The checked classes have no lessons yet. Add a file or video link in the Materials tab."
          options={materialOptions}
          value={validIds}
          onChange={(ids) => { gen.setMaterialIds(ids); gen.setError(null); }}
        />
      ) : (
        <Text style={TYPE.muted}>Check a class in Post to first. The questions come only from its lessons.</Text>
      )}
      <FormField
        label="Number of questions"
        value={gen.countText}
        onChangeText={(v) => gen.setCountText(v.replace(/\D/g, "").slice(0, 2))}
        keyboardType="number-pad"
        maxLength={2}
        helper={`1 to ${MAX_QUESTIONS} multiple-choice questions`}
      />
    </View>
  );
}

function AiGenerateButton({ ctx, gen }: { ctx: AiGeneratorContext; gen: GenState }) {
  const classes = useInstructorClasses();
  const { list, validIds, loading: lessonsLoading } = useLessons(ctx.classIds, gen.materialIds);

  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const generate = async () => {
    if (ctx.classIds.length === 0) return gen.setError("Check at least one class in Post to. The questions come from its lessons.");
    if (!lessonsLoading && list.length === 0) {
      return gen.setError("The checked classes have no lessons yet. Add a file or video link in the Materials tab first.");
    }
    const count = Number(gen.countText);
    if (!Number.isInteger(count) || count < 1 || count > MAX_QUESTIONS) {
      return gen.setError(`Number of questions must be a whole number from 1 to ${MAX_QUESTIONS}.`);
    }
    gen.setError(null);
    gen.setLoading(true);
    try {
      const questions = await generateQuiz({ classIds: ctx.classIds, materialIds: validIds, count });
      if (!alive.current) return;
      const picked = list.filter((m) => validIds.includes(m.id));
      const first = classes.data?.find((c) => c.id === ctx.classIds[0]);
      ctx.onGenerated(questions, `AI Quiz: ${picked.length === 1 ? picked[0]!.title : first?.title ?? "Lessons"}`);
    } catch (e) {
      if (alive.current) gen.setError(e instanceof Error ? e.message : "Couldn't generate the quiz. Check your connection and try again.");
    } finally {
      if (alive.current) gen.setLoading(false);
    }
  };

  return (
    <View style={s.wrap}>
      <ActionButton
        label={ctx.hasQuestions ? "Regenerate" : "Generate questions"}
        icon="sparkles-outline"
        variant={ctx.hasQuestions ? "secondary" : "primary"}
        loading={gen.loading}
        onPress={generate}
      />
      {gen.error ? <Text style={[TYPE.body, s.error]}>{gen.error}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: SPACE.md },
  error: { color: TONES.red.strong },
});
