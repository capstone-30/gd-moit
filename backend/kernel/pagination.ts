import { ApiError, requireThat } from "./errors";

export type Page = {
  limit: number;
  after: null | { at: string; id: string; rank?: number; keys?: string[] };
};
type CursorRow = {
  id: string;
  cursor_at: string;
  cursor_rank?: number;
  cursor_keys?: string[];
};

// 목록 쿼리가 만드는 시각(소수점 아래 6자리 UTC)과 UUID만 받는다. 형식만 맞고 없는 날짜는 DB 변환에서 실패하므로 함께 거른다.
const cursorTime = /^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,6})?Z$/,
  cursorId = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
function isCursorTime(value: string) {
  return (
    cursorTime.test(value) &&
    new Date(value).toISOString().slice(0, 19) === value.slice(0, 19)
  );
}

export function cursor(at: string, id: string, rank?: number, keys?: string[]) {
  const bytes = new TextEncoder().encode(
    JSON.stringify({ at, id, rank, keys }),
  );
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function cursorPage({
  limit = 20,
  cursor: encoded,
}: {
  limit?: number;
  cursor?: string | null;
}): Page {
  let after = null;
  if (encoded) {
    try {
      requireThat(
        encoded.length <= 2048 && /^[\w-]+$/.test(encoded),
        400,
        "INVALID_INPUT",
      );
      const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
      const bytes = Uint8Array.from(atob(base64), (character) =>
        character.charCodeAt(0),
      );
      const parsed = JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      );
      requireThat(
        typeof parsed.at === "string" &&
          isCursorTime(parsed.at) &&
          typeof parsed.id === "string" &&
          cursorId.test(parsed.id),
        400,
        "INVALID_INPUT",
      );
      requireThat(
        parsed.rank === undefined || parsed.rank === 0 || parsed.rank === 1,
        400,
        "INVALID_INPUT",
      );
      requireThat(
        parsed.keys === undefined ||
          (Array.isArray(parsed.keys) &&
            parsed.keys.length === 3 &&
            parsed.keys.every(
              (key: unknown) =>
                typeof key === "string" &&
                key.length <= 200 &&
                !key.includes("\0"),
            )),
        400,
        "INVALID_INPUT",
      );
      after = {
        at: parsed.at,
        ...(parsed.keys === undefined ? {} : { keys: parsed.keys }),
        id: parsed.id,
        ...(parsed.rank === undefined ? {} : { rank: parsed.rank }),
      };
    } catch {
      throw new ApiError(400, "INVALID_INPUT");
    }
  }
  return { limit, after };
}

export function paginate<T extends CursorRow, U>(
  rows: T[],
  p: Page,
  map: (row: T) => U,
) {
  const data = rows.slice(0, p.limit),
    last = data.at(-1);
  return {
    data: data.map(map),
    nextCursor:
      rows.length > p.limit && last
        ? cursor(last.cursor_at, last.id, last.cursor_rank, last.cursor_keys)
        : null,
  };
}
