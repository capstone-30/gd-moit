import assert from "node:assert/strict";
import { statSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { hostedActivities } from "../../shared/hosted-activities";
import AppLink, {
  confirmLeave,
  holdLeaveGuard,
} from "../app/components/app-link";
import { formatTimestamp } from "../app/components/calendar";
import {
  ActivityThumbnail,
  HostedActivityCover,
  HostedActivityPoster,
} from "../app/components/hosted-activity-poster";

test.afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
});

// 이탈 가드는 window.confirm과 Navigation API만 사용하므로 테스트마다 가짜 window를 둔다.
function fakeWindow(answer: boolean) {
  const asked: string[] = [];
  const navigation = new EventTarget();
  Object.assign(globalThis, {
    window: {
      navigation,
      confirm: (message: string) => {
        asked.push(message);
        return answer;
      },
    },
  });
  return { asked, navigation };
}
function navigate(
  target: EventTarget,
  navigationType: string,
  sameDocument = true,
) {
  const event = Object.assign(new Event("navigate", { cancelable: true }), {
    navigationType,
    destination: { sameDocument },
  });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

test("저장하지 않은 폼이 있을 때만 이탈 확인을 띄우고 해제는 한 번만 반영한다", () => {
  const { asked } = fakeWindow(false);
  assert.equal(confirmLeave(), true);
  assert.equal(asked.length, 0);

  const releaseFirst = holdLeaveGuard();
  const releaseSecond = holdLeaveGuard();
  assert.equal(confirmLeave(), false);
  assert.match(asked[0], /저장하지 않은 변경 사항/);

  releaseFirst();
  releaseFirst();
  assert.equal(confirmLeave(), false, "다른 폼이 남아 있으면 계속 확인한다");
  releaseSecond();
  asked.length = 0;
  assert.equal(confirmLeave(), true);
  assert.equal(asked.length, 0);
});

test("링크 이동은 취소하면 막고 확인하면 그대로 진행한다", () => {
  const cancel = fakeWindow(false);
  const release = holdLeaveGuard();
  const calls: string[] = [];
  const link = AppLink({
    href: "/meetings",
    onNavigate: () => calls.push("own"),
    children: "모임 찾기",
  });
  let prevented = false;
  link.props.onNavigate({ preventDefault: () => (prevented = true) });
  assert.equal(prevented, true);
  assert.deepEqual(calls, [], "취소하면 기존 onNavigate는 호출하지 않는다");
  assert.equal(cancel.asked.length, 1);

  fakeWindow(true);
  prevented = false;
  link.props.onNavigate({ preventDefault: () => (prevented = true) });
  assert.equal(prevented, false);
  assert.deepEqual(calls, ["own"], "진행할 때만 기존 onNavigate를 호출한다");
  release();
});

test("뒤로·앞으로 이동만 확인하고 링크 push와 다른 문서 이동은 그대로 둔다", () => {
  const { asked, navigation } = fakeWindow(false);
  assert.equal(
    navigate(navigation, "traverse"),
    false,
    "가드 전에는 막지 않는다",
  );

  const release = holdLeaveGuard();
  assert.equal(navigate(navigation, "traverse"), true);
  assert.equal(navigate(navigation, "push"), false);
  assert.equal(navigate(navigation, "traverse", false), false);
  assert.equal(asked.length, 1);

  release();
  assert.equal(
    navigate(navigation, "traverse"),
    false,
    "해제하면 리스너도 제거한다",
  );
  assert.equal(asked.length, 1);
});

test("활동 포스터 카드는 축소본만 쓰고 원본은 원본 보기 링크로만 연다", () => {
  const cover = renderToStaticMarkup(
    createElement(HostedActivityCover, { type: "learning" }),
  );
  assert.match(cover, /src="\/posters\/learning-sm\.webp"/);
  assert.match(
    cover,
    /<source[^>]*srcSet="\/posters\/learning-sm\.webp 600w, \/posters\/learning-md\.webp 1200w"/,
  );
  assert.doesNotMatch(cover, /learning\.png/);
  assert.match(cover, /loading="lazy"/);
  const thumbnail = renderToStaticMarkup(
    createElement(ActivityThumbnail, { type: "learning" }),
  );
  assert.match(thumbnail, /src="\/posters\/learning-sm\.webp"/);
  assert.match(thumbnail, /loading="lazy"/);

  const poster = renderToStaticMarkup(
    createElement(HostedActivityPoster, { type: "learning" }),
  );
  assert.match(poster, /href="\/posters\/learning\.png"/);
  assert.match(poster, /target="_blank"/);

  const empty = renderToStaticMarkup(
    createElement(HostedActivityCover, { type: "general" }),
  );
  assert.doesNotMatch(empty, /<img/);
});

test("포스터 축소본 파일은 원본보다 작고 카드용 용량 상한을 지킨다", () => {
  const file = (path: string) =>
    statSync(new URL(`../public${path}`, import.meta.url)).size;
  for (const activity of Object.values(hostedActivities)) {
    if (!activity.preview) continue;
    const original = file(activity.poster);
    const small = file(activity.preview.small);
    const large = file(activity.preview.large);
    assert.ok(small <= 100_000, `${activity.preview.small} ${small}B`);
    assert.ok(large <= 250_000, `${activity.preview.large} ${large}B`);
    assert.ok(small < original && large < original);
  }
});

test("시각 표시 형식은 재사용해도 학교 시간대를 구분한다", () => {
  const value = "2026-12-19T15:30:00.000Z";
  const seoul = formatTimestamp(value, "Asia/Seoul");
  const utc = formatTimestamp(value, "UTC");
  assert.notEqual(seoul, utc);
  assert.equal(formatTimestamp(value, "Asia/Seoul"), seoul);
  assert.match(seoul, /12\D+20\D/, "서울 기준 다음 날짜로 표시한다");
});
