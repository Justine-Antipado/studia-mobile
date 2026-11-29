// class-detail-screen.tsx — tabs: Stream · Materials · Assessments · People (docs/ROUTE-MAP.md).
// The gear opens class-settings (details, class code, archive/delete).
import { Pressable, StyleSheet, Text } from "react-native";

import { ListState, PageTitle, HorizontalChipBar } from "@/shared/components/ui";
import { Icon } from "@/shared/components/ui/icon";
import { Screen } from "@/shared/components/ui/screen";
import { C } from "@/shared/constants/studia-colors";
import { HIT_SLOP, TYPE, BUTTON } from "@/shared/constants/tokens";
import { useRouteEnum, useRouteId } from "@/core/logic/route-params";
import { useSafeBack } from "@/shared/hooks/use-safe-back";
import { useSafeRouter } from "@/shared/hooks/use-safe-router";
import { AssessmentsTab } from "@/features/instructor/components/class-detail/assessments-tab";
import { MaterialsTab } from "@/features/instructor/components/class-detail/materials-tab";
import { PeopleTab } from "@/features/instructor/components/class-detail/people-tab";
import { StreamTab } from "@/features/instructor/components/class-detail/stream-tab";
import { useInstructorClass } from "@/features/instructor/hooks/use-classes";

const TABS = ["Stream", "Materials", "Assessments", "People"] as const;
type Tab = (typeof TABS)[number];

export default function InstructorClassDetailScreen() {
  const id = useRouteId();
  const router = useSafeRouter();
  const goBack = useSafeBack("/instructor/classes");
  const { data: cls, loading, error, refetch } = useInstructorClass(id);
  // In the URL, so opening a material or a student and coming back keeps the same tab.
  const [tab, setTab] = useRouteEnum<Tab>("tab", TABS, "Stream");

  return (
    <Screen role="instructor" scope="instructor/class-detail">
      <PageTitle
        title={cls ? `${cls.code} · ${cls.section}` : "Class"}
        subtitle={cls?.room ? `Room ${cls.room}` : undefined}
        onBack={goBack}
        trailing={
          cls ? (
            <Pressable
              onPress={() => router.push({ pathname: "/instructor/class-settings", params: { id: cls.id } })}
              hitSlop={HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel="Class settings"
              style={s.gear}
            >
              <Icon name="settings-outline" size="md" color={C.primaryDark} />
            </Pressable>
          ) : null
        }
      />

      <ListState
        loading={loading}
        error={error}
        empty={!loading && !cls}
        onRetry={refetch}
        emptyIcon="school-outline"
        emptyTitle="Class not found"
        emptyMessage="This class may have been archived or removed."
      >
        {cls ? (
          <>
            {cls.description ? <Text style={TYPE.muted}>{cls.description}</Text> : null}
            <HorizontalChipBar items={TABS} value={tab} onChange={setTab} label="Sections" />
            {tab === "Stream" && <StreamTab classId={cls.id} />}
            {tab === "Materials" && <MaterialsTab classId={cls.id} />}
            {tab === "Assessments" && <AssessmentsTab classId={cls.id} />}
            {tab === "People" && <PeopleTab classId={cls.id} />}
          </>
        ) : null}
      </ListState>

    </Screen>
  );
}

const s = StyleSheet.create({
  gear: {
    width: BUTTON.icon,
    height: BUTTON.icon,
    borderRadius: BUTTON.icon / 2,
    backgroundColor: C.lavenderSoft,
    alignItems: "center",
    justifyContent: "center",
  },
});
