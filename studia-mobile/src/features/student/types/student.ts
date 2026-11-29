// student.ts — shared domain types for every student feature. Repositories return these;
// screens never invent their own shape for the same data.
import type { Attachment, Comment, VideoLink } from "@/core/types/content";

// Attachment and Comment are identical on both sides of the app: declared in core/types.
export type { Attachment, AttachmentKind, Comment, VideoLink } from "@/core/types/content";

export type Person = { id: string; name: string; role: "student" | "instructor" };

export type StudentClass = {
  id: string;
  code: string;
  title: string;
  section: string;
  teacher: string;
  /** The instructor's user id (for their photo). */
  teacherId?: string;
  progress: number; // 0..1
  /** Optional details the instructor added in class settings. */
  description?: string | null;
  room?: string | null;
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

export type Lesson = {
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
  aiSummary: { tldr: string; bullets: string[] } | null;
  /** Regenerations left for this summary (each AI call costs money). */
  regensLeft: number;
  postedAt: string;
};

export type SubmissionStatus = "assigned" | "draft" | "submitted" | "late" | "graded";

export type Assignment = {
  id: string;
  classId: string;
  title: string;
  instructions: string;
  dueAt: string;
  /** null = ungraded: the instructor can only comment. */
  points: number | null;
  allowLate: boolean;
  attachments: Attachment[];
  status: SubmissionStatus;
  submittedAt: string | null;
  submissionText: string | null;
  submissionFile: Attachment | null;
  score: number | null;
  feedback: string | null;
};

export type BloomLevel = "Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create";
export type Difficulty = "Easy" | "Medium" | "Hard";
export type QuizQuestionType = "multiple_choice" | "identification" | "essay";

export type QuizQuestion = {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  options: string[] | null;
  correctIndex: number | null;
  /** Identification only; essay has no auto-grade so this stays null. */
  correctAnswer: string | null;
  bloom: BloomLevel | null;
  difficulty: Difficulty | null;
  points: number;
  rationale: string | null;
};

export type QuizAnswer = { questionId: string; response: string | number | null };

export type QuizAttempt = {
  id: string;
  quizId: string;
  startedAt: string;
  submittedAt: string | null;
  answers: QuizAnswer[];
  score: number | null;
  maxScore: number;
  /** The instructor's note, once the attempt is graded (null when there is none). */
  feedback: string | null;
};

export type Quiz = {
  id: string;
  classId: string;
  title: string;
  timeLimitMin: number | null;
  /** No attempt can start before this; null = open since it was published. */
  opensAt: string | null;
  /** `opensAt` had not arrived when this was loaded. The server refuses the start either way. */
  notYetOpen: boolean;
  dueAt: string | null;
  /** Server verdict for right now: after the deadline (and any late window) nothing can be submitted. */
  closed: boolean;
  allowLate: boolean;
  /** The submitted attempt, if any. */
  attempt: QuizAttempt | null;
  /** Started but not submitted: its clock is already running. */
  inProgress: boolean;
  questionCount: number;
  totalPoints: number;
  /** Empty until the student has started: the database does not hand the questions out before that. */
  questions: QuizQuestion[];
};

export type TaskKind = "assignment" | "quiz";

export type Task = {
  id: string;
  kind: TaskKind;
  classId: string;
  classCode: string;
  refId: string;
  title: string;
  /** null for a quiz posted without a due date: it shows in To-do but has no place in the Planner. */
  dueAt: string | null;
  done: boolean;
  /** Done because of a real submission (not a manual tick), so it cannot be unchecked. */
  submitted: boolean;
};

export type PlannerPriority = "high" | "medium" | "low";

export type PlannerBlock = {
  id: string;
  dayIso: string;
  startHour: number;
  durationHours: number;
  title: string;
  /** Typed by the student for a manual plan; a short auto note ("Assignment due in BSIT101 ·
   *  11:59 PM") for a block generated from a due task. */
  notes: string;
  priority: PlannerPriority;
  /** Set when this block tracks a real assignment/quiz due date; null for a plan the student added. */
  taskId: string | null;
  /** Set together with taskId, so the student can open the real assignment/quiz behind the block. */
  taskKind: TaskKind | null;
  taskClassId: string | null;
  taskRefId: string | null;
  done: boolean;
  /** A task block completed by a real submission; always false for a manual plan. */
  submitted: boolean;
};

export type PlannerExam = { id: string; title: string; dateIso: string };

export type PlannerData = {
  /** Manual plans plus one auto block per pending task due, each placed on its own due date. */
  blocks: PlannerBlock[];
  exams: PlannerExam[];
};
