import { ApiError, requireThat } from "./errors";

export type Page = {
  limit: number;
  after: null | { at: string; id: string; rank?: number };
};
type CursorRow = { id: string; cursor_at: string; cursor_rank?: number };

const toBase64Url = (value: string) =>
  btoa(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromBase64Url = (value: string) => {
  const padded = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  return atob(padded);
};

export function cursor(at: string, id: string, rank?: number) {
  return toBase64Url(JSON.stringify({ at, id, rank }));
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
      requireThat(encoded.length <= 2048, 400, "INVALID_INPUT");
      const parsed = JSON.parse(fromBase64Url(encoded));
      requireThat(
        typeof parsed.at === "string" &&
          /^\d{4}-\d\d-\d\dT/.test(parsed.at) &&
          !Number.isNaN(Date.parse(parsed.at)) &&
          typeof parsed.id === "string" &&
          /^[0-9a-f-]{36}$/.test(parsed.id),
        400,
        "INVALID_INPUT",
      );
      requireThat(
        parsed.rank === undefined || parsed.rank === 0 || parsed.rank === 1,
        400,
        "INVALID_INPUT",
      );
      after = {
        at: parsed.at,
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
        ? cursor(last.cursor_at, last.id, last.cursor_rank)
        : null,
  };
}
