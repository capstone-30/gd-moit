import "server-only";
import { z } from "zod";
import { parseDate } from "../../../shared/date";
import {
  type HostedActivityType,
  hostedActivities,
} from "../../../shared/hosted-activities";
import { noticeMeetingLimit } from "../../../shared/hosted-stages";
import { type MeetingType, meetingTypes } from "../../../shared/meeting-types";
import { normalizeEmail } from "../../modules/identity/api";
import type { WritingRequest } from "../../modules/meetings/api";

export const textSchema = (max: number, optional = false) =>
  optional ? z.string().max(max).trim() : z.string().max(max).trim().min(1);

export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const slotSchema = z.int().min(101).max(799);

export const slotsSchema = z
  .array(slotSchema)
  .max(693)
  .transform((items) => [...new Set(items)].sort((a, b) => a - b));

export const meetingTypeSchema = z.enum(
  Object.keys(meetingTypes) as MeetingType[],
);

export const profileUpdateSchema = z
  .strictObject({
    displayName: textSchema(100, true).nullable(),
    department: textSchema(100, true).nullable(),
    entryYear: z.int().min(1).max(9999).nullable(),
    interests: z
      .array(textSchema(100))
      .max(10)
      .transform((items) => [...new Set(items)])
      .nullable(),
    optionalProfileConsent: z.boolean(),
  })
  .partial();

export const meetingCreateSchema = z
  .strictObject({
    termId: z.guid(),
    topic: textSchema(100),
    type: meetingTypeSchema,
    placeId: z.guid(),
    capacity: z.int().min(2).max(4).default(3),
    twoPersonAcknowledged: z.boolean().optional(),
  })
  .transform((v) => ({
    ...v,
    twoPersonAcknowledged: v.twoPersonAcknowledged,
  }));

export const writingRequestSchema: z.ZodType<WritingRequest> = z
  .discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("questions"),
      acknowledged: z.literal(true),
    }),
    z.strictObject({
      kind: z.literal("reflection"),
      acknowledged: z.literal(true),
      notes: z.strictObject({
        experience: textSchema(300),
        learning: textSchema(300),
        nextStep: textSchema(300),
      }),
    }),
  ])
  .transform(
    (v): WritingRequest =>
      v.kind === "questions"
        ? { kind: "questions" }
        : { kind: "reflection", notes: v.notes },
  );

export const hostedProjectSchema = z
  .strictObject({
    title: textSchema(100).optional(),
    activityType: z
      .enum(Object.keys(hostedActivities) as HostedActivityType[])
      .default("general"),
  })
  .transform(({ title, activityType }) => ({
    title:
      title ??
      (activityType === "general"
        ? "새 프로젝트"
        : hostedActivities[activityType].label),
    activityType,
  }));

export const hostedProjectTitleSchema = z.strictObject({
  title: textSchema(100),
  previousTitle: textSchema(100),
});

const normalizedEmailSchema = textSchema(254).transform((email, ctx) => {
  try {
    return normalizeEmail(email);
  } catch {
    ctx.addIssue({ code: "custom" });
    return z.NEVER;
  }
});

export const hostedMeetingSchema = z.strictObject({
  title: textSchema(100),
  studentEmails: z
    .array(normalizedEmailSchema)
    .min(2)
    .max(4)
    .refine((emails) => new Set(emails).size === emails.length),
});

export const hostedMeetingBatchSchema = z.strictObject({
  meetings: z.array(hostedMeetingSchema).min(1).max(20),
});

export const hostedScheduleSchema = z.strictObject({
  date: dateSchema,
  slot: slotSchema,
  placeId: z.guid(),
});

export const documentRequirementsSchema = z.strictObject({
  activity: z.boolean(),
  expenses: z.boolean(),
});

export const hostedNoticeContentSchema = z.strictObject({
  title: textSchema(100),
  body: textSchema(5000),
  documentRequirements: documentRequirementsSchema.optional(),
});

export const hostedNoticeSchema = hostedNoticeContentSchema
  .extend({
    stage: z.enum(["waiting", "unscheduled"]).optional(),
    meetingIds: z
      .array(z.guid())
      .min(1)
      .max(noticeMeetingLimit)
      .transform((ids) => [...new Set(ids)]),
  })
  .refine((input) => !input.stage || !input.documentRequirements);

export const hostedNoticeUpdateSchema = z.strictObject({
  title: textSchema(100),
  body: textSchema(5000),
  version: z.int().min(1).max(2147483647),
  documentRequirements: documentRequirementsSchema.nullable(),
});

const expenseSchema = z.strictObject({
  date: dateSchema.refine((d) => Boolean(parseDate(d))),
  description: textSchema(120),
  amount: z.int().min(1).max(100_000_000),
});

export const activityDocumentsSchema = z
  .strictObject({
    content: textSchema(5000).optional(),
    outcome: textSchema(2000).optional(),
    expenses: z
      .array(expenseSchema)
      .max(20)
      .refine(
        (items) =>
          items.reduce((sum, item) => sum + item.amount, 0) <= 100_000_000,
      )
      .optional(),
  })
  .refine(({ content, outcome, expenses }) =>
    content === undefined
      ? outcome === undefined && expenses !== undefined
      : outcome !== undefined,
  );
