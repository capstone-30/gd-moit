import "server-only";
import { randomUUID } from "node:crypto";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { OpenAPIReferencePlugin } from "@orpc/openapi/plugins";
import { RPCHandler } from "@orpc/server/fetch";
import type { StandardHandlerOptions } from "@orpc/server/standard";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import { z } from "zod";
import { rpcPrefix } from "../../../shared/rpc";
import { ApiError, requireThat } from "../../kernel/errors";
import { cursorPage } from "../../kernel/pagination";
import { configuration } from "../../modules/campus/api";
import * as auth from "../../modules/identity/api";
import * as safety from "../../modules/meetings/api";
import * as profile from "../../modules/profile/api";
import { logError } from "../log";
import { cookie, cookieHeader, csrfFor, preauth } from "../security";
import { hostedMeetings, projects } from "./hosted";
import { meetings } from "./meetings";
import {
  authenticated,
  base,
  body,
  type Context,
  limits,
  paging,
  procedure,
  rpcError,
  type Services,
  student,
} from "./procedure";
import { profileUpdateSchema, slotsSchema, textSchema } from "./schemas";

const clearSession = () => cookieHeader("moit_session", "", 0);
const userRef = z.strictObject({ userId: z.guid() });
const emptyQuery = z.strictObject({}).optional();
export const appRouter = {
  configuration: procedure
    .input(emptyQuery)
    .route({ method: "GET" })
    .handler(({ context: ctx }) => configuration(ctx.db)),
  me: authenticated
    .input(emptyQuery)
    .route({ method: "GET" })
    .handler(({ context: ctx }) => profile.me(ctx.db, ctx.actor)),
  auth: {
    csrf: procedure
      .input(emptyQuery)
      .output(z.object({ csrfToken: z.string() }))
      .route({ method: "GET" })
      .handler(({ context: ctx }) => {
        const binding = ctx.actor ? ctx.raw : preauth();
        if (!ctx.actor)
          ctx.resHeaders.append(
            "Set-Cookie",
            cookieHeader("moit_preauth", binding, 600),
          );
        return { csrfToken: csrfFor(binding) };
      }),
    issueOtp: base
      .input(z.strictObject({ email: textSchema(254) }))
      .handler(async ({ context: ctx, input }) => {
        const { otp, demo } = await ctx.run(async (db) => ({
          otp: await auth.issueOtp(
            db,
            input.email,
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
          privacyVersion: textSchema(100),
          privacyAcknowledged: z.boolean().refine((value) => value),
        }),
      )
      .handler(async ({ context: ctx, input }) => {
        const result = await ctx.run(async (db) => {
          const login = await auth.login(db, {
            challengeId: input.challengeId,
            code: input.code,
            privacyVersion: input.privacyVersion,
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
    logout: base.input(z.void()).handler(async ({ context: ctx }) => {
      await ctx.run((db) => auth.logout(db, ctx.raw));
      ctx.resHeaders.append("Set-Cookie", clearSession());
    }),
  },
  account: {
    update: student
      .input(profileUpdateSchema)
      .handler(({ context: ctx, input }) =>
        profile.updateProfile(ctx.db, ctx.actor, input),
      ),
    delete: base.input(z.void()).handler(async ({ context: ctx }) => {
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
      .input(emptyQuery)
      .route({ method: "GET" })
      .handler(({ context: ctx }) =>
        profile.savedAvailability(ctx.db, ctx.actor),
      ),
    byTerm: student
      .input(z.strictObject({ termId: z.guid() }))
      .route({ method: "GET" })
      .handler(({ context: ctx, input }) =>
        profile.availability(ctx.db, ctx.actor, input.termId),
      ),
    save: student
      .input(z.strictObject({ termId: z.guid(), slots: slotsSchema }))
      .handler(({ context: ctx, input }) =>
        profile.saveAvailability(ctx.db, ctx.actor, input.termId, input.slots),
      ),
  },
  safety: {
    blocks: student
      .input(paging)
      .route({ method: "GET" })
      .handler(({ context: ctx, input }) =>
        safety.blocks(ctx.db, ctx.actor, cursorPage(input)),
      ),
    block: student
      .input(userRef)
      .handler(({ context: ctx, input }) =>
        safety.block(ctx.db, ctx.actor, input.userId, false),
      ),
    unblock: student
      .input(userRef)
      .handler(({ context: ctx, input }) =>
        safety.block(ctx.db, ctx.actor, input.userId, true),
      ),
    report: student
      .input(
        z.strictObject({
          targetType: z.enum(["user", "meeting"]),
          targetId: z.guid(),
          reason: textSchema(1000),
        }),
      )
      .handler(({ context: ctx, input }) =>
        safety.report(ctx.db, ctx.actor, input),
      ),
    receipt: student
      .input(z.strictObject({ reportId: z.guid() }))
      .route({ method: "GET" })
      .handler(({ context: ctx, input }) =>
        safety.reportReceipt(ctx.db, ctx.actor, input.reportId),
      ),
  },
  meetings,
  hostedMeetings,
  projects,
};
export type AppRouter = typeof appRouter;
const requestLimits: NonNullable<
  StandardHandlerOptions<Context>["interceptors"]
>[number] = async ({ request, context, next, ...options }) => {
  try {
    const path = request.url.pathname
      .slice((options.prefix?.length ?? 0) + 1)
      .replace(/\/$/, "")
      .replaceAll("/", ".");
    requireThat(!path.includes(","), 400, "INVALID_INPUT");
    const parsed =
      request.method === "POST"
        ? await body(context.req, limits[path])
        : undefined;
    return await next({
      ...options,
      context,
      request: { ...request, body: async () => parsed },
    });
  } catch (error) {
    throw rpcError(error, context);
  }
};

const handler = new RPCHandler(appRouter, { interceptors: [requestLimits] });
const referencePrefix = "/api/reference";
const referenceHandler = new OpenAPIHandler(appRouter, {
  interceptors: [requestLimits],
  clientInterceptors: [
    ({ context, input, next, ...options }) => {
      // HTTP query values are strings. Pagination is the only numeric GET input.
      if (
        context.req.method === "GET" &&
        input &&
        typeof input === "object" &&
        "limit" in input &&
        typeof input.limit === "string" &&
        /^\d+$/.test(input.limit)
      )
        input = { ...input, limit: Number(input.limit) };
      return next({ ...options, context, input });
    },
  ],
  plugins: [
    new OpenAPIReferencePlugin({
      docsTitle: "모잇 API",
      specPath: "/openapi.json",
      schemaConverters: [new ZodToJsonSchemaConverter()],
      docsScriptUrl:
        "https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.89.0/dist/browser/standalone.min.js",
      docsConfig: { persistAuth: false, telemetry: false },
      specGenerateOptions: {
        info: { title: "모잇 API", version: "0.1.0" },
        servers: [{ url: referencePrefix }],
      },
    }),
  ],
});
export function createHandler(services: Services) {
  return async (req: Request) => {
    const pathname = new URL(req.url).pathname;
    const reference =
      pathname === referencePrefix ||
      pathname.startsWith(`${referencePrefix}/`);
    if (reference && process.env.NODE_ENV !== "development")
      return new Response(null, { status: 404 });
    const context = {
      ...services,
      req,
      resHeaders: new Headers(),
      raw: cookie(req, "moit_session"),
      requestId: randomUUID(),
    };
    let { response } = await (reference ? referenceHandler : handler).handle(
      req,
      {
        prefix: reference ? referencePrefix : rpcPrefix,
        context,
      },
    );
    if (!response) {
      const error = rpcError(new ApiError(404, "NOT_FOUND"), context).toJSON();
      response = Response.json(reference ? error : { json: error }, {
        status: 404,
      });
    }
    response.headers.set("Cache-Control", "no-store");
    for (const [key, value] of context.resHeaders)
      response.headers.append(key, value);
    return response;
  };
}
