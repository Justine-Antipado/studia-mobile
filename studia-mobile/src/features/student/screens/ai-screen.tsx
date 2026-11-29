// ai-screen.tsx — student AI tab: the chat, with the enrolled classes in its dropdown.
import { useMemo } from "react";

import { AiAssistantScreen } from "@/features/shared-screens/screens/ai-assistant-screen";
import { useClasses } from "@/features/student/hooks/use-classes";

export default function StudentAi() {
  const { data } = useClasses();
  const classes = useMemo(
    () => data?.map((c) => ({ value: c.id, label: `${c.code} · ${c.title}`, description: c.teacher })),
    [data],
  );
  return <AiAssistantScreen role="student" classes={classes} />;
}
