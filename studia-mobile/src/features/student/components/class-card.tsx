// class-card.tsx — one row in the Courses list and the Home "My Courses" section.
import { memo } from "react";

import { ListRow, ProgressBar } from "@/shared/components/ui";
import { TONES } from "@/shared/constants/studia-colors";
import { accentTone } from "@/shared/utils/accent";
import type { StudentClass } from "@/features/student/types/student";

export const ClassCard = memo(function ClassCard({
  item,
  onPress,
}: {
  item: StudentClass;
  onPress: () => void;
}) {
  const tone = accentTone(item.code);
  const accent = TONES[tone];
  return (
    <ListRow
      icon="book-outline"
      iconBg={accent.bg}
      iconColor={accent.fg}
      eyebrow={item.code}
      title={item.title}
      subtitle={item.teacher}
      onPress={onPress}
      footer={<ProgressBar value={item.progress} label="Progress" tone={tone} />}
    />
  );
});
