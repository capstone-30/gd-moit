import { meetingTypes } from "../../../../shared/meeting-types";
import { ApiError, requireThat } from "../../../kernel/errors";
import { demoAccounts } from "../../campus/api";
import type { Actor } from "../domain/meetings";
import { getMeeting, members, requireMember } from "./meetings";
import type { DB } from "../../../transaction";

type ReflectionNotes = {
  experience: string;
  learning: string;
  nextStep: string;
};
export type WritingRequest =
  | { kind: "questions" }
  | { kind: "reflection"; notes: ReflectionNotes };
export type WritingPrompt =
  | { kind: "questions"; topic: string; type: string }
  | { kind: "reflection"; notes: ReflectionNotes };
export type WritingProvider = {
  ready: () => boolean;
  generate: (prompt: WritingPrompt) => Promise<string>;
};

export function canUseWritingAssistant(
  db: DB,
  actor: { email: string },
  provider?: WritingProvider,
) {
  return (
    db.runtime.demoEnabled &&
    demoAccounts.some(
      (account) => account.role === "student" && account.email === actor.email,
    ) &&
    provider?.ready() === true
  );
}

export async function prepareWritingPrompt(
  db: DB,
  actor: Actor,
  id: string,
  request: WritingRequest,
): Promise<WritingPrompt> {
  const meeting = await getMeeting(db, actor, id);
  requireMember(await members(db, id), actor);
  if (request.kind === "reflection")
    requireThat(meeting.type === "reflection", 422, "STATE_CONFLICT");
  const prompt: WritingPrompt =
    request.kind === "questions"
      ? {
          kind: "questions",
          topic: meeting.topic,
          type: meetingTypes[meeting.type as keyof typeof meetingTypes],
        }
      : request;
  const fields =
    prompt.kind === "questions" ? [prompt.topic] : Object.values(prompt.notes);
  if (fields.some((value) => /[^\s@]+@[^\s@]+/u.test(value)))
    throw new ApiError(400, "WRITING_EMAIL");
  return prompt;
}
