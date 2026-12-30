"use client";
import { createORPCClient, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import type { AppRouter } from "../../../backend/adapters/http/orpc";

import { rpcPrefix, rpcQueries } from "../../../shared/rpc";

export const rpc: RouterClient<AppRouter> = createORPCClient(
  new RPCLink({
    url: () =>
      new URL(rpcPrefix, globalThis.location?.origin ?? "http://localhost"),
    method: (_, path) => (rpcQueries.has(path.join(".")) ? "GET" : "POST"),
    maxUrlLength: Infinity,
    async fetch(request, init) {
      if (request.method === "POST") {
        const { csrfToken } = await rpc.auth.csrf(undefined, {
          signal: request.signal,
        });
        request.headers.set("X-CSRF-Token", csrfToken);
      }
      return fetch(request, {
        ...init,
        cache: "no-store",
        credentials: "same-origin",
      });
    },
  }),
);
export const orpc = createTanstackQueryUtils(rpc);
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // 화면을 옮겼다 돌아오면 마지막 결과를 먼저 보여 주고 백그라운드에서 다시 조회한다.
            // 서버 렌더링에서는 GC 타이머를 남기지 않도록 Infinity를 사용한다.
            // 계정이 바뀌면 레이아웃이 QueryProvider를 새로 만들어 캐시도 함께 비운다.
            gcTime: typeof window === "undefined" ? Infinity : 5 * 60 * 1000,
            retry: false,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
          },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

export class RequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public retryAfter = 0,
    public row?: number,
  ) {
    super(message);
  }
}

export function requestError(error: unknown) {
  if (error instanceof RequestError) return error;
  if (error instanceof ORPCError && error.data)
    return new RequestError(
      error.message,
      error.status,
      error.data.appCode,
      error.data.retryAfter,
      error.data.row,
    );
  return new Error("연결에 실패했습니다. 다시 시도해주세요.");
}
