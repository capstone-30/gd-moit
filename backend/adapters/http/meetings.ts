import { z } from "zod";
import type { Meeting, MeetingActions } from "../../../shared/contracts";
import { type MeetingType, meetingTypes } from "../../../shared/meeting-types";
import * as lists from "../../application/lists";
import * as meeting from "../../application/meetings";
import {
  canUseWritingAssistant,
  prepareWritingPrompt,
} from "../../application/writing-assistant";
import { requireThat } from "../../domain/errors";
import * as check from "./input";
import { cursorPage } from "./pagination";
import {
  base,
  expectedVersion,
  meetingRef,
  paging,
  student,
} from "./procedure";

function meetingActions(
  data: Meeting,
  actorId: string,
  writingEnabled: boolean,
): MeetingActions {
  const ref = { meetingId: data.id },
    host = data.hostId === actorId;
  const actions: MeetingActions = {};
  if (!host) actions.report = true;
  const others = data.members.filter((m) => m.userId !== actorId);
  if (others.length) actions.reportMember = true;
  actions.blockMembers = Object.fromEntries(
    others.map(({ userId }) => [userId, { userId }]),
  );
  if (!data.isMember) {
    if (data.canJoin) actions.join = ref;
    return actions;
  }
  actions.comments = ref;
  actions.addComment = ref;
  if (writingEnabled) actions.writingDraft = ref;
  if (host) {
    actions.close = ref;
    if (others.length) actions.host = ref;
    actions.removeMembers = Object.fromEntries(
      others.map(({ userId }) => [userId, { ...ref, userId }]),
    );
  } else actions.leave = ref;
  if (data.proposal) {
    const proposal = { ...ref, proposalId: data.proposal.id };
    if (!data.proposal.myAccepted) actions.accept = proposal;
    if (host) actions.withdraw = proposal;
    else actions.reject = proposal;
  } else if (host && data.state === "confirmed")
    actions.cancelConfirmation = ref;
  else if (
    host &&
    data.state === "undecided" &&
    data.memberCount >= 2 &&
    data.term
  ) {
    if (data.intersectionSlots?.length) actions.confirm = ref;
    else actions.propose = ref;
  }
  return actions;
}
const proposalRef = meetingRef.extend({ proposalId: z.guid() });
const versioned = meetingRef.extend({ expectedVersion });
const proposal = proposalRef.extend({ expectedVersion });
const types = z.enum(Object.keys(meetingTypes) as MeetingType[]);
function coordinate(isProposal: boolean) {
  return student
    .input(versioned.extend({ date: z.string(), slot: z.number() }))
    .mutation(({ ctx, input }) =>
      meeting.coordinate(
        ctx.db,
        ctx.actor,
        input.meetingId,
        check.date(input.date),
        check.integer(input.slot, 101, 799),
        input.expectedVersion ?? null,
        isProposal,
      ),
    );
}
export const meetings = {
  list: student
    .input(
      paging.extend({
        type: types.optional(),
        membership: z.enum(["all", "joined", "unjoined"]).default("all"),
      }),
    )
    .query(({ ctx, input }) => {
      const filter = { type: input.type ?? null, membership: input.membership };
      return lists.listMeetings(
        ctx.db,
        ctx.actor,
        filter,
        cursorPage(input, JSON.stringify({ actor: ctx.actor.id, filter })),
      );
    }),
  detail: student.input(meetingRef).query(async ({ ctx, input }) => {
    const data = await meeting.detail(ctx.db, ctx.actor, input.meetingId);
    requireThat("hostId" in data, 404, "NOT_FOUND");
    return {
      data,
      etag: meeting.etag(data),
      actions: meetingActions(
        data,
        ctx.actor.id,
        canUseWritingAssistant(ctx.db, ctx.actor, ctx.writingProvider),
      ),
    };
  }),
  create: student
    .input(
      z.strictObject({
        termId: z.guid(),
        topic: z.string(),
        type: types,
        placeId: z.guid(),
        capacity: z.number().optional(),
        twoPersonAcknowledged: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const data = await meeting.createMeeting(
        ctx.db,
        ctx.actor,
        check.meetingCreate(input),
      );
      return { data, etag: meeting.etag(data) };
    }),
  join: student
    .input(meetingRef)
    .mutation(({ ctx, input }) =>
      meeting.join(ctx.db, ctx.actor, input.meetingId),
    ),
  leave: student
    .input(meetingRef)
    .mutation(({ ctx, input }) =>
      meeting.leave(ctx.db, ctx.actor, input.meetingId),
    ),
  close: student
    .input(meetingRef)
    .mutation(({ ctx, input }) =>
      meeting.closeMeeting(ctx.db, ctx.actor, input.meetingId),
    ),
  removeMember: student
    .input(meetingRef.extend({ userId: z.guid() }))
    .mutation(({ ctx, input }) =>
      meeting.leave(ctx.db, ctx.actor, input.meetingId, input.userId, true),
    ),
  transferHost: student
    .input(versioned.extend({ userId: z.guid() }))
    .mutation(({ ctx, input }) =>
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
    .mutation(({ ctx, input }) =>
      meeting.cancelConfirmation(
        ctx.db,
        ctx.actor,
        input.meetingId,
        input.expectedVersion ?? null,
      ),
    ),
  proposal: student
    .input(proposalRef)
    .query(({ ctx, input }) =>
      meeting.proposal(ctx.db, ctx.actor, input.meetingId, input.proposalId),
    ),
  accept: student
    .input(proposal)
    .mutation(({ ctx, input }) =>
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
    .mutation(({ ctx, input }) =>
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
    .mutation(({ ctx, input }) =>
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
    .query(({ ctx, input }) =>
      lists.comments(
        ctx.db,
        ctx.actor,
        input.meetingId,
        cursorPage(input, `comments:${ctx.actor.id}:${input.meetingId}`),
      ),
    ),
  comment: student
    .input(meetingRef.extend({ commentId: z.guid() }))
    .query(({ ctx, input }) =>
      meeting.comment(ctx.db, ctx.actor, input.meetingId, input.commentId),
    ),
  addComment: student
    .input(meetingRef.extend({ body: z.string() }))
    .mutation(({ ctx, input }) =>
      meeting.addComment(
        ctx.db,
        ctx.actor,
        input.meetingId,
        check.text(input.body, 1000),
      ),
    ),
  writeDraft: base
    .input(
      meetingRef.extend({
        request: z.discriminatedUnion("kind", [
          z.strictObject({
            kind: z.literal("questions"),
            acknowledged: z.boolean(),
          }),
          z.strictObject({
            kind: z.literal("reflection"),
            acknowledged: z.boolean(),
            notes: z.strictObject({
              experience: z.string(),
              learning: z.string(),
              nextStep: z.string(),
            }),
          }),
        ]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { provider, prompt } = await ctx.run(async (db, actor) => {
        const provider = ctx.writingProvider;
        requireThat(actor, 401, "UNAUTHENTICATED");
        requireThat(actor.role === "student", 403, "FORBIDDEN");
        requireThat(
          provider && canUseWritingAssistant(db, actor, provider),
          404,
          "NOT_FOUND",
        );
        return {
          provider,
          prompt: await prepareWritingPrompt(
            db,
            actor,
            input.meetingId,
            check.writingRequest(input.request),
          ),
        };
      }, false);
      return { text: await provider.generate(prompt) };
    }),
};
