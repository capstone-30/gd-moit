import {
  type HostedActivityType,
  hostedActivities,
} from "../../../../shared/hosted-activities";
import {
  activePlaces,
  demoAccounts,
  demoPlaces,
  settings,
} from "../../campus/api";
import * as hosted from "../../hosted/api";
import { findUserByEmail } from "../../identity/api";
import {
  accept,
  addComment,
  coordinate,
  createMeeting,
  detail,
  etag,
  join,
} from "../../meetings/api";
import { availability, saveAvailability } from "../../profile/api";
import type { DB } from "../../../transaction";

function weekdayDate(today: string, direction: 1 | -1) {
  const date = new Date(`${today}T00:00:00Z`);
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6)
    date.setUTCDate(date.getUTCDate() + direction);
  return {
    date: date.toISOString().slice(0, 10),
    slot: date.getUTCDay() * 100 + 1,
  };
}

export async function seedDemoActivities(db: DB) {
  const config = await settings(db),
    termId = config.current_term_id;
  const accounts = [];
  for (const account of demoAccounts)
    accounts.push(await findUserByEmail(db, account.email));
  const [staff, student, peer, student3] = accounts;
  const places = await activePlaces(db, config.school_id);
  const [tip, library, engineering] = demoPlaces.map(
    (name) => places.find((p) => p.name === name).id,
  );
  for (const actor of [student, peer]) {
    if (!(await availability(db, actor, termId)).registered)
      await saveAvailability(db, actor, termId, [101, 102, 301, 302, 501, 502]);
  }
  if (!(await availability(db, student3, termId)).registered)
    await saveAvailability(db, student3, termId, [209, 210, 412, 413, 414]);

  const existing = new Set(
    (
      await db.demo.listDemoMeetings([
        [student.id, peer.id, student3.id],
        termId,
      ])
    ).rows.map((m) => m.topic),
  );
  const scenarios = [
    {
      topic: "[데모] 함께 만드는 첫 웹 서비스",
      type: "study",
      host: peer,
      capacity: 4,
      joined: false,
      placeId: library,
    },
    {
      topic: "[데모] 개발 진로 커피챗",
      type: "coffee",
      host: peer,
      capacity: 3,
      joined: false,
      placeId: engineering,
    },
    {
      topic: "[데모] 점심 먹으며 프로젝트 이야기",
      type: "lunch",
      host: student,
      capacity: 3,
      joined: true,
      placeId: tip,
    },
    {
      topic: "[데모] 둘이서 알고리즘 모각공",
      type: "study",
      host: student,
      capacity: 2,
      joined: true,
      placeId: library,
    },
    {
      topic: "[데모] 이번 주 배움과 다음 시도",
      type: "reflection",
      host: student,
      capacity: 4,
      joined: true,
      placeId: engineering,
    },
  ];
  for (const scenario of scenarios) {
    if (existing.has(scenario.topic)) continue;
    const meeting = await createMeeting(db, scenario.host, {
      termId,
      ...scenario,
      twoPersonAcknowledged: scenario.capacity === 2,
    });
    if (scenario.joined) await join(db, peer, meeting.id);
    if (scenario.type === "lunch") {
      const current = await detail(db, student, meeting.id);
      const slot =
        "intersectionSlots" in current
          ? current.intersectionSlots?.[0]
          : undefined;
      if (slot) {
        const date = new Date(`${config.today}T00:00:00Z`);
        while (date.getUTCDay() !== Math.floor(slot / 100))
          date.setUTCDate(date.getUTCDate() + 1);
        await coordinate(
          db,
          student,
          meeting.id,
          date.toISOString().slice(0, 10),
          slot,
          etag(current),
        );
      }
    }
    if (scenario.joined) {
      await addComment(
        db,
        student,
        meeting.id,
        scenario.type === "reflection"
          ? "경험: 작은 기능을 끝까지 구현했어요.\n배운 점: 먼저 API 계약을 맞추니 협업이 수월했어요.\n다음 시도: 빈 상태와 오류 화면도 함께 확인하려고 해요."
          : "안녕하세요! 이번 모임에서 서로의 프로젝트 경험을 나눠봐요.",
      );
      await addComment(
        db,
        peer,
        meeting.id,
        scenario.type === "reflection"
          ? "경험: 함께 코드를 리뷰했어요.\n배운 점: 변경 이유를 짧게 적으니 이해하기 쉬웠어요.\n다음 시도: 다음 작업부터 작은 단위로 리뷰를 요청할게요."
          : "좋아요! 장소나 일정이 바뀌면 여기에 남길게요.",
      );
    }
  }

  const projects = new Set(
    (await db.demo.listDemoProjects([staff.id, termId])).rows.map(
      (p) => p.title,
    ),
  );
  const past = weekdayDate(config.today, -1),
    future = weekdayDate(config.today, 1);
  const openTopic = "[데모] 저녁 교시 코딩 모각공";
  if (!existing.has(openTopic))
    await createMeeting(db, student3, {
      termId,
      topic: openTopic,
      type: "study",
      capacity: 3,
      placeId: library,
    });
  const proposalTopic = "[데모] 가능 시간이 다른 진로 커피챗";
  if (!existing.has(proposalTopic)) {
    const meeting = await createMeeting(db, student3, {
      termId,
      topic: proposalTopic,
      type: "coffee",
      capacity: 3,
      placeId: engineering,
    });
    await join(db, student, meeting.id);
    const current = await detail(db, student3, meeting.id);
    if ("intersectionSlots" in current && !current.intersectionSlots?.length) {
      const nextWeek = new Date(`${config.today}T00:00:00Z`);
      nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
      const { date, slot } = weekdayDate(
        nextWeek.toISOString().slice(0, 10),
        1,
      );
      const proposal = await coordinate(
        db,
        student3,
        meeting.id,
        date,
        slot,
        etag(current),
        true,
      );
      await accept(db, student3, meeting.id, proposal.data.id, proposal.etag);
    }
  }

  const projectScenarios = [
    ...(Object.keys(hostedActivities) as HostedActivityType[]).map(
      (activityType) => ({
        activityType,
        title: `[데모] ${hostedActivities[activityType].label} 프로젝트`,
        completed: false,
      }),
    ),
    {
      activityType: "learning" as const,
      title: "[데모] 학습공동체 · 제출 완료 프로젝트",
      completed: true,
    },
  ];
  for (const { activityType, title, completed } of projectScenarios) {
    const template = hostedActivities[activityType];
    if (projects.has(title)) continue;
    const project = await hosted.createProject(db, staff, {
      title,
      activityType,
    });
    const titles = completed
      ? ["학습공동체 · 전원 제출 및 지출 없음"]
      : activityType === "mentoring"
        ? ["멘토링 1조 · 서류 제출 예시", "멘토링 2조 · 일정 조율"]
        : [`${template.label} 1조`];
    const batch = await hosted.createBatch(db, staff, project.id, {
      meetings: titles.map((title) => ({
        title,
        studentEmails: [student.email, peer.email],
      })),
    });
    await hosted.publishProjectNotice(db, staff, project.id, {
      title: "[데모] 활동 안내",
      body: "합성 데이터로 구성한 시연용 활동입니다. 배정된 학생이 일정과 장소를 정하고, 활동 후 공지의 제출 안내를 확인해주세요.",
    });
    const meeting = batch.meetings[0];
    if (
      completed ||
      activityType === "mentoring" ||
      activityType === "plogging"
    ) {
      // 제출·미제출 비교를 위한 과거 활동은 시드에서만 직접 배치한다.
      await hosted.seedPastSchedule(
        db,
        meeting.id,
        past.date,
        past.slot,
        completed ? library : tip,
        config.school_id,
      );
    } else if (activityType === "learning") {
      await hosted.schedule(
        db,
        student,
        meeting.id,
        { ...future, placeId: engineering },
        meeting.etag,
      );
    }
    if (activityType === "mentoring") {
      await hosted.submit(
        db,
        student,
        meeting.id,
        {
          content: "학교 생활과 웹 개발 학습 계획을 함께 정리했습니다.",
          outcome: "각자 다음 주에 시도할 학습 목표를 정했습니다.",
          expenses: [
            {
              date: past.date,
              description: "멘토링 활동 자료 인쇄",
              amount: 3000,
            },
          ],
        },
        null,
      );
      await hosted.submit(
        db,
        peer,
        meeting.id,
        {
          content:
            "관심 직무와 프로젝트 경험을 나누고 학습 방법을 정리했습니다.",
          outcome:
            "작은 프로젝트를 완성하고 다음 모임에서 공유하기로 했습니다.",
        },
        null,
      );
    }
    if (activityType === "plogging")
      await hosted.submit(
        db,
        student,
        meeting.id,
        {
          content: "캠퍼스 주변을 걸으며 환경 실천 활동을 진행했습니다.",
          outcome: "다음 활동의 동선과 준비물을 함께 정했습니다.",
        },
        null,
      );
    if (completed) {
      await hosted.submit(
        db,
        student,
        meeting.id,
        {
          content: "중앙도서관에서 서로의 풀이를 비교했습니다.",
          outcome: "오답을 정리해 다음 학습 목표를 세웠습니다.",
          expenses: [],
        },
        null,
      );
      await hosted.submit(
        db,
        peer,
        meeting.id,
        {
          content: "준비해 온 문제를 함께 풀고 풀이를 설명했습니다.",
          outcome: "어려웠던 문제를 다시 풀 수 있게 되었습니다.",
          expenses: [],
        },
        null,
      );
    }
  }
}
