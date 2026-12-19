import "server-only";
import { parseDate } from "../../../shared/date";
import {
  type HostedActivityType,
  hostedActivities,
} from "../../../shared/hosted-activities";
import { meetingTypes } from "../../../shared/meeting-types";
import { normalizeEmail } from "../../application/auth";
import type { WritingRequest } from "../../application/writing-assistant";
import { ApiError, requireThat } from "../../domain/errors";

const maxBodyBytes = 16384;

export function writingRequest(value: unknown): WritingRequest {
  const v = object(value, ["kind", "acknowledged", "notes"]);
  requireThat(v.acknowledged === true, 400, "INVALID_INPUT");
  if (v.kind === "questions") {
    requireThat(v.notes === undefined, 400, "INVALID_INPUT");
    return { kind: "questions" };
  }
  requireThat(v.kind === "reflection", 400, "INVALID_INPUT");
  const notes = object(v.notes, ["experience", "learning", "nextStep"]);
  return {
    kind: "reflection",
    notes: {
      experience: text(notes.experience, 300),
      learning: text(notes.learning, 300),
      nextStep: text(notes.nextStep, 300),
    },
  };
}

export function hostedProject(value: unknown) {
  const v = object(value, ["title", "activityType"]);
  const activityType = choice(
    v.activityType === undefined ? "general" : v.activityType,
    Object.keys(hostedActivities),
  ) as HostedActivityType;
  return {
    title:
      v.title === undefined
        ? activityType === "general"
          ? "새 프로젝트"
          : hostedActivities[activityType].label
        : text(v.title, 100),
    activityType,
  };
}
export function hostedProjectTitle(value: unknown) {
  const v = object(value, ["title", "previousTitle"]);
  return {
    title: text(v.title, 100),
    previousTitle: text(v.previousTitle, 100),
  };
}
export function hostedMeetingBatch(value: unknown) {
  const v = object(value, ["meetings"]);
  requireThat(
    Array.isArray(v.meetings) &&
      v.meetings.length >= 1 &&
      v.meetings.length <= 20,
    400,
    "INVALID_INPUT",
  );
  return {
    meetings: v.meetings.map((meeting: unknown, index: number) => {
      try {
        return hostedMeeting(meeting);
      } catch (error) {
        if (error instanceof ApiError) error.row = index + 1;
        throw error;
      }
    }),
  };
}

export function hostedMeeting(value: unknown) {
  const v = object(value, ["title", "studentEmails"]);
  requireThat(
    Array.isArray(v.studentEmails) &&
      v.studentEmails.length >= 2 &&
      v.studentEmails.length <= 4,
    400,
    "INVALID_INPUT",
  );
  const studentEmails = v.studentEmails.map((email: unknown) =>
    normalizeEmail(text(email, 254)),
  );
  requireThat(
    new Set(studentEmails).size === studentEmails.length,
    400,
    "INVALID_INPUT",
  );
  return { title: text(v.title, 100), studentEmails };
}
export function hostedSchedule(value: unknown) {
  const v = object(value, ["date", "slot", "placeId"]);
  return {
    date: date(v.date),
    slot: integer(v.slot, 101, 799),
    placeId: uuid(v.placeId),
  };
}
export function hostedNotice(value: unknown) {
  const { meetingIds, ...content } = object(value, [
    "meetingIds",
    "title",
    "body",
    "documentRequirements",
  ]);
  requireThat(
    Array.isArray(meetingIds) &&
      meetingIds.length >= 1 &&
      meetingIds.length <= 100,
    400,
    "INVALID_INPUT",
  );
  return {
    meetingIds: [...new Set<string>(meetingIds.map(uuid))],
    ...hostedNoticeContent(content),
  };
}

export function hostedNoticeContent(value: unknown) {
  const v = object(value, ["title", "body", "documentRequirements"]);
  return {
    title: text(v.title, 100),
    body: text(v.body, 5000),
    ...(v.documentRequirements === undefined
      ? {}
      : { documentRequirements: documentRequirements(v.documentRequirements) }),
  };
}

export function hostedNoticeUpdate(value: unknown) {
  const {
    version,
    documentRequirements: required,
    ...content
  } = object(value, ["title", "body", "documentRequirements", "version"]);
  return {
    ...hostedNoticeContent(content),
    version: integer(version, 1, 2147483647),
    documentRequirements:
      required === null ? null : documentRequirements(required),
  };
}

export function documentRequirements(value: unknown) {
  const v = object(value, ["activity", "expenses"]);
  return { activity: boolean(v.activity), expenses: boolean(v.expenses) };
}

