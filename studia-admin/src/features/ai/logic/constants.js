/**
 * Shared between the feature-toggles list and the page's toast copy. These are the three AI features
 * studia-api has; each switch is enforced by reserve_ai_request (migration 053).
 */
export const FEATURE_LABELS = {
  chat: {
    label: 'AI chat',
    hint: 'The AI tab for students and instructors: general study chat, or questions about one class’s lessons.',
  },
  summarizer: { label: 'Lesson summarizer', hint: 'TL;DR, key points and learning objectives for a lesson.' },
  quizSynthesizer: {
    label: 'Quiz generator',
    hint: 'Instructors generate quiz questions from the lessons of classes they teach.',
  },
};
