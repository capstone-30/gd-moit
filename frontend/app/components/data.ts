"use client";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import type { inferRouterInputs } from "@trpc/server";
import { useCallback, useMemo, useState } from "react";
import type { AppRouter } from "../../../backend/adapters/http/trpc";
import { RequestError, requestError, rpc, useTRPC } from "./trpc";

export async function loadAccountContext(signal: AbortSignal) {
  const [c, me] = await Promise.all([
    rpc.configuration.query(undefined, { signal }),
    rpc.me.query(undefined, { signal }),
  ]);
  return { c, me };
}
export async function loadAvailabilityContext(signal: AbortSignal) {
  const context = await loadAccountContext(signal);
  const times = context.c.term
    ? await rpc.availability.byTerm.query(
        { termId: context.c.term.id },
        { signal },
      )
    : null;
  return { ...context, times };
}

function hideData(error: Error | undefined) {
  return (
    error instanceof RequestError && [401, 403, 404].includes(error.status)
  );
}

export function useQueryState<T, E>(query: UseQueryResult<T, E>) {
  const error = useMemo(
    () => (query.error ? requestError(query.error) : undefined),
    [query.error],
  );
  const { refetch } = query;
  const reload = useCallback(() => {
    void refetch();
  }, [refetch]);
  return {
    data: hideData(error) ? undefined : query.data,
    error,
    loading: query.isFetching || query.isPending,
    reload,
  };
}

function usePages() {
  const [pages, setPages] = useState<(string | null)[]>([null]);
  const reset = useCallback(() => setPages([null]), []);
  return { pages, setPages, cursor: pages.at(-1), reset };
}

export const queryOptions = { trpc: { abortOnUnmount: true } };
export function useConfiguration() {
  const trpc = useTRPC();
  return useQueryState(
    useQuery(trpc.configuration.queryOptions(undefined, queryOptions)),
  );
}
export function useSavedAvailability() {
  const trpc = useTRPC();
  return useQueryState(
    useQuery(trpc.availability.history.queryOptions(undefined, queryOptions)),
  );
}
export function useAccountContext() {
  return useQueryState(
    useQuery({
      queryKey: ["accountContext"],
      queryFn: ({ signal }) => loadAccountContext(signal),
    }),
  );
}
export function useAvailabilityContext() {
  return useQueryState(
    useQuery({
      queryKey: ["availabilityContext"],
      queryFn: ({ signal }) => loadAvailabilityContext(signal),
    }),
  );
}

type Inputs = inferRouterInputs<AppRouter>;
export function useMeetings(input: Omit<Inputs["meetings"]["list"], "cursor">) {
  const trpc = useTRPC();
  const pagination = usePages();
  const state = useQueryState(
    useQuery(
      trpc.meetings.list.queryOptions(
        { ...input, cursor: pagination.cursor ?? undefined },
        queryOptions,
      ),
    ),
  );
  return { ...state, ...pagination };
}
export function useHostedMeetings(
  input: Omit<Inputs["hostedMeetings"]["list"], "cursor">,
) {
  const trpc = useTRPC();
  const pagination = usePages();
  const state = useQueryState(
    useQuery(
      trpc.hostedMeetings.list.queryOptions(
        { ...input, cursor: pagination.cursor ?? undefined },
        queryOptions,
      ),
    ),
  );
  return { ...state, ...pagination };
}
export function useProjects() {
  const trpc = useTRPC();
  const pagination = usePages();
  const state = useQueryState(
    useQuery(
      trpc.projects.list.queryOptions(
        { cursor: pagination.cursor ?? undefined },
        queryOptions,
      ),
    ),
  );
  return { ...state, ...pagination };
}
export function useProjectNotices(projectId: string) {
  const trpc = useTRPC();
  const pagination = usePages();
  const state = useQueryState(
    useQuery(
      trpc.projects.notices.queryOptions(
        { projectId, cursor: pagination.cursor ?? undefined },
        queryOptions,
      ),
    ),
  );
  return { ...state, ...pagination };
}
export function useHostedNotices(meetingId: string) {
  const trpc = useTRPC();
  const pagination = usePages();
  const state = useQueryState(
    useQuery(
      trpc.hostedMeetings.notices.queryOptions(
        { meetingId, cursor: pagination.cursor ?? undefined },
        queryOptions,
      ),
    ),
  );
  return { ...state, ...pagination };
}
export function useMeetingComments(meetingId: string) {
  const trpc = useTRPC();
  const pagination = usePages();
  const state = useQueryState(
    useQuery(
      trpc.meetings.comments.queryOptions(
        { meetingId, cursor: pagination.cursor ?? undefined },
        queryOptions,
      ),
    ),
  );
  return { ...state, ...pagination };
}
export function useBlocks() {
  const trpc = useTRPC();
  const pagination = usePages();
  const state = useQueryState(
    useQuery(
      trpc.safety.blocks.queryOptions(
        { cursor: pagination.cursor ?? undefined },
        queryOptions,
      ),
    ),
  );
  return { ...state, ...pagination };
}
