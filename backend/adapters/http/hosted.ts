import { z } from "zod";
import { hostedStageKeys } from "../../../shared/hosted-stages";
import { cursorPage } from "../../kernel/pagination";
import * as hosted from "../../modules/hosted/api";
import {
  authenticated,
  expectedVersion,
  meetingRef,
  paging,
} from "./procedure";
import {
  activityDocumentsSchema,
  hostedMeetingBatchSchema,
  hostedNoticeContentSchema,
  hostedNoticeSchema,
  hostedNoticeUpdateSchema,
  hostedProjectSchema,
  hostedProjectTitleSchema,
  hostedScheduleSchema,
} from "./schemas";

const project = z.strictObject({ projectId: z.guid() });
const notice = project.extend({ noticeId: z.guid() });
export const projects = {
  list: authenticated
    .input(paging)
    .route({ method: "GET" })
    .handler(({ context: ctx, input }) =>
      hosted.projects(ctx.db, ctx.actor, cursorPage(input)),
    ),
  detail: authenticated
    .input(project)
    .route({ method: "GET" })
    .handler(({ context: ctx, input }) =>
      hosted.projectDetail(ctx.db, ctx.actor, input.projectId),
    ),
  create: authenticated
    .input(hostedProjectSchema)
    .handler(({ context: ctx, input }) =>
      hosted.createProject(ctx.db, ctx.actor, input),
    ),
  rename: authenticated
    .input(project.extend(hostedProjectTitleSchema.shape))
    .handler(({ context: ctx, input: { projectId, ...value } }) =>
      hosted.renameProject(ctx.db, ctx.actor, projectId, value),
    ),
  delete: authenticated
    .input(project)
    .handler(({ context: ctx, input }) =>
      hosted.deleteProject(ctx.db, ctx.actor, input.projectId),
    ),
  createMeetings: authenticated
    .input(project.extend(hostedMeetingBatchSchema.shape))
    .handler(({ context: ctx, input }) =>
      hosted.createBatch(ctx.db, ctx.actor, input.projectId, {
        meetings: input.meetings,
      }),
    ),
  notices: authenticated
    .input(project.extend(paging.shape))
    .route({ method: "GET" })
    .handler(({ context: ctx, input }) =>
      hosted.projectNotices(
        ctx.db,
        ctx.actor,
        input.projectId,
        cursorPage(input),
      ),
    ),
  notice: authenticated
    .input(notice)
    .route({ method: "GET" })
    .handler(({ context: ctx, input }) =>
      hosted.projectNoticeDetail(
        ctx.db,
        ctx.actor,
        input.projectId,
        input.noticeId,
      ),
    ),
  publish: authenticated
    .input(project.extend(hostedNoticeContentSchema.shape))
    .handler(({ context: ctx, input: { projectId, ...value } }) =>
      hosted.publishProjectNotice(ctx.db, ctx.actor, projectId, value),
    ),
  updateNotice: authenticated
    .input(notice.extend(hostedNoticeUpdateSchema.shape))
    .handler(({ context: ctx, input: { projectId, noticeId, ...value } }) =>
      hosted.updateProjectNotice(ctx.db, ctx.actor, projectId, noticeId, value),
    ),
  deleteNotice: authenticated
    .input(notice.extend({ expectedVersion }))
    .handler(({ context: ctx, input }) =>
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
    .input(
      paging.extend({
        projectId: z.guid().optional(),
        stage: z.enum(hostedStageKeys).optional(),
      }),
    )
    .route({ method: "GET" })
    .handler(({ context: ctx, input: { projectId, stage, ...page } }) =>
      hosted.list(ctx.db, ctx.actor, cursorPage(page), { projectId, stage }),
    ),
  overview: authenticated
    .route({ method: "GET" })
    .handler(({ context: ctx }) => hosted.overview(ctx.db, ctx.actor)),
  detail: authenticated
    .input(meetingRef)
    .route({ method: "GET" })
    .handler(async ({ context: ctx, input }) => {
      const data = await hosted.detail(ctx.db, ctx.actor, input.meetingId);
      return { data };
    }),
  close: authenticated
    .input(meetingRef)
    .handler(({ context: ctx, input }) =>
      hosted.remove(ctx.db, ctx.actor, input.meetingId),
    ),
  leave: authenticated
    .input(meetingRef)
    .handler(({ context: ctx, input }) =>
      hosted.leave(ctx.db, ctx.actor, input.meetingId),
    ),
  schedule: authenticated
    .input(
      meetingRef.extend(hostedScheduleSchema.shape).extend({ expectedVersion }),
    )
    .handler(
      ({ context: ctx, input: { meetingId, expectedVersion, ...value } }) =>
        hosted.schedule(
          ctx.db,
          ctx.actor,
          meetingId,
          value,
          expectedVersion ?? null,
        ),
    ),
  submit: authenticated
    .input(
      activityDocumentsSchema.safeExtend({
        ...meetingRef.shape,
        expectedVersion,
      }),
    )
    .handler(
      ({ context: ctx, input: { meetingId, expectedVersion, ...value } }) =>
        hosted.submit(
          ctx.db,
          ctx.actor,
          meetingId,
          value,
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
    .route({ method: "GET" })
    .handler(({ context: ctx, input }) =>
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
    .route({ method: "GET" })
    .handler(({ context: ctx, input }) =>
      hosted.notices(ctx.db, ctx.actor, input.meetingId, cursorPage(input)),
    ),
  notice: authenticated
    .input(meetingRef.extend({ noticeId: z.guid() }))
    .route({ method: "GET" })
    .handler(({ context: ctx, input }) =>
      hosted.noticeDetail(ctx.db, ctx.actor, input.meetingId, input.noticeId),
    ),
  publish: authenticated
    .input(hostedNoticeSchema)
    .handler(({ context: ctx, input }) =>
      hosted.publishNotice(ctx.db, ctx.actor, input),
    ),
};
