import "server-only";
import { initTRPC, type TRPC_ERROR_CODE_KEY, TRPCError } from "@trpc/server";
import { z } from "zod";
import { ApiError, messages, requireThat } from "../../kernel/errors";
import {
  type Account,
  type Challenge,
  session,
} from "../../modules/identity/api";
import type { WritingProvider } from "../../modules/meetings/api";
import type { DB, Transaction } from "../../transaction";
import { checkCsrf } from "../security";

const maxBodyBytes = 16384;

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

export type Services = {
  transaction: Transaction;
  sendOtp: (challenge: Challenge) => Promise<void>;
  deliverDeletions: () => Promise<number>;
  writingProvider?: WritingProvider;
};
type Context = Services & {
  raw: string;
  req: Request;
  resHeaders: Headers;
  requestId: string;
};
export const t = initTRPC.context<Context>().create({
  errorFormatter({ shape, error, ctx }) {
    const cause = error.cause instanceof ApiError ? error.cause : undefined;
    const zodPath =
      error.cause instanceof z.ZodError ? error.cause.issues[0]?.path : null;
    const zodRow =
      zodPath?.[0] === "meetings" && typeof zodPath[1] === "number"
        ? zodPath[1] + 1
        : undefined;
    const appCode =
      cause?.code ??
      (error.code === "NOT_FOUND"
        ? "NOT_FOUND"
        : error.code === "INTERNAL_SERVER_ERROR"
          ? "INTERNAL_ERROR"
          : error.code === "UNSUPPORTED_MEDIA_TYPE"
            ? "UNSUPPORTED_MEDIA_TYPE"
            : "INVALID_INPUT");
    return {
      ...shape,
      message: messages[appCode] ?? messages.INTERNAL_ERROR,
      data: {
        code: shape.data.code,
        httpStatus: shape.data.httpStatus,
        appCode,
        requestId: ctx?.requestId,
        row: cause?.row ?? zodRow,
        retryAfter: cause?.retryAfter,
      },
    };
  },
});
const codes: Partial<Record<number, TRPC_ERROR_CODE_KEY>> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  412: "PRECONDITION_FAILED",
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  422: "UNPROCESSABLE_CONTENT",
  428: "PRECONDITION_REQUIRED",
  429: "TOO_MANY_REQUESTS",
  503: "SERVICE_UNAVAILABLE",
};

const limits: Record<string, number> = {
  "meetings.writeDraft": 4096,
  "projects.createMeetings": 32768,
  "projects.publish": 32768,
  "projects.updateNotice": 32768,
  "hostedMeetings.publish": 32768,
  "hostedMeetings.submit": 32768,
};
export const base = t.procedure.use(async ({ ctx, type, path, next }) => {
  const mutation = type === "mutation";
  function run<T>(
    work: (db: DB, actor: Account | null) => Promise<T>,
    write = mutation,
  ) {
    return ctx.transaction(async (db) => {
      const actor = await session(db, ctx.raw);
      if (mutation && !path.startsWith("auth."))
        requireThat(actor, 401, "UNAUTHENTICATED");
      if (mutation) checkCsrf(ctx.req, ctx.raw, Boolean(actor));
      return work(db, actor);
    }, write);
  }
  try {
    // 변경 요청은 크기를 제한하며 한 번만 읽고 tRPC 입력 검증에 넘긴다.
    const parsed = mutation ? await body(ctx.req, limits[path]) : undefined;
    const result = await next({
      ctx: { run },
      ...(mutation ? { getRawInput: async () => parsed } : {}),
    });
    if (!result.ok) throw result.error;
    return result;
  } catch (error) {
    const cause = error instanceof TRPCError ? error.cause : error;
    if (!(cause instanceof ApiError)) throw error;
    if (cause.retryAfter)
      ctx.resHeaders.set("Retry-After", String(cause.retryAfter));
    throw new TRPCError({
      code: codes[cause.status] ?? "INTERNAL_SERVER_ERROR",
      cause,
    });
  }
});
export const procedure = base.use(({ ctx, next }) =>
  ctx.run(async (db, actor) => {
    const result = await next({ ctx: { db, actor } });
    if (!result.ok) throw result.error;
    return result;
  }),
);
export const authenticated = procedure.use(({ ctx, next }) => {
  const actor = ctx.actor;
  requireThat(actor, 401, "UNAUTHENTICATED");
  return next({ ctx: { actor } });
});
export const student = authenticated.use(({ ctx, next }) => {
  requireThat(ctx.actor.role === "student", 403, "FORBIDDEN");
  return next();
});
export const paging = z.strictObject({
  cursor: z.string().min(1).max(2048).optional(),
  limit: z.int().min(1).max(50).optional(),
});
export const meetingRef = z.strictObject({ meetingId: z.guid() });
export const expectedVersion = z.string().max(2048).optional();
