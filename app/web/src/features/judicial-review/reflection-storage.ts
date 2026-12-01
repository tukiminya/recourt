import { reviewReasonId, type ReviewReflection } from "@recourt/types";
import { z } from "zod";

const draftSchema = z.object({
  memo: z.string().max(4_000),
  reasons: z.array(reviewReasonId).max(3).optional(),
  submission: z
    .object({
      requestId: z.uuid(),
      reasons: z.array(reviewReasonId).min(1).max(3),
      sent: z.boolean(),
    })
    .nullable(),
});

type ReflectionDraft = z.infer<typeof draftSchema>;
export type ReasonSelection = ReviewReflection["reasons"];
export type ReflectionSubmission = ReflectionDraft["submission"];

export function reflectionKey(version: string, judgeId: string, caseId: string) {
  return `recourt:reflection:${version}:${judgeId}:${caseId}`;
}

export function readReflection(key: string) {
  const stored = localStorage.getItem(key);
  return stored === null ? null : draftSchema.parse(JSON.parse(stored));
}

export function saveReflection(key: string, changes: Partial<ReflectionDraft>) {
  try {
    let current: ReflectionDraft | null;
    try {
      current = readReflection(key);
    } catch {
      current = null;
    }
    localStorage.setItem(
      key,
      JSON.stringify({ memo: "", submission: null, ...current, ...changes }),
    );
    return true;
  } catch {
    return false;
  }
}
