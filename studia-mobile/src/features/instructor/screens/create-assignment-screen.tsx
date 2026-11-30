// create-assignment-screen.tsx — modal: the shared AssignmentForm in "create" mode. It can post to
// several classes at once; each class gets its own copy (own submissions and grades).
import { useRouter } from "expo-router";

import { useToast } from "@/shared/components/ui";
import { useRouteId } from "@/core/logic/route-params";
import { AssignmentForm } from "@/features/instructor/components/assignment-form";
import { useCreateAssignmentInClasses } from "@/features/instructor/hooks/use-assignments";

export default function CreateAssignmentScreen() {
  const classId = useRouteId("classId");
  const router = useRouter();
  const toast = useToast();
  const create = useCreateAssignmentInClasses();
  const fallback = classId ? { pathname: "/instructor/class-detail" as const, params: { id: classId } } : "/instructor/classes";

  return (
    <AssignmentForm
      mode="create"
      submitLabel="Create assignment"
      discardTitle="Discard this assignment?"
      fallback={fallback}
      presetClassId={classId}
      loading={create.loading}
      onSubmit={async (draft, classIds) => {
        const result = await create.run({ classIds, draft });
        if (!result.ok) return { ok: false, message: result.error.message };
        const count = result.value.length;
        toast.show(count > 1 ? `Assignment posted to ${count} classes` : "Assignment created", { tone: "green" });
        // Back to the class the instructor came from, or the first chosen one.
        const target = classId && classIds.includes(classId) ? classId : result.value[0]!.classId;
        router.replace({ pathname: "/instructor/class-detail", params: { id: target, tab: "Assessments" } });
        return { ok: true };
      }}
    />
  );
}
