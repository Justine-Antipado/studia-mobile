// instructor.ts — shared domain types for every instructor feature. Repositories return
// these; screens never invent their own shape for the same data.
import type { Attachment, Comment, VideoLink } from "@/core/types/content";

// Attachment and Comment are identical on both sides of the app: declared in core/types.
export type { Attachment, AttachmentKind, Comment, VideoLink } from "@/core/types/content";

export type InstructorClass = {
  id: string;
  code: string; // subject code, e.g. "IT 321" — set by the instructor
  title: string;
  section: string;
  studentCount: number;
  joinCode: string; // auto-generated 6-char enrollment code
  archived: boolean;
  description: string | null;
  room: string | null;
};

export type ClassStudent = {
  id: string;
  name: string;
  email: string;
  section: string;
  progress: number; // 0..1
  submittedCount: number;
  pendingCount: number;
};

export type Announcement = {
  id: string;
  classId: string;
  title: string;
  body: string;
  postedAt: string;
  pinned: boolean;
  authorId: string | null;
  authorName: string;
  comments: Comment[];
};

export type TranscriptLine = { id: string; startSec: number; text: string };
export type ProcessingState = "processing" | "ready" | "failed";

export type Material = {
  id: string;
  classId: string;
  title: string;
  kind: "video" | "pdf" | "slide";
  /** Set for a video lesson (a link, not an upload); `attachment` is then null. */
  link: VideoLink | null;
  durationLabel: string | null;
  attachment: Attachment | null;
  processing: ProcessingState;
  transcript: TranscriptLine[];
  /** AI-extracted key learning objectives (mock AI core output). */
  objectives: string[];
  postedAt: string;
};

export type InstructorAssignment = {
  id: string;
  classId: string;
  title: string;
  instructions: string;
  dueAt: string;
  /** null = ungraded: the instructor reviews and comments, there is no score. */
  points: number | null;
  allowLate: boolean;
  attachments: Attachment[];
  createdAt: string;
};

export type BloomLevel = "Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create";
export type Difficulty = "Easy" | "Medium" | "Hard";
/** AI synthesizer produces multiple_choice only; manual create also supports the other two. */
export type QuizQuestionType = "multiple_choice" | "identification" | "essay";

export type QuizQuestion = {
  id: string;
  type: QuizQuestionType;
  text: string;
  options: string[] | null; // multiple_choice only, always 4 slots in the editor
  correctIndex: number | null; // multiple_choice only
  correctAnswer: string | null; // identification only; essay has no auto-grade so this stays null
  bloom: BloomLevel | null;
  difficulty: Difficulty | null;
  points: number;
};

export type QuizStatus = "draft" | "published";

/** When a quiz opens and is due, whether late attempts are accepted, and until when. */
export type QuizSchedule = {
  /** No attempt can start before this; null = open as soon as the quiz is published. */
  opensAt: string | null; // ISO
  dueAt: string | null; // ISO
  allowLate: boolean;
  closesAt: string | null; // ISO; only used when allowLate
  timeLimitMin: number | null;
};

export type Quiz = QuizSchedule & {
  id: string;
  title: string;
  classId: string;
  classCode: string;
  questions: QuizQuestion[];
  status: QuizStatus;
  source: "manual" | "ai";
  createdAt: string; // ISO
  /** Students who already submitted; once > 0 the questions are locked. */
  attemptCount: number;
};

export type QuizDraft = {
  title: string;
  classId: string | null;
  questions: QuizQuestion[];
  source: Quiz["source"];
  /** Omitted by flows without a schedule UI (AI synthesizer): the repository applies defaults. */
  schedule?: QuizSchedule;
  /** Create only: more classes that get their own copy of this quiz, each with its own schedule. */
  extraClasses?: { classId: string; schedule: QuizSchedule }[];
};

export type SubmissionAnswer = {
  questionId: string;
  type: "essay" | "identification";
  prompt: string;
  response: string;
  maxPoints: number;
  /** Null until graded. Identification starts with a string-match suggestion that is still editable. */
  awardedPoints: number | null;
  /** Identification only, for the instructor's reference while grading. */
  correctAnswer: string | null;
};

export type Submission = {
  id: string;
  studentName: string;
  classId: string;
  classCode: string;
  quizId: string;
  quizTitle: string;
  submittedAt: string; // ISO
  maxScore: number;
  score: number | null; // null = not graded yet
  gradedAt: string | null;
  feedback: string;
  /** Turned in after the due date. */
  late: boolean;
  /**
   * Submitted past the quiz's time limit, measured from the server-recorded start (migration 033).
   * The answers are still scored: what an over-time attempt is worth is the instructor's call.
   */
  overTime: boolean;
  /** Essay and identification answers only: multiple choice is auto-graded and never needs review. */
  answers: SubmissionAnswer[];
};

export type GradingGroup = {
  kind: "quiz" | "assignment";
  /** Quiz id or assignment id, depending on `kind`. */
  refId: string;
  /** Needed to open an assignment; null for a quiz. */
  classId: string | null;
  title: string;
  classCode: string;
  count: number;
  oldestAt: string;
};

export type InstructorStats = {
  classCount: number;
  studentCount: number;
  pendingCount: number;
  nextGrading: GradingGroup | null;
};

export type EngagementPoint = { classCode: string; engagementPercent: number };
export type ContentConsumption = { title: string; classCode: string; viewRatePercent: number };
export type ConceptStruggle = { concept: string; classCode: string; missRatePercent: number };

export type AnalyticsData = {
  engagement: EngagementPoint[];
  consumption: ContentConsumption[];
  struggling: ConceptStruggle[];
};
