// app/instructor/_layout.tsx — instructor group.
// A Stack with the tab bar group as its base screen; every sub page is pushed on top of it.
// Why not one Tabs navigator with href: null children: navigating to those hidden routes fell
// back to the first tab (the URL flashed /instructor/grading, then snapped back to /home).
// Expo's recommended pattern is tabs nested in an outer stack, which also gives a real back stack.
//
//   instructor/_layout.tsx        <- this Stack
//   instructor/(tabs)/_layout.tsx <- Tabs: home, classes, assessments, ai
//   instructor/account.tsx, notifications.tsx, class-detail.tsx, ...  <- sub pages (Stack screens)
//
// account and notifications moved out of the tab bar: the header's avatar and bell (app-header.tsx)
// open them as pushed sub pages from anywhere, not just from a dedicated tab.
//
// The (tabs) group adds no URL segment, so every existing router.push("/instructor/...") still
// works. Transitions come from core/config/transitions.ts and are routed through
// useScreenAnimation so the OS "reduce motion" setting turns them off (docs/ROUTE-MAP.md).
import { Stack } from "expo-router";

import { MODAL_SHEET, STACK_SUBPAGE, useScreenAnimation } from "@/core/config/transitions";
import { ErrorBoundary } from "@/shared/components/ui/error-boundary";
import { RoleGate } from "@/shared/components/ui/role-gate";
import { singularScreenId } from "@/core/logic/screen-id";

/** Create / upload / synthesize flows come up from the bottom; everything else slides in. */
const MODAL_ROUTES = [
  "create-class",
  "post-announcement",
  "upload-material",
  "create-assignment",
  "edit-assignment",
  "create-quiz",
  "edit-quiz",
  "ai-quiz",
] as const;

const SUBPAGE_ROUTES = [
  "account",
  "notifications",
  "account-personal",
  "account-password",
  "account-privacy",
  "account-about",
  "account-photo",
  "analytics",
  "class-detail",
  "class-settings",
  "announcement-detail",
  "material-detail",
  "assignment-detail",
  "student-detail",
  "quiz-detail",
  "grading",
  "grade-submission",
  "grade-assignment",
  "file-viewer",
] as const;

export default function InstructorLayout() {
  const subpage = useScreenAnimation(STACK_SUBPAGE);
  const modal = useScreenAnimation(MODAL_SHEET);
  const tabs = useScreenAnimation({ animation: "none" } as const);

  return (
    <RoleGate role="instructor">
      <ErrorBoundary scope="instructor-group">
        <Stack screenOptions={subpage}>
          <Stack.Screen name="(tabs)" options={tabs} />
          {SUBPAGE_ROUTES.map((name) => (
            <Stack.Screen key={name} name={name} options={subpage} dangerouslySingular={singularScreenId} />
          ))}
          {MODAL_ROUTES.map((name) => (
            <Stack.Screen key={name} name={name} options={modal} dangerouslySingular={singularScreenId} />
          ))}
        </Stack>
      </ErrorBoundary>
    </RoleGate>
  );
}
