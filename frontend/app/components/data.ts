"use client";
import type { InferRouterInputs } from "@orpc/server";
import {
  type UseQueryOptions,
  type UseQueryResult,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import type { AppRouter } from "../../../backend/adapters/http/orpc";
import { orpc, RequestError, requestError, rpc } from "./orpc";

export async function loadAccountContext(signal: AbortSignal) {
  const [c, me] = await Promise.all([
    rpc.configuration(undefined, { signal }),
    rpc.me(undefined, { signal }),
  ]);
  return { c, me };
}
export async function loadAvailabilityContext(signal: AbortSignal) {
  const context = await loadAccountContext(signal);
  const times = context.c.term
    ? await rpc.availability.byTerm({ termId: context.c.term.id }, { signal })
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

function usePagedQuery<T>(
  options: (cursor: string | undefined) => UseQueryOptions<T>,
) {
  const [pages, setPages] = useState<(string | null)[]>([null]);
  const reset = useCallback(() => setPages([null]), []);
  const state = useQueryState(useQuery(options(pages.at(-1) ?? undefined)));
  return { ...state, pages, setPages, reset };
}

export function useConfiguration() {
  return useQueryState(useQuery(orpc.configuration.queryOptions()));
}
export function useSavedAvailability() {
  return useQueryState(useQuery(orpc.availability.history.queryOptions()));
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

type Inputs = InferRouterInputs<AppRouter>;
export function useMeetings(input: Omit<Inputs["meetings"]["list"], "cursor">) {
  return usePagedQuery((cursor) =>
    orpc.meetings.list.queryOptions({
      input: { ...input, cursor },
    }),
  );
}
export function useHostedMeetings(
  input: Omit<Inputs["hostedMeetings"]["list"], "cursor">,
) {
  return usePagedQuery((cursor) =>
    orpc.hostedMeetings.list.queryOptions({
      input: { ...input, cursor },
    }),
  );
}
export function useHostedOverview() {
  return useQueryState(useQuery(orpc.hostedMeetings.overview.queryOptions()));
}
// 화면을 바꾸지 않고 최신 현황을 다시 불러온다. 결과는 홈 화면에도 반영된다.
export function useFetchHostedOverview() {
  const client = useQueryClient();
  return useCallback(
    () => client.fetchQuery(orpc.hostedMeetings.overview.queryOptions()),
    [client],
  );
}
export function useProject(projectId: string) {
  return useQueryState(
    useQuery(orpc.projects.detail.queryOptions({ input: { projectId } })),
  );
}
export function useHostedMeeting(meetingId: string) {
  return useQueryState(
    useQuery(orpc.hostedMeetings.detail.queryOptions({ input: { meetingId } })),
  );
}
// 공지와 모임 등록은 진행 단계, 제출 현황, 프로젝트 집계를 함께 바꾸므로 담당자 조회를 모두 다시 불러온다.
export function useRefreshHosted() {
  const client = useQueryClient();
  return useCallback(() => {
    void client.invalidateQueries({ queryKey: orpc.hostedMeetings.key() });
    void client.invalidateQueries({ queryKey: orpc.projects.key() });
  }, [client]);
}
export function useProjects() {
  return usePagedQuery((cursor) =>
    orpc.projects.list.queryOptions({
      input: { cursor },
    }),
  );
}
export function useProjectNotices(projectId: string) {
  return usePagedQuery((cursor) =>
    orpc.projects.notices.queryOptions({
      input: { projectId, cursor },
    }),
  );
}
export function useHostedNotices(meetingId: string) {
  return usePagedQuery((cursor) =>
    orpc.hostedMeetings.notices.queryOptions({
      input: { meetingId, cursor },
    }),
  );
}
export function useMeetingComments(meetingId: string) {
  return usePagedQuery((cursor) =>
    orpc.meetings.comments.queryOptions({
      input: { meetingId, cursor },
    }),
  );
}
export function useBlocks() {
  return usePagedQuery((cursor) =>
    orpc.safety.blocks.queryOptions({
      input: { cursor },
    }),
  );
}
