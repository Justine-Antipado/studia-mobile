// quiz-form.tsx — the ONE form for creating and editing a manual quiz: title, class(es), schedule &
// rules (opening, due, late policy, closing time, time limit) and the questions. A new quiz can be
// posted to several classes at once, with one shared schedule or one per class.
// When students have already taken the quiz the questions are locked (shown read-only) and only
// the title and schedule can change, mirroring the repository rule.
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { Href } from "expo-router";

import {
  ActionButton,
  Card,
  ConfirmDialog,
  DateTimeField,
  FormField,
  PageTitle,
  SelectField,
  useToast,
  type DropdownOption,
} from "@/shared/components/ui";
import { Screen } from "@/shared/components/ui/screen";
import { TONES } from "@/shared/constants/studia-colors";
import { SPACE, TYPE } from "@/shared/constants/tokens";
import { useForceBack, useSafeBack } from "@/shared/hooks/use-safe-back";
import { ClassMultiPicker } from "@/features/instructor/components/class-multi-picker";
import { QuestionEditor } from "@/features/instructor/components/question-editor";
import { QuestionPreview } from "@/features/instructor/components/question-preview";
import { useInstructorClasses } from "@/features/instructor/hooks/use-classes";
import {
  defaultSchedule,
  parseTimeLimit,
  suggestedClose,
  suggestedOpen,
  validateOpening,
  validateSchedule,
} from "@/features/instructor/logic/quiz-schedule";
import { blankQuestion } from "@/features/instructor/logic/quiz-validation";
import type { Quiz, QuizDraft, QuizQuestion, QuizStatus } from "@/features/instructor/types/instructor";

export type QuizFormInitial = {
  title: string;
  classId: string | null;
  questions: QuizQuestion[];
  opensAt: string | null;
  dueAt: string | null;
  allowLate: boolean;
  closesAt: string | null;
  timeLimitMin: number | null;
  status: QuizStatus;
  attemptCount: number;
};

const LATE_OPTIONS = [
  { value: "blocked", label: "Not allowed", description: "The quiz closes at the due date." },
  { value: "allowed", label: "Allowed until it closes", description: "Late attempts are tagged Late until the closing time." },
] as const;

const OPENING_OPTIONS = [
  { value: "now", label: "As soon as it is published", description: "Students can start right away." },
  { value: "scheduled", label: "At a set date and time", description: "Students see it but can't start before then." },
] as const;

const DATES_OPTIONS = [
  { value: "same", label: "Same for all classes" },
  { value: "each", label: "Different for each class" },
] as const;

/** The dates one class gets; `closes` stays null until the instructor picks it. */
type Dates = { opens: Date; due: Date; closes: Date | null };

function ScheduleDates({
  value,
  onChange,
  showOpens,
  showCloses,
  future,
}: {
  value: Dates;
  onChange: (patch: Partial<Dates>) => void;
  showOpens: boolean;
  showCloses: boolean;
  /** Creating: the pickers refuse days in the past. */
  future: boolean;
}) {
  const minimumDate = future ? new Date() : undefined;
  return (
    <>
      {showOpens ? (
        <DateTimeField label="Opens" value={value.opens} onChange={(opens) => onChange({ opens })} minimumDate={minimumDate} />
      ) : null}
      <DateTimeField label="Due" value={value.due} onChange={(due) => onChange({ due })} minimumDate={minimumDate} />
      {showCloses ? (
        <DateTimeField
          label="Closes at"
          value={value.closes ?? suggestedClose(value.due)}
          onChange={(closes) => onChange({ closes })}
          helper="After this time the quiz no longer accepts any attempt."
        />
      ) : null}
    </>
  );
}

type Result = { ok: true } | { ok: false; message: string };

export type AiGeneratorContext = {
  /** The classes checked in "Post to"; the AI reads their lessons. */
  classIds: string[];
  hasQuestions: boolean;
  /** Replaces the questions; the title is filled in only if the instructor left it empty. */
  onGenerated: (questions: QuizQuestion[], suggestedTitle: string) => void;
};

