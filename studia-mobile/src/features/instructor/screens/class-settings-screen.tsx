// class-settings-screen.tsx — the class's details (name, description, section, room, subject) and
// its class code, which the instructor can share. Archive and Delete live in the ⋮ menu.
// Opened from the gear on class-detail.
import { useState } from "react";
import { Share, Text, View } from "react-native";

import {
  ActionButton,
  ActionMenu,
  Card,
  ConfirmDialog,
  FormField,
  ListState,
  PageTitle,
  SectionHeader,
  SelectField,
  useToast,
} from "@/shared/components/ui";
import type { SelectOption } from "@/shared/components/ui/select-field";
import { Screen } from "@/shared/components/ui/screen";
import { SPACE, TYPE } from "@/shared/constants/tokens";
import { useRouteId } from "@/core/logic/route-params";
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import { useUnsavedGuard } from "@/shared/hooks/use-unsaved-guard";
import { useArchiveClass, useDeleteClass, useInstructorClass, useUpdateClass } from "@/features/instructor/hooks/use-classes";
import {
  CLASS_PROGRAMS,
  CLASS_SECTIONS,
  CLASS_YEARS,
  composeClassSection,
  splitClassSection,
  validateClassCode,
  validateClassDescription,
  validateClassRoom,
  validateClassTitle,
} from "@/features/instructor/logic/validators";
import type { InstructorClass } from "@/features/instructor/types/instructor";

const PROGRAM_OPTIONS: SelectOption<string>[] = CLASS_PROGRAMS.map((p) => ({ value: p, label: p }));
const YEAR_OPTIONS: SelectOption<string>[] = CLASS_YEARS.map((y) => ({ value: y, label: `Year ${y}` }));
const SECTION_OPTIONS: SelectOption<string>[] = CLASS_SECTIONS.map((x) => ({ value: x, label: `Section ${x}` }));

export default function ClassSettingsScreen() {
  const id = useRouteId();
  const { data: cls, loading, error, refetch } = useInstructorClass(id);
  const fallback = id ? ({ pathname: "/instructor/class-detail", params: { id } } as const) : "/instructor/classes";

  return (
    <Screen role="instructor" scope="instructor/class-settings">
      <ListState
        loading={loading}
        error={error}
        empty={!loading && !cls}
        onRetry={refetch}
        emptyIcon="school-outline"
        emptyTitle="Class not found"
        emptyMessage="This class may have been archived or removed."
      >
        {cls ? <SettingsForm key={cls.id} cls={cls} fallback={fallback} /> : null}
      </ListState>
    </Screen>
  );
}

