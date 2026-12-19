import { privacyKeys } from "../../shared/privacy";
import { requireThat } from "../domain/errors";
import { seedDemoActivities } from "./demo-activities";
import type { DB } from "./ports";

export const demoAccounts = [
  {
    email: "institution.demo@tukorea.ac.kr",
    role: "institution",
    label: "담당자",
  },
  { email: "student.demo@tukorea.ac.kr", role: "student", label: "학생 1" },
  { email: "student2.demo@tukorea.ac.kr", role: "student", label: "학생 2" },
  { email: "student3.demo@tukorea.ac.kr", role: "student", label: "학생 3" },
] as const;
export const demoPrivacyVersion = "local-demo-v1";
export const demoPlaces = [
  "기술혁신파크(TIP)",
  "중앙도서관",
  "공학관 E동",
] as const;
// 한국공학대학교 공식 교시. 첫 테스트 운영값과 함께 유지한다.
const demoPeriods = [
  ["09:30", "10:20"],
  ["10:30", "11:20"],
  ["11:30", "12:20"],
  ["12:30", "13:20"],
  ["13:30", "14:20"],
  ["14:30", "15:20"],
  ["15:30", "16:20"],
  ["16:30", "17:20"],
  ["17:25", "18:15"],
  ["18:15", "19:05"],
  ["19:05", "19:55"],
  ["20:00", "20:50"],
  ["20:50", "21:40"],
  ["21:40", "22:30"],
];

export { demoEnabled } from "../domain/demo";

export async function seedDemo(db: DB) {
  requireThat(db.runtime.demoEnabled, 400, "INVALID_INPUT");
  const existing = (await db.demo.getDemoSettings()).rows[0];
  requireThat(
    existing
      ? existing.privacy_version === demoPrivacyVersion
      : !(await db.demo.hasSchools()).rowCount,
    409,
    "STATE_CONFLICT",
  );
  let school = existing?.school_id;
  if (!existing) {
    school = (await db.demo.createDemoSchool()).rows[0].id;
    await db.demo.createDemoDomain([school]);
    const term = (await db.demo.createDemoTerm([school])).rows[0].id;
    const notice = Object.fromEntries(
      privacyKeys.map((key) => [
        key,
        "합성 데이터 시연용 설정입니다. 화면에 인증번호를 표시합니다.",
      ]),
    );
    await db.demo.createDemoSettings([
      school,
      term,
      demoPrivacyVersion,
      JSON.stringify(notice),
    ]);
  }
  await db.demo.renameLegacyDemoPlace([
    school,
    ["TIP", "합성 데모 공간 · 실제 장소 아님"],
    demoPlaces[0],
  ]);
  await db.demo.renameLegacyDemoPlace([school, ["공학관E동"], demoPlaces[2]]);
  await db.demo.createDemoPlaces([school, demoPlaces]);
  await db.demo.activateDemoPlaces([school, demoPlaces]);
  await db.demo.upsertDemoSlots([JSON.stringify(demoPeriods)]);
  for (const account of demoAccounts)
    await db.demo.createDemoUser([
      school,
      account.email,
      account.role,
      demoPrivacyVersion,
    ]);
  await db.demo.refreshDemoTerm();
  await seedDemoActivities(db);
}
