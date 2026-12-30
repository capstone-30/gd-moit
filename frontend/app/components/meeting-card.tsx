import type { ReactNode } from "react";
import AppLink from "./app-link";
import { CapacityDots } from "./client";

export function MeetingCardFrame({
  title,
  href,
  badge,
  capacity,
  memberCount,
  place,
  schedule,
  children,
}: {
  title: string;
  href: string;
  badge: string;
  capacity: number;
  memberCount: number;
  place: ReactNode;
  schedule: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="meeting-card">
      <div className="meeting-card-top">
        <span className="badge">{badge}</span>
        <CapacityDots capacity={capacity} memberCount={memberCount} />
      </div>
      <h3>
        <AppLink className="meeting-card-link" href={href}>
          {title}
        </AppLink>
      </h3>
      {children}
      <dl className="meeting-facts">
        <div>
          <dt>장소</dt>
          <dd>{place}</dd>
        </div>
        <div>
          <dt>일정</dt>
          <dd>{schedule}</dd>
        </div>
      </dl>
    </li>
  );
}
