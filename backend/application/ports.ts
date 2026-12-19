import type {
  HostedMeetingSummary,
  SavedAvailability,
} from "../../shared/contracts";
import type { HostedActivityType } from "../../shared/hosted-activities";

type HostedListRow = Omit<
  HostedMeetingSummary,
  "projectId" | "projectTitle" | "activityType" | "documentRequirements"
> & {
  cursor_at: string;
  require_activity: boolean;
  require_expenses: boolean;
} & (
    | {
        project_id: string;
        project_title: string;
        activity_type: HostedActivityType;
      }
    | { project_id: null; project_title: null; activity_type: null }
  );

// shortcut: retain legacy row shapes; type each repository result when its use case changes.
export type Records<T = any> = { rows: T[]; rowCount: number | null };
export type Runtime = {
  now(): number;
  newId(): string;
  otpCode(): string;
  readonly demoEnabled: boolean;
  readonly deletionDeliveryReady: boolean;
  readonly mailReady: boolean;
  security: {
    hmac(value: string): string;
    hash(value: string): string;
    token(): string;
    equal(a: string, b: string): boolean;
  };
};
export type DB = {
  runtime: Runtime;
  operations: {
    findUser(values: unknown[]): Promise<Records>;
    changeRole(values: unknown[]): Promise<Records>;
    revokeSessions(values: unknown[]): Promise<Records>;
    findReport(values: unknown[]): Promise<Records>;
    reviewReport(values: unknown[]): Promise<Records>;
    closeRegistration(): Promise<Records>;
    deletedUsers(values: unknown[]): Promise<Records>;
    eraseEntities(values: unknown[], entity: string): Promise<Records>;
    pendingDeletions(): Promise<Records>;
    markDelivered(values: unknown[]): Promise<Records>;
  };
  auth: {
    findSession(values: unknown[]): Promise<Records>;
    removeExpiredLimit(values: unknown[]): Promise<Records>;
    lockLimit(values: unknown[]): Promise<Records>;
    recordSend(values: unknown[]): Promise<Records>;
    findSchoolDomain(values: unknown[]): Promise<Records>;
    removeChallengesForEmail(values: unknown[]): Promise<Records>;
    createChallenge(values: unknown[]): Promise<Records>;
    lockChallenge(values: unknown[]): Promise<Records>;
    removeChallenge(values: unknown[]): Promise<Records>;
    recordFailedAttempt(values: unknown[]): Promise<Records>;
    findUserByEmail(values: unknown[]): Promise<Records>;
    registerUser(values: unknown[]): Promise<Records>;
    acknowledgePrivacy(values: unknown[]): Promise<Records>;
    createSession(values: unknown[]): Promise<Records>;
    removeSession(values: unknown[]): Promise<Records>;
  };
  configuration: {
    getSettings(): Promise<Records>;
    hasRegistrationData(values: unknown[]): Promise<Records>;
    listActivePlaces(values: unknown[]): Promise<Records>;
    listTermSlots(values: unknown[]): Promise<Records>;
    findActivePlace(values: unknown[]): Promise<Records>;
    findRetainedTerm(values: unknown[]): Promise<Records>;
  };
  demo: {
    getDemoSettings(): Promise<Records>;
    hasSchools(): Promise<Records>;
    createDemoSchool(): Promise<Records>;
    createDemoDomain(values: unknown[]): Promise<Records>;
    createDemoTerm(values: unknown[]): Promise<Records>;
    createDemoSettings(values: unknown[]): Promise<Records>;
    renameLegacyDemoPlace(values: unknown[]): Promise<Records>;
    createDemoPlaces(values: unknown[]): Promise<Records>;
    activateDemoPlaces(values: unknown[]): Promise<Records>;
    upsertDemoSlots(values: unknown[]): Promise<Records>;
    createDemoUser(values: unknown[]): Promise<Records>;
    refreshDemoTerm(): Promise<Records>;
    listDemoMeetings(values: unknown[]): Promise<Records>;
    listDemoProjects(values: unknown[]): Promise<Records>;
  };
  hostedMeetings: {
    findOwnedProject(values: unknown[]): Promise<Records>;
    listOwnedProjects(values: unknown[]): Promise<Records>;
    createProject(values: unknown[]): Promise<Records>;
    deleteProject(values: unknown[]): Promise<Records>;
    renameProject(values: unknown[]): Promise<Records>;
    findVisibleMeeting(values: unknown[]): Promise<Records>;
    listVisibleMembers(values: unknown[]): Promise<Records>;
    listVisibleMeetings(values: unknown[]): Promise<Records<HostedListRow>>;
    findAssignableStudents(values: unknown[]): Promise<Records>;
    createMeeting(values: unknown[]): Promise<Records>;
    assignMembers(values: unknown[]): Promise<Records>;
    updateSchedule(values: unknown[]): Promise<Records>;
    createNotice(values: unknown[]): Promise<Records>;
    listNotices(values: unknown[]): Promise<Records>;
    findNotice(values: unknown[]): Promise<Records>;
    listProjectMeetingIds(values: unknown[]): Promise<Records>;
    listProjectNotices(values: unknown[]): Promise<Records>;
    findProjectNotice(values: unknown[]): Promise<Records>;
    updateProjectNotice(values: unknown[]): Promise<Records>;
    deleteProjectNotice(values: unknown[]): Promise<Records>;
    refreshDocumentRequirements(values: unknown[]): Promise<Records>;
    recordMeetingDeletion(values: unknown[]): Promise<Records>;
    deleteMeeting(values: unknown[]): Promise<Records>;
    recordMembershipDeletion(values: unknown[]): Promise<Records>;
    deleteMembership(values: unknown[]): Promise<Records>;
    findOwnDocuments(values: unknown[]): Promise<Records>;
    saveDocuments(values: unknown[]): Promise<Records>;
    findDownloadableDocuments(values: unknown[]): Promise<Records>;
  };
  lists: {
    listVisibleCandidates(values: unknown[]): Promise<Records>;
    listComments(values: unknown[]): Promise<Records>;
    listBlockedUsers(values: unknown[]): Promise<Records>;
  };
  meetings: {
    countActiveReporters(values: unknown[]): Promise<Records>;
    listMembers(values: unknown[]): Promise<Records>;
    findVisibleMeeting(values: unknown[]): Promise<Records>;
    findMyAvailability(values: unknown[]): Promise<Records>;
    hasBlockedMember(values: unknown[]): Promise<Records>;
    listAcceptances(values: unknown[]): Promise<Records>;
    findPendingProposal(values: unknown[]): Promise<Records>;
    findMeeting(values: unknown[]): Promise<Records>;
    cancelActiveProposals(values: unknown[]): Promise<Records>;
    resetCoordination(values: unknown[]): Promise<Records>;
    incrementVersion(values: unknown[]): Promise<Records>;
    createMeeting(values: unknown[]): Promise<Records>;
    addMember(values: unknown[]): Promise<Records>;
    advanceMemberNumber(values: unknown[]): Promise<Records>;
    removeMember(values: unknown[]): Promise<Records>;
    confirmSchedule(values: unknown[]): Promise<Records>;
    createProposal(values: unknown[]): Promise<Records>;
    beginProposal(values: unknown[]): Promise<Records>;
    findProposal(values: unknown[]): Promise<Records>;
    acceptProposal(values: unknown[]): Promise<Records>;
    completeProposal(values: unknown[]): Promise<Records>;
    transferHost(values: unknown[]): Promise<Records>;
    deleteMeeting(values: unknown[]): Promise<Records>;
    createComment(values: unknown[]): Promise<Records>;
    findComment(values: unknown[]): Promise<Records>;
  };
  profile: {
    clearOptionalProfile(values: unknown[]): Promise<Records>;
    findProfileOptions(values: unknown[]): Promise<Records>;
    saveProfile(values: unknown[]): Promise<Records>;
    listSavedAvailability(
      values: unknown[],
    ): Promise<Records<SavedAvailability>>;
    findAvailability(
      values: unknown[],
    ): Promise<Records<{ slots: number[]; updated_at: Date }>>;
    saveAvailability(values: unknown[]): Promise<Records>;
    listJoinedMeetingIds(values: unknown[]): Promise<Records>;
    listAffectedMeetings(values: unknown[]): Promise<Records>;
    recordAccountDeletion(values: unknown[]): Promise<Records>;
    removeAccountChallenges(values: unknown[]): Promise<Records>;
    deleteUser(values: unknown[]): Promise<Records>;
  };
  retention: {
    listMeetingsWithExpiredAvailability(): Promise<Records>;
    deleteExpiredAvailability(): Promise<Records>;
    deleteExpiredEntities(table: string): Promise<Records>;
    deleteExpiredRecords(table: string): Promise<Records>;
    findEndedService(): Promise<Records>;
    closeRegistration(): Promise<Records>;
    listSchoolUsers(values: unknown[]): Promise<Records>;
    deleteDeliveredHistory(): Promise<Records>;
  };
  safety: {
    findVisibleUser(values: unknown[]): Promise<Records>;
    createReport(values: unknown[]): Promise<Records>;
    findOwnReport(values: unknown[]): Promise<Records>;
    removeBlock(values: unknown[]): Promise<Records>;
    createBlock(values: unknown[]): Promise<Records>;
    listSharedMeetings(values: unknown[]): Promise<Records>;
    removeConflictingMember(values: unknown[]): Promise<Records>;
    findBlock(values: unknown[]): Promise<Records>;
  };
};
export type Transaction = <T>(
  work: (db: DB) => Promise<T>,
  write?: boolean,
) => Promise<T>;

export type Challenge = { id: string; email: string; code: string };
export type AccessAudit = {
  operatorId: string;
  record(targetId: string, action: string, reason: string): Promise<void>;
};
export type Delivery = {
  mail(challenge: Challenge): Promise<void>;
  deletions(records: { entityId: string; deletedAt: string }[]): Promise<void>;
};
