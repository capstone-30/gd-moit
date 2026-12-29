import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { meetingTypes } from "../../shared/meeting-types";
import { slotLabel } from "../../shared/slots";
import { recommendationForType } from "../app/components/coordination-suggestions";
import Landing from "../app/components/landing";
import { commonSlots, scenarios } from "../app/components/landing-demo";

test("랜딩은 스크립트 실행 전에도 소개·모임 유형·로그인 경로와 확정된 예시를 표시한다", () => {
  const html = renderToStaticMarkup(createElement(Landing));
  assert.equal(html.match(/<h1/g)?.length, 1);
  assert.match(html, /우리 학교 모임, <strong>모잇<\/strong>/);
  assert.equal(html.match(/href="\/login"/g)?.length, 2);
  for (const label of Object.values(meetingTypes))
    assert.match(html, new RegExp(`<h3>${label}</h3>`));
  assert.match(html, /aria-label="예시 움직임 재생"/);
  assert.match(html, /class="landing-demo-result" data-open="true"/);
  assert.match(html, /참여자 3명이 모두 되는 화요일 2교시로 일정이 정해졌어요/);
});

test("랜딩 예시는 모든 모임 유형에서 정원과 유형별 추천 교시를 지킨다", () => {
  assert.deepEqual(
    scenarios.map((s) => s.type),
    Object.keys(meetingTypes),
  );
  const labels = scenarios.map((scenario) => {
    const common = commonSlots(scenario);
    assert.ok(scenario.members.length >= 2 && scenario.members.length <= 4);
    const { badge } = recommendationForType(
      scenario.type,
      {
        slot: common[0],
        startsAt: `${scenario.time}:00`,
        endsAt: `${scenario.time}:00`,
      },
      new Set(common),
    );
    assert.ok(badge, `${scenario.title}: 추천 교시가 아니다`);
    return common.map(slotLabel).join(", ");
  });
  assert.deepEqual(labels, [
    "화요일 2교시, 화요일 3교시",
    "목요일 5교시",
    "수요일 4교시",
    "금요일 6교시",
  ]);
});
