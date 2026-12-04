import type {ApiAction,MeetingActions} from '../../../shared/contracts';

export function cursorQuery(cursor:string|null|undefined) {
  const query=new URLSearchParams();
  if(cursor) query.set('cursor',cursor);
  return query;
}

export class RequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public retryAfter = 0,
    public row?:number,
  ) {
    super(message);
  }
}

async function readResponse(response: Response, fallback: string, retryAfter = 0) {
  const result = await response.json();
  if (!response.ok) {
    throw new RequestError(
      result.error?.message ?? fallback,
      response.status,
      result.error?.code ?? 'INTERNAL_ERROR',
      retryAfter,
      result.error?.row,
    );
  }
  return result;
}

export async function api<T,Actions=MeetingActions>(
  target: string|ApiAction,
  {method:requestedMethod='GET',body,etag,signal}:{method?:string;body?:unknown;etag?:string;signal?:AbortSignal} = {},
): Promise<{data:T;etag:string|null;nextCursor?:string|null;meetingVersion?:string;actions?:Actions}> {
  const path=typeof target==='string'?target:target.href;
  const method=typeof target==='string'?requestedMethod:target.method;
  const base='/api/v1/';
  const href=path.startsWith(base)?path:base+path;
  if(!new URL(href,'http://localhost').pathname.startsWith(base)) throw new Error('Invalid API path');
  const options = {cache: 'no-store', credentials: 'same-origin', signal} as const;
  const headers: Record<string, string> = {};
  const isRead = method === 'GET';

  if (!isRead) {
    const csrf = await fetch('/api/v1/auth/csrf', options);
    const result = await readResponse(csrf, '인증 확인에 실패했습니다.');
    headers['X-CSRF-Token'] = result.csrfToken;
    if (method !== 'DELETE' && body!==undefined) headers['Content-Type'] = 'application/json';
    if (etag) headers['If-Match'] = etag;
  }

  const response = await fetch(href, {
    ...options,
    method,
    headers,
    body: isRead || method === 'DELETE' || body===undefined ? undefined : JSON.stringify(body),
  });
  const meetingVersion=response.headers.get('Meeting-Version');
  const revision=meetingVersion?{meetingVersion}:{};
  if (response.status === 204) return {data: undefined as T, etag: null,...revision};

  const result = await readResponse(
    response,
    '요청에 실패했습니다.',
    Number(response.headers.get('retry-after') ?? 0),
  );
  return {data: result.data as T, etag: response.headers.get('etag'), nextCursor: result.nextCursor,...revision,...(result.actions?{actions:result.actions}:{})};
}