export function activityDocuments(value: unknown) {
  const v = object(value, ["content", "outcome", "expenses"]);
  const activity = v.content !== undefined || v.outcome !== undefined;
  requireThat(activity || v.expenses !== undefined, 400, "INVALID_INPUT");
  requireThat(
    v.expenses === undefined ||
      (Array.isArray(v.expenses) && v.expenses.length <= 20),
    400,
    "INVALID_INPUT",
  );
  const expenses = (v.expenses ?? []).map((item: unknown) => {
    const e = object(item, ["date", "description", "amount"]);
    const d = date(e.date);
    requireThat(parseDate(d), 400, "INVALID_INPUT");
    return {
      date: d,
      description: text(e.description, 120),
      amount: integer(e.amount, 1, 100000000),
    };
  });
  requireThat(
    expenses.reduce((n: number, e: { amount: number }) => n + e.amount, 0) <=
      100000000,
    400,
    "INVALID_INPUT",
  );
  return {
    ...(activity
      ? { content: text(v.content, 5000), outcome: text(v.outcome, 2000) }
      : {}),
    ...(v.expenses !== undefined ? { expenses } : {}),
  };
}

export function object(value: unknown, keys: string[]): Record<string, any> {
  requireThat(
    value !== null && typeof value === "object" && !Array.isArray(value),
    400,
    "INVALID_INPUT",
  );
  const input = value as Record<string, any>;
  requireThat(
    Object.keys(input).every((key) => keys.includes(key)),
    400,
    "INVALID_INPUT",
  );
  return input;
}

export function uuid(value: unknown) {
  requireThat(
    typeof value === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        value,
      ),
    400,
    "INVALID_INPUT",
  );
  return value;
}

export function text(value: unknown, max: number, optional = false): string {
  requireThat(
    typeof value === "string" &&
      value.length <= max &&
      (optional || value.trim().length > 0),
    400,
    "INVALID_INPUT",
  );
  return value.trim();
}

export function integer(value: unknown, min: number, max: number) {
  requireThat(
    typeof value === "number" &&
      Number.isInteger(value) &&
      value >= min &&
      value <= max,
    400,
    "INVALID_INPUT",
  );
  return value;
}

export function boolean(value: unknown) {
  requireThat(typeof value === "boolean", 400, "INVALID_INPUT");
  return value;
}

export function slots(value: unknown) {
  requireThat(
    Array.isArray(value) && value.length <= 693,
    400,
    "INVALID_INPUT",
  );
  return [...new Set(value.map((slot) => integer(slot, 101, 799)))].sort(
    (a, b) => a - b,
  );
}

export function date(value: unknown) {
  requireThat(
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value),
    400,
    "INVALID_INPUT",
  );
  return value;
}

export function choice(value: unknown, allowed: string[]) {
  requireThat(
    typeof value === "string" && allowed.includes(value),
    400,
    "INVALID_INPUT",
  );
  return value;
}

export function profileUpdate(value: unknown) {
  const v = object(value, [
    "displayName",
    "department",
    "entryYear",
    "interests",
    "optionalProfileConsent",
  ]);
  for (const key of ["displayName", "department"]) {
    if (v[key] != null) v[key] = text(v[key], 100, true);
  }
  if (v.entryYear != null) v.entryYear = integer(v.entryYear, 1, 9999);
  if (v.interests != null) {
    requireThat(
      Array.isArray(v.interests) && v.interests.length <= 10,
      400,
      "INVALID_INPUT",
    );
    v.interests = [
      ...new Set(v.interests.map((interest: unknown) => text(interest, 100))),
    ];
  }
  if (v.optionalProfileConsent !== undefined) boolean(v.optionalProfileConsent);
  return v;
}

export function meetingCreate(value: unknown) {
  const v = object(value, [
    "termId",
    "topic",
    "type",
    "placeId",
    "capacity",
    "twoPersonAcknowledged",
  ]);
  if (v.twoPersonAcknowledged !== undefined) boolean(v.twoPersonAcknowledged);
  return {
    termId: uuid(v.termId),
    topic: text(v.topic, 100),
    type: choice(v.type, Object.keys(meetingTypes)),
    placeId: uuid(v.placeId),
    capacity: v.capacity === undefined ? 3 : integer(v.capacity, 2, 4),
    twoPersonAcknowledged: v.twoPersonAcknowledged,
  };
}

export async function body(request: Request, limit = maxBodyBytes) {
  if (Number(request.headers.get("content-length") ?? 0) > limit) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE");
  }
  if (request.body === null) return;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new ApiError(413, "PAYLOAD_TOO_LARGE");
    }
    chunks.push(value);
  }
  if (!size) return;

  requireThat(
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ===
      "application/json",
    415,
    "UNSUPPORTED_MEDIA_TYPE",
  );
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ApiError(400, "INVALID_INPUT");
  }
}
