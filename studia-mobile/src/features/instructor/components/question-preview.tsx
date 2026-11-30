// question-preview.tsx — one read-only question card: the question, its options with the right one
// marked, or the expected answer. Shared by the AI quiz review and the quiz detail screen so an
// opened quiz looks the same as the quiz being created. `footer` holds per-screen actions (Remove).
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Badge, Card } from "@/shared/components/ui";
import { TONES } from "@/shared/constants/studia-colors";
import { FONT, SPACE, TYPE } from "@/shared/constants/tokens";
import { OPTION_LABELS } from "@/features/instructor/logic/quiz-validation";
import type { QuizQuestion } from "@/features/instructor/types/instructor";

export function QuestionPreview({ index, question: q, footer }: { index: number; question: QuizQuestion; footer?: ReactNode }) {
  return (
    <Card>
      <View style={s.body}>
        <Text style={TYPE.bodyStrong}>
          {index + 1}. {q.text}
        </Text>
        {q.type === "multiple_choice" && q.options ? (
          q.options.map((o, k) => {
            const correct = k === q.correctIndex;
            return (
              <View key={k} style={s.option}>
                {/* flex: 1 keeps a long option wrapping beside the badge instead of pushing it off the card. */}
                <Text style={[TYPE.body, s.optionText, correct && s.correct]}>
                  {OPTION_LABELS[k]}. {o}
                </Text>
                {correct ? <Badge label="Correct" tone="green" /> : null}
              </View>
            );
          })
        ) : q.type === "identification" ? (
          <Text style={TYPE.muted}>Answer: {q.correctAnswer} · Confirmed manually</Text>
        ) : (
          <Text style={TYPE.muted}>Graded manually (essay)</Text>
        )}
        {footer}
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  body: { gap: SPACE.sm },
  option: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.sm },
  optionText: { flex: 1 },
  correct: { color: TONES.green.strong, fontFamily: FONT.semibold },
});
