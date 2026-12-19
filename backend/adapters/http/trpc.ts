import "server-only";
import { randomUUID } from "node:crypto";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { z } from "zod";
import * as auth from "../../application/auth";
import { configuration } from "../../application/configuration";
import * as lists from "../../application/lists";
import * as profile from "../../application/profile";
import * as safety from "../../application/safety";
import { requireThat } from "../../domain/errors";
import { logError } from "../log";
import { cookie, cookieHeader, csrfFor, preauth } from "../security";
import { hostedMeetings, projects } from "./hosted";
import * as check from "./input";
import { meetings } from "./meetings";
import { cursorPage } from "./pagination";
import {
  authenticated,
  base,
  paging,
  procedure,
  type Services,
  student,
  t,
} from "./procedure";

const clearSession = () => cookieHeader("moit_session", "", 0);
const userRef = z.strictObject({ userId: z.guid() });
export const appRouter = t.router({
  configuration: procedure
    .input(z.void())
    .query(({ ctx }) => configuration(ctx.db)),
  me: authenticated
    .input(z.void())
    .query(({ ctx }) => profile.me(ctx.db, ctx.actor)),
  auth: {
    csrf: procedure.input(z.void()).query(({ ctx }) => {
      const binding = ctx.actor ? ctx.raw : preauth();
      if (!ctx.actor)
        ctx.resHeaders.append(
          "Set-Cookie",
          cookieHeader("moit_preauth", binding, 600),
        );
      return { csrfToken: csrfFor(binding) };
    }),
    issueOtp: base
      .input(z.strictObject({ email: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const { otp, demo } = await ctx.run(async (db) => ({
          otp: await auth.issueOtp(
            db,
            check.text(input.email, 254),
            ctx.req.headers.get("x-real-ip") ?? "unavailable",
          ),
          demo: db.runtime.demoEnabled,
        }));
        await ctx.sendOtp(otp);
        return {
          challengeId: otp.id,
          expiresIn: 600,
          retryAfter: 60,
          ...(demo ? { demoCode: otp.code } : {}),
        };
      }),
    login: base
      .input(
        z.strictObject({
          challengeId: z.guid(),
          code: z
            .string()
            .trim()
            .regex(/^\d{6}$/),
          privacyVersion: z.string(),
          privacyAcknowledged: z.boolean().refine((value) => value),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.run(async (db) => {
          const login = await auth.login(db, {
            challengeId: input.challengeId,
            code: input.code,
            privacyVersion: check.text(input.privacyVersion, 100),
          });
          if (login.error) return { error: login.error };
          return { user: await profile.me(db, login.user), token: login.token };
        });
        // 오입력 횟수와 인증번호 폐기가 커밋된 뒤 오류를 전달한다.
        if (result.error) throw result.error;
        ctx.resHeaders.append(
          "Set-Cookie",
          cookieHeader("moit_session", result.token, 604800),
        );
        ctx.resHeaders.append(
          "Set-Cookie",
          cookieHeader("moit_preauth", "", 0),
        );
        return { user: result.user };
      }),
    logout: base.input(z.void()).mutation(async ({ ctx }) => {
      await ctx.run((db) => auth.logout(db, ctx.raw));
      ctx.resHeaders.append("Set-Cookie", clearSession());
    }),
  },
  account: {
    update: student
      .input(
        z
          .strictObject({
            displayName: z.string().nullable(),
            department: z.string().nullable(),
            entryYear: z.number().nullable(),
            interests: z.array(z.string()).nullable(),
            optionalProfileConsent: z.boolean(),
          })
          .partial(),
      )
      .mutation(({ ctx, input }) =>
        profile.updateProfile(ctx.db, ctx.actor, check.profileUpdate(input)),
      ),
    delete: base.input(z.void()).mutation(async ({ ctx }) => {
      await ctx.run(async (db, actor) => {
        requireThat(actor, 401, "UNAUTHENTICATED");
        await profile.deleteAccount(db, actor);
      });
      ctx.resHeaders.append("Set-Cookie", clearSession());
      try {
        await ctx.deliverDeletions();
      } catch {
        logError("DELETION_DELIVERY_PENDING", ctx.requestId);
      }
    }),
  },
  availability: {
    history: student
      .input(z.void())
      .query(({ ctx }) => profile.savedAvailability(ctx.db, ctx.actor)),
    byTerm: student
      .input(z.strictObject({ termId: z.guid() }))
      .query(({ ctx, input }) =>
        profile.availability(ctx.db, ctx.actor, input.termId),
      ),
    save: student
      .input(z.strictObject({ termId: z.guid(), slots: z.array(z.number()) }))
      .mutation(({ ctx, input }) =>
        profile.saveAvailability(
          ctx.db,
          ctx.actor,
          input.termId,
          check.slots(input.slots),
        ),
      ),
  },
  safety: {
    blocks: student
      .input(paging)
      .query(({ ctx, input }) =>
        lists.blocks(
          ctx.db,
          ctx.actor,
          cursorPage(input, `blocks:${ctx.actor.id}`),
        ),
      ),
    block: student
      .input(userRef)
      .mutation(({ ctx, input }) =>
        safety.block(ctx.db, ctx.actor, input.userId, false),
      ),
    unblock: student
      .input(userRef)
      .mutation(({ ctx, input }) =>
        safety.block(ctx.db, ctx.actor, input.userId, true),
      ),
    report: student
      .input(
        z.strictObject({
          targetType: z.enum(["user", "meeting"]),
          targetId: z.guid(),
          reason: z.string(),
        }),
      )
      .mutation(({ ctx, input }) =>
        safety.report(ctx.db, ctx.actor, {
          ...input,
          reason: check.text(input.reason, 1000),
        }),
      ),
    receipt: student
      .input(z.strictObject({ reportId: z.guid() }))
      .query(({ ctx, input }) =>
        safety.reportReceipt(ctx.db, ctx.actor, input.reportId),
      ),
  },
  meetings,
  hostedMeetings,
  projects,
});
export type AppRouter = typeof appRouter;
export function createHandler(services: Services) {
  return (req: Request) => {
    const requestId = randomUUID();
    return fetchRequestHandler({
      endpoint: "/api/trpc",
      req,
      router: appRouter,
      allowBatching: false,
      createContext: ({ resHeaders }) => ({
        ...services,
        req,
        resHeaders,
        raw: cookie(req, "moit_session"),
        requestId,
      }),
      responseMeta: () => ({ headers: { "Cache-Control": "no-store" } }),
      onError({ error }) {
        if (error.code === "INTERNAL_SERVER_ERROR")
          logError("INTERNAL_ERROR", requestId);
      },
    });
  };
}
