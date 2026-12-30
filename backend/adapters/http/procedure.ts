import "server-only";
import { oo } from "@orpc/openapi";
import { ORPCError, os, ValidationError } from "@orpc/server";
import { z } from "zod";
import { ApiError, messages, requireThat } from "../../kernel/errors";
import {
  type Account,
  type Challenge,
  session,
} from "../../modules/identity/api";
import type { WritingProvider } from "../../modules/meetings/api";
import type { DB, Transaction } from "../../transaction";
import { logError } from "../log";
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
export type Context = Services & {
  raw: string;
  req: Request;
  resHeaders: Headers;
  requestId: string;
};
export function rpcError(error: unknown, ctx: Context) {
  const cause = error instanceof ORPCError ? error.cause : error;
  const path =
    cause instanceof ValidationError ? cause.issues[0]?.path : undefined;
  const row =
    path?.[0] === "meetings" && typeof path[1] === "number"
      ? path[1] + 1
      : undefined;
  const status =
    cause instanceof ApiError
      ? cause.status
      : error instanceof ORPCError
        ? error.status
        : 500;
  const appCode =
    cause instanceof ApiError
      ? cause.code
      : status === 404
        ? "NOT_FOUND"
        : status >= 500
          ? "INTERNAL_ERROR"
          : "INVALID_INPUT";
  const code = codes[status] ?? "INTERNAL_SERVER_ERROR";
  if (appCode === "INTERNAL_ERROR") logError(appCode, ctx.requestId);
  const retryAfter = cause instanceof ApiError ? cause.retryAfter : undefined;
  if (retryAfter) ctx.resHeaders.set("Retry-After", String(retryAfter));
  return new ORPCError(code, {
    status,
    message: messages[appCode] ?? messages.INTERNAL_ERROR,
    data: {
      code,
      httpStatus: status,
      appCode,
      requestId: ctx.requestId,
      row: cause instanceof ApiError ? cause.row : row,
      retryAfter,
    },
  });
}
const codes: Partial<Record<number, string>> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  405: "METHOD_NOT_SUPPORTED",
  409: "CONFLICT",
  412: "PRECONDITION_FAILED",
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  422: "UNPROCESSABLE_CONTENT",
  428: "PRECONDITION_REQUIRED",
  429: "TOO_MANY_REQUESTS",
  503: "SERVICE_UNAVAILABLE",
};

export const limits: Record<string, number> = {
  "meetings.writeDraft": 4096,
  "projects.createMeetings": 32768,
  "projects.publish": 32768,
  "projects.updateNotice": 32768,
  "hostedMeetings.publish": 32768,
  "hostedMeetings.submit": 32768,
};
export const base = os.$context<Context>().use(
  oo.spec(
    async ({ context: ctx, procedure, path, next }) => {
      const mutation = procedure["~orpc"].route.method !== "GET";
      requireThat(
        ctx.req.method === (mutation ? "POST" : "GET"),
        405,
        "INVALID_INPUT",
      );
      function run<T>(
        work: (db: DB, actor: Account | null) => Promise<T>,
        write = mutation,
      ) {
        return ctx.transaction(async (db) => {
          const actor = await session(db, ctx.raw);
          if (mutation && path[0] !== "auth")
            requireThat(actor, 401, "UNAUTHENTICATED");
          if (mutation) checkCsrf(ctx.req, ctx.raw, Boolean(actor));
          return work(db, actor);
        }, write);
      }
      return next({ context: { run } });
    },
    (operation, contract) =>
      contract["~orpc"].route.method === "GET"
        ? operation
        : {
            ...operation,
            parameters: [
              ...(operation.parameters ?? []),
              {
                name: "X-CSRF-Token",
                in: "header",
                required: true,
                description: "GET /auth/csrf에서 반환한 csrfToken",
                schema: { type: "string" },
              },
            ],
          },
  ),
);
export const procedure = base.use(({ context, next }) =>
  context.run(async (db, actor) => next({ context: { db, actor } })),
);
export const authenticated = procedure.use(({ context, next }) => {
  const actor = context.actor;
  requireThat(actor, 401, "UNAUTHENTICATED");
  return next({ context: { actor } });
});
export const student = authenticated.use(({ context, next }) => {
  requireThat(context.actor.role === "student", 403, "FORBIDDEN");
  return next();
});
export const paging = z.strictObject({
  cursor: z.string().min(1).max(2048).optional(),
  limit: z.int().min(1).max(50).optional(),
});
export const meetingRef = z.strictObject({ meetingId: z.guid() });
export const expectedVersion = z.string().max(2048).optional();
