"use client";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import type { inferRouterInputs } from "@trpc/server";
import { useCallback, useEffect, useMemo, useState } from "react";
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

function useQueryState<T, E>(query: UseQueryResult<T, E>) {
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

const options = { trpc: { abortOnUnmount: true } };
export function useConfiguration() {
  const trpc = useTRPC();
  return useQueryState(
    useQuery(trpc.configuration.queryOptions(undefined, options)),
  );
}
export function useSavedAvailability() {
  const trpc = useTRPC();
  return useQueryState(
    useQuery(trpc.availability.history.queryOptions(undefined, options)),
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
        options,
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
        options,
      ),
    ),
  );
  return { ...state, ...pagination };
}

export function useData<T>(
  load: (signal: AbortSignal) => Promise<T>,
  revision = 0,
) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: version과 revision이 바뀌면 같은 요청을 다시 보낸다.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError(undefined);
    load(signal)
      .then((value) => {
        if (signal.aborted) return;
        setData(value);
      })
      .catch((error) => {
        if (signal.aborted) return;
        const failure = requestError(error);
        setError(failure);
        if (hideData(failure)) setData(undefined);
      })
      .finally(() => {
        if (signal.aborted) return;
        setLoading(false);
      });
    return () => controller.abort();
  }, [load, version, revision]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, error, loading, reload };
}
export function usePages() {
  const [pages, setPages] = useState<(string | null)[]>([null]);
  const reset = useCallback(() => setPages([null]), []);
  return { pages, setPages, cursor: pages.at(-1), reset };
}
export function usePaginatedData<T>(
  query: (
    cursor: string | undefined,
    signal: AbortSignal,
  ) => Promise<{ data: T[]; nextCursor: string | null }>,
  revision = 0,
) {
  const pagination = usePages();
  const load = useCallback(
    (signal: AbortSignal) => query(pagination.cursor ?? undefined, signal),
    [query, pagination.cursor],
  );
  return { ...useData(load, revision), ...pagination };
}
