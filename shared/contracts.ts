import type { AccountRole } from "./account";
import type { DocumentRequirements } from "./activity-documents";
import type { HostedActivityType } from "./hosted-activities";
import type { HostedStage } from "./hosted-stages";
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
  // 담당자에게만 반환한다.
  submittedCount?: number;
  stage?: HostedStage;
  // 학생에게만 반환한다. 요구된 서류를 본인이 모두 제출했는지 나타낸다.
  documentsSubmitted?: boolean;
};
export type HostedProjectSummary = {
  id: string;
  title: string;
  activityType: HostedActivityType;
  expiresAt: string;
  meetingCount: number;
  memberCount: number;
  missingCount: number;
  stages: Record<HostedStage, number>;
};
export type HostedOverview = {
  missingCount: number;
  stages: Record<HostedStage, number>;
  // 서류 대기와 일정 미정은 안내 공지의 대상이므로 공지 한도까지, 활동 예정은 가까운 일정만 담는다.
  waiting: HostedMeetingSummary[];
  unscheduled: HostedMeetingSummary[];
  upcoming: HostedMeetingSummary[];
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
