import type { AccountRole } from "./account";
import type { DocumentRequirements } from "./activity-documents";
import type { HostedActivityType } from "./hosted-activities";
import type { MeetingType } from "./meeting-types";

export type HostedMeetingSummary = {
  id: string;
  title: string;
  projectId?: string;
  projectTitle?: string;
  activityType?: HostedActivityType;
  documentRequirements?: DocumentRequirements;
  date: string | null;
  slot: number | null;
  place: string | null;
  capacity: number;
  memberCount: number;
  isMember: boolean;
  submittedCount?: number;
};
export type SavedAvailability = {
  termId: string;
  name: string;
  startsOn: string;
  endsOn: string;
  slots: number[];
  termSlots: Slot[];
};

export type Config = {
  demoAccounts?: readonly { email: string; role: AccountRole; label: string }[];
  school: null | {
    id: string;
    name: string;
    timezone: string;
    departments: string[];
    entryYears: number[];
  };
  term: null | { id: string; startsOn: string; endsOn: string; slots: Slot[] };
  places: { id: string; name: string }[];
  registrationAvailable: boolean;
  privacyVersion: string | null;
  privacyNotice: Record<string, unknown> | null;
};
export type Slot = { slot: number; startsAt: string; endsAt: string };
export type Profile = {
  department: string | null;
  entryYear: number | null;
  interests: string[];
};
export type Me = Profile & {
  role: AccountRole;
  id: string;
  email: string;
  displayName: string | null;
  optionalProfileConsent: boolean;
  creationRestricted: boolean;
};
export type MeetingSummary = {
  id: string;
  topic: string;
  type: MeetingType;
  place: { id: string; name: string };
  capacity: number;
  memberCount: number;
  state: string;
  confirmation: null | { date: string; slot: number; source: string };
  overlapsMyAvailability: boolean;
  canJoin: boolean;
  expiresAt: string;
  version: number;
  isMember: boolean;
};
export type NearIntersection = {
  slots: number[];
  availableCount: number;
  memberCount: number;
};
export type Meeting = MeetingSummary & {
  termId: string;
  term: Config["term"];
  hostId: string;
  members: {
    userId: string;
    memberNo: number;
    isHost: boolean;
    profile: Profile;
  }[];
  intersectionSlots?: number[];
  nearIntersection?: NearIntersection | null;
  proposal?: null | {
    id: string;
    date: string;
    slot: number;
    acceptedMemberNos: number[];
    myAccepted: boolean;
  };
};
export type Availability = { registered: boolean; slots: number[] };
export type MeetingRef = { meetingId: string };
export type HostedMeetingActions = { notices: MeetingRef } & Partial<
  Record<
    "schedule" | "submit" | "leave" | "close" | "publishNotice",
    MeetingRef
  >
>;
export type MeetingActions = Partial<
  Record<
    | "join"
    | "leave"
    | "close"
    | "host"
    | "confirm"
    | "cancelConfirmation"
    | "propose"
    | "comments"
    | "addComment"
    | "writingDraft",
    MeetingRef
  >
> &
  Partial<
    Record<
      "accept" | "withdraw" | "reject",
      MeetingRef & { proposalId: string }
    >
  > & {
    report?: true;
    reportMember?: true;
    removeMembers?: Record<string, MeetingRef & { userId: string }>;
    blockMembers?: Record<string, { userId: string }>;
  };
