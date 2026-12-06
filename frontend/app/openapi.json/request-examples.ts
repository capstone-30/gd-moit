const termId='11111111-1111-4111-8111-111111111111';
const placeId='22222222-2222-4222-8222-222222222222';
const userId='33333333-3333-4333-8333-333333333333';
const meetingId='44444444-4444-4444-8444-444444444444';
const notice={
  title:'활동 안내',
  body:'활동 보고서를 제출해 주세요.',
  documentRequirements:{activity:true,expenses:false},
};
const schedule={date:'2026-12-07',slot:101};

export const requestExamples:Record<string,object>={
  'POST auth/otp-challenges':{email:'student@example.test'},
  'POST auth/sessions':{challengeId:'55555555-5555-4555-8555-555555555555',code:'123456',privacyVersion:'example-v1',privacyAcknowledged:true},
  'PATCH me':{displayName:'예시 학생',optionalProfileConsent:true},
  'PUT me/availability/:termId':{slots:[101]},
  'POST meetings':{termId,topic:'모각공',type:'study',placeId,capacity:3},
  'PUT meetings/:meetingId/confirmation':schedule,
  'POST meetings/:meetingId/proposals':schedule,
  'POST meetings/:meetingId/comments':{body:'모임 장소에 도착했습니다.'},
  'POST meetings/:meetingId/writing-drafts':{kind:'questions',acknowledged:true},
  'PUT meetings/:meetingId/host':{userId},
  'POST reports':{targetType:'meeting',targetId:meetingId,reason:'합성 모임 신고 예시'},
  'POST hosted-projects':{title:'예시 프로젝트',activityType:'general'},
  'PATCH hosted-projects/:projectId':{title:'수정한 프로젝트 이름',previousTitle:'예시 프로젝트'},
  'POST hosted-projects/:projectId/meetings':{
    meetings:[{title:'예시 주관 모임',studentEmails:['student1@example.test','student2@example.test']}],
  },
  'POST hosted-projects/:projectId/notices':notice,
  'PATCH hosted-projects/:projectId/notices/:noticeId':{...notice,version:1},
  'PUT hosted-meetings/:meetingId/schedule':{...schedule,placeId},
  'POST hosted-meetings/:meetingId/notices':notice,
  'POST hosted-meetings/notices':{...notice,meetingIds:[meetingId]},
  'PATCH hosted-meetings/:meetingId/documents/me':{content:'학습 내용을 공유했습니다.',outcome:'다음 활동 계획을 정했습니다.'},
};
