// ai-screen.tsx — instructor AI tab: the chat, with their active classes in its dropdown.
import { useMemo } from "react";

import { useInstructorClasses } from "@/features/instructor/hooks/use-classes";
import { AiAssistantScreen } from "@/features/shared-screens/screens/ai-assistant-screen";

export default function InstructorAi() {
  const { data } = useInstructorClasses();
  const classes = useMemo(
    () => data?.map((c) => ({ value: c.id, label: `${c.code} · ${c.title}`, description: c.section })),
    [data],
  );
  return <AiAssistantScreen role="instructor" classes={classes} />;
}