function SettingsForm({ cls, fallback }: { cls: InstructorClass; fallback: Parameters<typeof useUnsavedGuard>[0] }) {
  const router = useSafeRouter();
  const toast = useToast();
  const update = useUpdateClass(cls.id);
  const archive = useArchiveClass(cls.id);
  const remove = useDeleteClass();

  const parts = splitClassSection(cls.section) ?? { program: CLASS_PROGRAMS[0], year: CLASS_YEARS[0], section: CLASS_SECTIONS[0] };
  const [title, setTitle] = useState(cls.title);
  const [description, setDescription] = useState(cls.description ?? "");
  const [program, setProgram] = useState<string>(parts.program);
  const [year, setYear] = useState<string>(parts.year);
  const [section, setSection] = useState<string>(parts.section);
  const [room, setRoom] = useState(cls.room ?? "");
  const [code, setCode] = useState(cls.code);
  const [errors, setErrors] = useState<{ title?: string | null; description?: string | null; room?: string | null; code?: string | null }>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const dirty =
    title !== cls.title ||
    description !== (cls.description ?? "") ||
    composeClassSection(program, year, section) !== cls.section ||
    room !== (cls.room ?? "") ||
    code !== cls.code;

  const { goBack, forceBack, discardDialog } = useUnsavedGuard(fallback, dirty, "Discard your changes?", "Your changes to the class have not been saved.");

  const save = async () => {
    const next = {
      title: validateClassTitle(title),
      description: validateClassDescription(description),
      room: validateClassRoom(room),
      code: validateClassCode(code),
    };
    setErrors(next);
    if (next.title || next.description || next.room || next.code) return;
    const result = await update.run({ title, code, section: composeClassSection(program, year, section), description, room });
    if (!result.ok) {
      toast.show(result.error.message, { tone: "red" });
      return;
    }
    toast.show("Class updated", { tone: "green" });
    forceBack();
  };

  const shareCode = async () => {
    try {
      await Share.share({ message: `Join "${cls.title}" on Studia. Class code: ${cls.joinCode}` });
    } catch {
      toast.show("Couldn't open the share sheet.", { tone: "red" });
    }
  };

  const toggleArchive = async () => {
    const result = await archive.run(!cls.archived);
    if (result.ok) {
      toast.show(cls.archived ? "Class unarchived" : "Class archived", { tone: "green" });
      // Back to the Classes list: an archived class is no longer in it, so staying here would
      // leave the instructor on a page they cannot get back to (Archived view on that list).
      router.replace("/instructor/classes");
    } else {
      toast.show(result.error.message, { tone: "red" });
    }
  };

  const confirmDeleteClass = async () => {
    const result = await remove.run(cls.id);
    setConfirmDelete(false);
    if (result.ok) {
      toast.show("Class deleted", { tone: "green", icon: "trash-outline" });
      router.replace("/instructor/classes");
    } else {
      toast.show(result.error.message, { tone: "red" });
    }
  };

  return (
    <View style={{ gap: SPACE.lg }}>
      <PageTitle
        title="Class settings"
        onBack={goBack}
        trailing={
          <ActionMenu
            title="Class"
            items={[
              { label: cls.archived ? "Unarchive class" : "Archive class", icon: "archive-outline", onPress: toggleArchive },
              { label: "Delete class", icon: "trash-outline", danger: true, onPress: () => setConfirmDelete(true) },
            ]}
          />
        }
      />

      <SectionHeader title="Class details" />
      <FormField
        label="Class name"
        value={title}
        onChangeText={(v) => { setTitle(v); setErrors((e) => ({ ...e, title: null })); }}
        maxLength={80}
        error={errors.title}
      />
      <FormField
        label="Description (optional)"
        value={description}
        onChangeText={(v) => { setDescription(v); setErrors((e) => ({ ...e, description: null })); }}
        placeholder="What is this class about? Students see this."
        multiline
        maxLength={500}
        error={errors.description}
      />
      <SelectField label="Program" value={program} options={PROGRAM_OPTIONS} onChange={setProgram} />
      <SelectField label="Year level" value={year} options={YEAR_OPTIONS} onChange={setYear} />
      <SelectField label="Section" value={section} options={SECTION_OPTIONS} onChange={setSection} />
      <FormField
        label="Room (optional)"
        value={room}
        onChangeText={(v) => { setRoom(v); setErrors((e) => ({ ...e, room: null })); }}
        placeholder="e.g. Room 204"
        maxLength={40}
        error={errors.room}
      />
      <FormField
        label="Subject code"
        value={code}
        onChangeText={(v) => { setCode(v.toUpperCase()); setErrors((e) => ({ ...e, code: null })); }}
        autoCapitalize="characters"
        maxLength={15}
        error={errors.code}
      />

      <ActionButton label="Save" icon="checkmark" loading={update.loading} onPress={save} disabled={!dirty} />

      <SectionHeader title="Class code" />
      <Card>
        <Text style={TYPE.muted}>Students enter this code to join the class.</Text>
        <Text style={[TYPE.h1, { marginTop: SPACE.xs, letterSpacing: 4 }]} selectable accessibilityLabel={`Class code ${cls.joinCode.split("").join(" ")}`}>
          {cls.joinCode}
        </Text>
      </Card>
      <ActionButton label="Share class code" icon="share-social-outline" variant="secondary" onPress={shareCode} />

      {discardDialog}
      <ConfirmDialog
        visible={confirmDelete}
        title={`Delete ${cls.code}?`}
        message="This permanently deletes the class along with its announcements, materials, assignments, and quizzes, and removes all enrolled students. This cannot be undone."
        confirmLabel="Delete"
        icon="trash-outline"
        busy={remove.loading}
        onConfirm={confirmDeleteClass}
        onCancel={() => setConfirmDelete(false)}
      />
    </View>
  );
}
