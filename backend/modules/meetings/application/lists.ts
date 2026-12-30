import { type Page, paginate } from "../../../kernel/pagination";
import { acceptsMembers, meetingSummary } from "../domain/meetings";
import {
  type Actor,
  commentView,
  getMeeting,
  members,
  publicProfile,
  requireMember,
} from "./meetings";
import type { DB } from "../../../transaction";
export async function listMeetings(
  db: DB,
  actor: Actor,
  filter: { type: string | null; membership: string },
  p: Page,
) {
  const rows = (
    await db.lists.listVisibleMeetings([
      actor.school_id,
      filter.type,
      actor.id,
      filter.membership,
      p.after?.at ?? null,
      p.after?.id ?? null,
      filter.membership === "unjoined" ? (p.after?.rank ?? 0) : 0,
      p.limit + 1,
    ])
  ).rows;
  const page = paginate(rows, p, (m) =>
    meetingSummary(m, {
      memberCount: m.member_count,
      isMember: m.is_member,
      overlapsMyAvailability: m.is_overlapping,
      canJoin:
        m.is_member ||
        (acceptsMembers(m, m.member_count, m.is_overlapping) &&
          !m.has_conflict),
    }),
  );
  return {
    ...page,
    ...(filter.membership === "joined" && !p.after
      ? { pendingCount: rows[0]?.pending_count ?? 0 }
      : {}),
  };
}
export async function comments(db: DB, actor: Actor, id: string, p: Page) {
  await getMeeting(db, actor, id);
  requireMember(await members(db, id), actor);
  const rows = (
    await db.lists.listComments([
      id,
      p.after?.at ?? null,
      p.after?.id ?? null,
      p.limit + 1,
    ])
  ).rows;
  return paginate(rows, p, (c) => commentView(c, actor.id));
}
export async function blocks(db: DB, actor: Actor, p: Page) {
  const rows = (
    await db.lists.listBlockedUsers([
      actor.id,
      p.after?.at ?? null,
      p.after?.id ?? null,
      p.limit + 1,
    ])
  ).rows;
  return paginate(rows, p, (b) => ({
    userId: b.id,
    profile: publicProfile(b),
    createdAt: b.created_at.toISOString(),
  }));
}
