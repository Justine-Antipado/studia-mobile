// classes-repository.ts — instructor view. Only classes this instructor owns are listed.
import type { Result } from "@/core/data/errors/app-error";
import { RemoteInstructorClassRepository } from "@/features/instructor/data/classes-remote";
import type { InstructorClass } from "@/features/instructor/types/instructor";

export type ClassDetailsInput = { title: string; code: string; section: string; description: string; room: string };

export interface InstructorClassRepository {
  /** Active classes by default; `archived: true` lists the archived ones (so they can be unarchived). */
  list(archived?: boolean): Promise<Result<InstructorClass[]>>;
  get(id: string): Promise<Result<InstructorClass | null>>;
  create(input: { title: string; section: string; code: string }): Promise<Result<InstructorClass>>;
  /** Class settings: name, subject code, section label ("BSIT 3-A") and the optional description/room. */
  update(id: string, input: ClassDetailsInput): Promise<Result<InstructorClass>>;
  archive(id: string, archived: boolean): Promise<Result<void>>;
  remove(id: string): Promise<Result<void>>;
}

export const instructorClassRepository: InstructorClassRepository = new RemoteInstructorClassRepository();