export function QuizForm({
  mode,
  initial,
  presetClassId,
  fallback,
  onSubmit,
  loading,
  source = "manual",
  generator,
}: {
  mode: "create" | "edit";
  initial?: QuizFormInitial;
  presetClassId?: string | null;
  fallback: Href;
  onSubmit: (draft: QuizDraft, publish: boolean) => Promise<Result>;
  loading: boolean;
  /** "ai" when the questions came from the AI synthesizer. */
  source?: Quiz["source"];
  /**
   * AI mode: `fields` (lessons, count) sit under "Post to"; `action` (the Generate button) sits just
   * above Save draft / Publish. Both read the checked classes.
   */
  generator?: { fields: (ctx: AiGeneratorContext) => ReactNode; action: (ctx: AiGeneratorContext) => ReactNode };
}) {
  const toast = useToast();
  const classes = useInstructorClasses();
  const base = useMemo(() => defaultSchedule(), []);
  // Sections of the subject the instructor came from are listed first.
  const classOptions = useMemo<DropdownOption<string>[]>(() => {
    const list = classes.data ?? [];
    const subject = list.find((c) => c.id === presetClassId)?.code;
    return [...list]
      .sort(
        (a, b) =>
          Number(b.code === subject) - Number(a.code === subject) ||
          a.code.localeCompare(b.code) ||
          a.section.localeCompare(b.section),
      )
      .map((c) => ({ value: c.id, label: `${c.code} · ${c.section}`, description: c.title }));
  }, [classes.data, presetClassId]);

  const [title, setTitle] = useState(initial?.title ?? "");
  const [classIds, setClassIds] = useState<string[]>(() => {
    const first = initial?.classId ?? presetClassId;
    return first ? [first] : [];
  });
  const [questions, setQuestions] = useState<QuizQuestion[]>(() => initial?.questions ?? (source === "ai" ? [] : [blankQuestion()]));
  const [opening, setOpening] = useState<"now" | "scheduled">(initial?.opensAt ? "scheduled" : "now");
  const [dates, setDates] = useState<Dates>(() => ({
    opens: initial?.opensAt ? new Date(initial.opensAt) : suggestedOpen(),
    due: new Date(initial?.dueAt ?? base.dueAt!),
    closes: initial?.closesAt ? new Date(initial.closesAt) : null,
  }));
  const [datesMode, setDatesMode] = useState<"same" | "each">("same");
  // Only what was changed for a class; everything else follows the shared dates.
  const [overrides, setOverrides] = useState<Record<string, Partial<Dates>>>({});
  const [late, setLate] = useState<"allowed" | "blocked">(initial?.allowLate ? "allowed" : "blocked");
  const [limit, setLimit] = useState(initial?.timeLimitMin ? String(initial.timeLimitMin) : "");
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busyKind, setBusyKind] = useState<"draft" | "publish" | null>(null);

  const locked = (initial?.attemptCount ?? 0) > 0;
  const touch = () => setDirty(true);
  const forceBack = useForceBack(fallback);

  const goBack = useSafeBack(fallback, {
    blocked: dirty,
    onBlocked: () => setConfirmDiscard(true),
  });

  const change = useCallback((id: string, patch: Partial<QuizQuestion>) => {
    setQuestions((qs) => qs.map((q) => (q.id === id ? { ...q, ...patch } : q)));
    setDirty(true);
  }, []);
  const remove = useCallback((id: string) => {
    setQuestions((qs) => qs.filter((q) => q.id !== id));
    setDirty(true);
  }, []);

  const perClass = classIds.length > 1 && datesMode === "each";
  const datesFor = (id: string): Dates => (perClass ? { ...dates, ...overrides[id] } : dates);
  const classLabel = (id: string) => classOptions.find((o) => o.value === id)?.label ?? "Class";

  const submit = async (publish: boolean) => {
    if (source === "ai" && questions.length === 0) return setError("Generate the questions first.");
    const parsed = parseTimeLimit(limit);
    if (!parsed.ok) return setError(parsed.error);
    const scheduleOf = (d: Dates) => ({
      opensAt: opening === "scheduled" ? d.opens.toISOString() : null,
      dueAt: d.due.toISOString(),
      allowLate: late === "allowed",
      closesAt: late === "allowed" ? (d.closes ?? suggestedClose(d.due)).toISOString() : null,
      timeLimitMin: parsed.value,
    });
    const targets = classIds.map((id) => ({ classId: id, schedule: scheduleOf(datesFor(id)) }));
    const rule = mode === "edit" && initial?.status === "published" ? "edit" : "create";
    for (const t of targets) {
      const scheduleError = validateOpening(t.schedule) ?? (publish ? validateSchedule(t.schedule, rule) : null);
      if (scheduleError) return setError(perClass ? `${classLabel(t.classId)}: ${scheduleError}` : scheduleError);
    }
    setError(null);
    setBusyKind(publish ? "publish" : "draft");
    const [main, ...extraClasses] = targets;
    const result = await onSubmit(
      {
        title,
        classId: main?.classId ?? null,
        questions,
        source,
        schedule: main?.schedule ?? scheduleOf(dates),
        extraClasses,
      },
      publish,
    );
    setBusyKind(null);
    if (!result.ok) {
      setError(result.message);
      toast.show(result.message, { tone: "red" });
    }
  };

  const published = initial?.status === "published";

  const generatorCtx: AiGeneratorContext = {
    classIds,
    hasQuestions: questions.length > 0,
    onGenerated: (qs, suggestedTitle) => {
      setQuestions(qs);
      setTitle((t) => t.trim() || suggestedTitle.slice(0, 80));
      setError(null);
      touch();
    },
  };

  return (
    <Screen role="instructor" scope={source === "ai" ? "instructor/ai-quiz" : `instructor/${mode}-quiz`}>
      <PageTitle
        title={mode === "edit" ? "Edit Quiz" : source === "ai" ? "AI Quiz" : "Create Quiz"}
        subtitle={source === "ai" ? "Questions come only from the lessons of the checked classes." : "Multiple choice, identification or essay."}
        onBack={goBack}
      />

      <FormField label="Quiz title" value={title} onChangeText={(v) => { setTitle(v); touch(); }} placeholder="e.g. Quiz 3: Risk Management" maxLength={80} />

      {/* F4: a dropdown, so the form stays the same height with 3 classes or 30. */}
      {mode === "create" ? (
        <ClassMultiPicker
          label="Post to"
          options={classOptions}
          value={classIds}
          onChange={(ids) => {
            setClassIds(ids);
            touch();
          }}
        />
      ) : null}

      {generator?.fields(generatorCtx)}

      <Text style={TYPE.h2}>Schedule & rules</Text>
      <SelectField
        label="Opens for students"
        value={opening}
        options={OPENING_OPTIONS}
        onChange={(v) => { setOpening(v); touch(); }}
      />
      <SelectField
        label="Late attempts"
        value={late}
        options={LATE_OPTIONS}
        onChange={(v) => { setLate(v); touch(); }}
      />
      {classIds.length > 1 ? (
        <SelectField
          label="Dates"
          value={datesMode}
          options={DATES_OPTIONS}
          onChange={(v) => { setDatesMode(v); touch(); }}
        />
      ) : null}
      {perClass ? (
        classIds.map((id) => (
          <Card key={id}>
            <View style={{ gap: SPACE.md }}>
              <Text style={TYPE.h3}>{classLabel(id)}</Text>
              <ScheduleDates
                value={datesFor(id)}
                onChange={(patch) => { setOverrides((o) => ({ ...o, [id]: { ...o[id], ...patch } })); touch(); }}
                showOpens={opening === "scheduled"}
                showCloses={late === "allowed"}
                future={mode === "create"}
              />
            </View>
          </Card>
        ))
      ) : (
        <ScheduleDates
          value={dates}
          onChange={(patch) => { setDates((d) => ({ ...d, ...patch })); touch(); }}
          showOpens={opening === "scheduled"}
          showCloses={late === "allowed"}
          future={mode === "create"}
        />
      )}
      <FormField
        label="Time limit (minutes, optional)"
        value={limit}
        onChangeText={(v) => { setLimit(v.replace(/\D/g, "")); touch(); }}
        keyboardType="number-pad"
        maxLength={3}
        placeholder="No limit"
      />

      {locked ? (
        <Card>
          <Text style={TYPE.bodyStrong}>Questions are locked</Text>
          <Text style={TYPE.muted}>
            {`${initial?.attemptCount} student${initial?.attemptCount === 1 ? " has" : "s have"} already taken this quiz. Changing questions would invalidate their scores, so only the title and schedule can be edited.`}
          </Text>
          <Text style={[TYPE.caption, { marginTop: SPACE.xs }]}>{`${questions.length} question${questions.length === 1 ? "" : "s"}`}</Text>
        </Card>
      ) : source === "ai" ? (
        // AI questions are reviewed, not typed: the same card as the quiz detail screen, with Remove.
        questions.length > 0 ? (
          <>
            <Text style={TYPE.h2}>Review ({questions.length})</Text>
            {questions.map((q, i) => (
              <QuestionPreview
                key={q.id}
                index={i}
                question={q}
                footer={<ActionButton label="Remove" icon="trash-outline" variant="danger" onPress={() => remove(q.id)} />}
              />
            ))}
          </>
        ) : null
      ) : (
        <>
          {questions.map((q, i) => (
            <QuestionEditor key={q.id} index={i} question={q} canRemove={questions.length > 1} onChange={change} onRemove={remove} />
          ))}
          <ActionButton
            label="Add question"
            icon="add"
            variant="secondary"
            onPress={() => { setQuestions((qs) => [...qs, blankQuestion()]); touch(); }}
          />
        </>
      )}

      {generator?.action(generatorCtx)}

      {error ? <Text style={[TYPE.body, s.error]}>{error}</Text> : null}

      {/* AI mode: nothing to save until questions were generated, so the buttons appear after. */}
      {source === "ai" && questions.length === 0 ? null : published ? (
        <ActionButton label="Save changes" icon="checkmark" loading={loading && busyKind === "publish"} onPress={() => submit(true)} />
      ) : (
        <View style={{ flexDirection: "row", gap: SPACE.md }}>
          <View style={{ flex: 1 }}>
            <ActionButton label="Save draft" variant="secondary" loading={loading && busyKind === "draft"} onPress={() => submit(false)} />
          </View>
          <View style={{ flex: 1 }}>
            <ActionButton label="Publish" loading={loading && busyKind === "publish"} onPress={() => submit(true)} />
          </View>
        </View>
      )}

      <ConfirmDialog
        visible={confirmDiscard}
        title="Discard your changes?"
        message="Your changes have not been saved."
        confirmLabel="Discard"
        onConfirm={() => { setConfirmDiscard(false); forceBack(); }}
        onCancel={() => setConfirmDiscard(false)}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  error: { color: TONES.red.strong },
});
