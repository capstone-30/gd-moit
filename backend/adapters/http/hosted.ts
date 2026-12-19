import { z } from "zod";
import type { HostedMeetingActions } from "../../../shared/contracts";
import {
  type HostedActivityType,
  hostedActivities,
} from "../../../shared/hosted-activities";
import * as hosted from "../../application/hosted-meetings";
import * as check from "./input";
import { cursorPage } from "./pagination";
import {
  authenticated,
  expectedVersion,
  meetingRef,
  paging,
} from "./procedure";

const project = z.strictObject({ projectId: z.guid() });
const notice = project.extend({ noticeId: z.guid() });
const content = z.strictObject({
  title: z.string(),
  body: z.string(),
  documentRequirements: z
    .strictObject({ activity: z.boolean(), expenses: z.boolean() })
    .optional(),
});
export const projects = {
  list: authenticated
    .input(paging)
    .query(({ ctx, input }) =>
      hosted.projects(
        ctx.db,
        ctx.actor,
        cursorPage(input, `projects:${ctx.actor.id}`),
      ),
    ),
  detail: authenticated
    .input(project)
    .query(({ ctx, input }) =>
      hosted.projectDetail(ctx.db, ctx.actor, input.projectId),
    ),
  create: authenticated
    .input(
      z.strictObject({
        title: z.string().optional(),
        activityType: z
          .enum(Object.keys(hostedActivities) as HostedActivityType[])
          .optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      hosted.createProject(ctx.db, ctx.actor, check.hostedProject(input)),
    ),
  rename: authenticated
    .input(project.extend({ title: z.string(), previousTitle: z.string() }))
    .mutation(({ ctx, input: { projectId, ...value } }) =>
      hosted.renameProject(
        ctx.db,
        ctx.actor,
        projectId,
        check.hostedProjectTitle(value),
      ),
    ),
  delete: authenticated
    .input(project)
    .mutation(({ ctx, input }) =>
      hosted.deleteProject(ctx.db, ctx.actor, input.projectId),
    ),
  createMeetings: authenticated
    .input(
      project.extend({
        // 행 번호를 오류에 포함하도록 일괄 입력 검증기를 사용한다.
        meetings: z.custom<{ title: string; studentEmails: string[] }[]>(
          Array.isArray,
        ),
      }),
    )
    .mutation(({ ctx, input }) =>
      hosted.createBatch(
        ctx.db,
        ctx.actor,
        input.projectId,
        check.hostedMeetingBatch({ meetings: input.meetings }),
      ),
    ),
  notices: authenticated
    .input(project.extend(paging.shape))
    .query(({ ctx, input }) =>
      hosted.projectNotices(
        ctx.db,
        ctx.actor,
        input.projectId,
        cursorPage(input, `project-notices:${ctx.actor.id}:${input.projectId}`),
      ),
    ),
  notice: authenticated
    .input(notice)
    .query(({ ctx, input }) =>
      hosted.projectNoticeDetail(
        ctx.db,
        ctx.actor,
        input.projectId,
        input.noticeId,
      ),
    ),
  publish: authenticated
    .input(project.extend(content.shape))
    .mutation(({ ctx, input: { projectId, ...value } }) =>
      hosted.publishProjectNotice(
        ctx.db,
        ctx.actor,
        projectId,
        check.hostedNoticeContent(value),
      ),
    ),
  updateNotice: authenticated
    .input(
      notice.extend({
        ...content.shape,
        version: z.number(),
        documentRequirements: content.shape.documentRequirements
          .unwrap()
          .nullable(),
      }),
    )
    .mutation(({ ctx, input: { projectId, noticeId, ...value } }) =>
      hosted.updateProjectNotice(
        ctx.db,
        ctx.actor,
        projectId,
        noticeId,
        check.hostedNoticeUpdate(value),
      ),
    ),
  deleteNotice: authenticated
    .input(notice.extend({ expectedVersion }))
    .mutation(({ ctx, input }) =>
      hosted.deleteProjectNotice(
        ctx.db,
        ctx.actor,
        input.projectId,
        input.noticeId,
        input.expectedVersion ?? null,
      ),
    ),
};
export const hostedMeetings = {
  list: authenticated
    .input(paging.extend({ projectId: z.guid().optional() }))
    .query(({ ctx, input }) =>
      hosted.list(
        ctx.db,
        ctx.actor,
        cursorPage(input, `hosted:${ctx.actor.id}:${input.projectId ?? ""}`),
        input.projectId,
      ),
    ),
  detail: authenticated.input(meetingRef).query(async ({ ctx, input }) => {
    const data = await hosted.detail(ctx.db, ctx.actor, input.meetingId);
    const actions: HostedMeetingActions = { notices: input };
    if (ctx.actor.role === "institution") {
      actions.close = input;
      actions.publishNotice = input;
    } else if (data.isMember) {
      actions.leave = input;
      if (data.canSchedule) actions.schedule = input;
      if (data.canSubmit) actions.submit = input;
    }
    return { data, actions };
  }),
  close: authenticated
    .input(meetingRef)
    .mutation(({ ctx, input }) =>
      hosted.remove(ctx.db, ctx.actor, input.meetingId),
    ),
  leave: authenticated
    .input(meetingRef)
    .mutation(({ ctx, input }) =>
      hosted.leave(ctx.db, ctx.actor, input.meetingId),
    ),
  schedule: authenticated
    .input(
      meetingRef.extend({
        date: z.string(),
        slot: z.number(),
        placeId: z.guid(),
        expectedVersion,
      }),
    )
    .mutation(({ ctx, input: { meetingId, expectedVersion, ...value } }) =>
      hosted.schedule(
        ctx.db,
        ctx.actor,
        meetingId,
        check.hostedSchedule(value),
        expectedVersion ?? null,
      ),
    ),
  submit: authenticated
    .input(
      meetingRef.extend({
        expectedVersion,
        content: z.string().optional(),
        outcome: z.string().optional(),
        expenses: z
          .array(
            z.strictObject({
              date: z.string(),
              description: z.string(),
              amount: z.number(),
            }),
          )
          .optional(),
      }),
    )
    .mutation(({ ctx, input: { meetingId, expectedVersion, ...value } }) =>
      hosted.submit(
        ctx.db,
        ctx.actor,
        meetingId,
        check.activityDocuments(value),
        expectedVersion ?? null,
      ),
    ),
  download: authenticated
    .input(
      meetingRef.extend({
        userId: z.guid(),
        kind: z.enum(["activity", "expenses"]),
      }),
    )
    .query(({ ctx, input }) =>
      hosted.download(
        ctx.db,
        ctx.actor,
        input.meetingId,
        input.userId,
        input.kind,
      ),
    ),
  notices: authenticated
    .input(meetingRef.extend(paging.shape))
    .query(({ ctx, input }) =>
      hosted.notices(
        ctx.db,
        ctx.actor,
        input.meetingId,
        cursorPage(input, `notices:${ctx.actor.id}:${input.meetingId}`),
      ),
    ),
  notice: authenticated
    .input(meetingRef.extend({ noticeId: z.guid() }))
    .query(({ ctx, input }) =>
      hosted.noticeDetail(ctx.db, ctx.actor, input.meetingId, input.noticeId),
    ),
  publish: authenticated
    .input(content.extend({ meetingIds: z.array(z.guid()) }))
    .mutation(({ ctx, input }) =>
      hosted.publishNotice(ctx.db, ctx.actor, check.hostedNotice(input)),
    ),
};
