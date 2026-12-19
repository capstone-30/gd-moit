"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpLink, isTRPCClientError } from "@trpc/client";
import { createTRPCContext } from "@trpc/tanstack-react-query";
import { type ReactNode, useState } from "react";
import type { AppRouter } from "../../../backend/adapters/http/trpc";

export const rpc = createTRPCClient<AppRouter>({
  links: [
    httpLink({
      url: "/api/trpc",
      async headers({ op }): Promise<Record<string, string>> {
        if (op.type !== "mutation") return {};
        const { csrfToken } = await rpc.auth.csrf.query(undefined, {
          signal: op.signal ?? undefined,
        });
        return { "X-CSRF-Token": csrfToken };
      },
      fetch: (url, options) =>
        fetch(url, {
          ...options,
          cache: "no-store",
          credentials: "same-origin",
        }),
    }),
  ],
});
const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>();

export { useTRPC };

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            gcTime: 0,
            retry: false,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <TRPCProvider trpcClient={rpc} queryClient={client}>
        {children}
      </TRPCProvider>
    </QueryClientProvider>
  );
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
  if (isTRPCClientError<AppRouter>(error) && error.data)
    return new RequestError(
      error.message,
      error.data.httpStatus,
      error.data.appCode,
      error.data.retryAfter,
      error.data.row,
    );
  return new Error("연결에 실패했습니다. 다시 시도해주세요.");
}
