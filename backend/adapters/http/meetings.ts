import { z } from "zod";
import { requireThat } from "../../kernel/errors";
import { cursorPage } from "../../kernel/pagination";
import * as meeting from "../../modules/meetings/api";
import {
  base,
  expectedVersion,
  meetingRef,
  paging,
  student,
} from "./procedure";
import {
  dateSchema,
  meetingCreateSchema,
  meetingTypeSchema,
  slotSchema,
  textSchema,
  writingRequestSchema,
} from "./schemas";

const proposalRef = meetingRef.extend({ proposalId: z.guid() });
const versioned = meetingRef.extend({ expectedVersion });
const proposal = proposalRef.extend({ expectedVersion });
function coordinate(isProposal: boolean) {
  return student
    .input(versioned.extend({ date: dateSchema, slot: slotSchema }))
    .handler(({ context: ctx, input }) =>
      meeting.coordinate(
        ctx.db,
        ctx.actor,
        input.meetingId,
        input.date,
        input.slot,
        input.expectedVersion ?? null,
        isProposal,
      ),
    );
}
export const meetings = {
  list: student
    .input(
      paging.extend({
        type: meetingTypeSchema.optional(),
        membership: z.enum(["all", "joined", "unjoined"]).default("all"),
      }),
    )
    .route({ method: "GET" })
    .handler(({ context: ctx, input }) => {
      const filter = { type: input.type ?? null, membership: input.membership };
      return meeting.listMeetings(ctx.db, ctx.actor, filter, cursorPage(input));
    }),
  detail: student
    .input(meetingRef)
    .route({ method: "GET" })
    .handler(async ({ context: ctx, input }) => {
      const data = await meeting.detail(ctx.db, ctx.actor, input.meetingId);
      return {
        data,
        etag: meeting.etag(data),
        writingEnabled: meeting.canUseWritingAssistant(
          ctx.db,
          ctx.actor,
          ctx.writingProvider,
        ),
      };
    }),
  create: student
    .input(meetingCreateSchema)
    .handler(async ({ context: ctx, input }) => {
      const data = await meeting.createMeeting(ctx.db, ctx.actor, input);
      return { data, etag: meeting.etag(data) };
    }),
  join: student
    .input(meetingRef)
    .handler(({ context: ctx, input }) =>
      meeting.join(ctx.db, ctx.actor, input.meetingId),
    ),
  leave: student
    .input(meetingRef)
    .handler(({ context: ctx, input }) =>
      meeting.leave(ctx.db, ctx.actor, input.meetingId),
    ),
  close: student
    .input(meetingRef)
    .handler(({ context: ctx, input }) =>
      meeting.closeMeeting(ctx.db, ctx.actor, input.meetingId),
    ),
  removeMember: student
    .input(meetingRef.extend({ userId: z.guid() }))
    .handler(({ context: ctx, input }) =>
      meeting.leave(ctx.db, ctx.actor, input.meetingId, input.userId, true),
    ),
  transferHost: student
    .input(versioned.extend({ userId: z.guid() }))
    .handler(({ context: ctx, input }) =>
      meeting.transferHost(
        ctx.db,
        ctx.actor,
        input.meetingId,
        input.userId,
        input.expectedVersion ?? null,
      ),
    ),
  confirm: coordinate(false),
  propose: coordinate(true),
  cancelConfirmation: student
    .input(versioned)
    .handler(({ context: ctx, input }) =>
      meeting.cancelConfirmation(
        ctx.db,
        ctx.actor,
        input.meetingId,
        input.expectedVersion ?? null,
      ),
    ),
  proposal: student
    .input(proposalRef)
    .route({ method: "GET" })
    .handler(({ context: ctx, input }) =>
      meeting.proposal(ctx.db, ctx.actor, input.meetingId, input.proposalId),
    ),
  accept: student
    .input(proposal)
    .handler(({ context: ctx, input }) =>
      meeting.accept(
        ctx.db,
        ctx.actor,
        input.meetingId,
        input.proposalId,
        input.expectedVersion ?? null,
      ),
    ),
  withdraw: student
    .input(proposal)
    .handler(({ context: ctx, input }) =>
      meeting.withdrawProposal(
        ctx.db,
        ctx.actor,
        input.meetingId,
        input.proposalId,
        input.expectedVersion ?? null,
      ),
    ),
  reject: student
    .input(proposal)
    .handler(({ context: ctx, input }) =>
      meeting.withdrawProposal(
        ctx.db,
        ctx.actor,
        input.meetingId,
        input.proposalId,
        input.expectedVersion ?? null,
        true,
      ),
    ),
  comments: student
    .input(meetingRef.extend(paging.shape))
    .route({ method: "GET" })
    .handler(({ context: ctx, input }) =>
      meeting.comments(ctx.db, ctx.actor, input.meetingId, cursorPage(input)),
    ),
  comment: student
    .input(meetingRef.extend({ commentId: z.guid() }))
    .route({ method: "GET" })
    .handler(({ context: ctx, input }) =>
      meeting.comment(ctx.db, ctx.actor, input.meetingId, input.commentId),
    ),
  addComment: student
    .input(meetingRef.extend({ body: textSchema(1000) }))
    .handler(({ context: ctx, input }) =>
      meeting.addComment(ctx.db, ctx.actor, input.meetingId, input.body),
    ),
  writeDraft: base
    .input(meetingRef.extend({ request: writingRequestSchema }))
    .handler(async ({ context: ctx, input }) => {
      const { provider, prompt } = await ctx.run(async (db, actor) => {
        const provider = ctx.writingProvider;
        requireThat(actor, 401, "UNAUTHENTICATED");
        requireThat(actor.role === "student", 403, "FORBIDDEN");
        requireThat(
          provider && meeting.canUseWritingAssistant(db, actor, provider),
          404,
          "NOT_FOUND",
        );
        return {
          provider,
          prompt: await meeting.prepareWritingPrompt(
            db,
            actor,
            input.meetingId,
            input.request,
          ),
        };
      }, false);
      return { text: await provider.generate(prompt) };
    }),
};
