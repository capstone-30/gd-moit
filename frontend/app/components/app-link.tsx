"use client";
import Link from "next/link";
import { type ComponentProps, useEffect } from "react";

// 화면 안 이동은 클라이언트 전환을 사용하므로 브라우저의 beforeunload 확인이 동작하지 않는다.
// 저장하지 않은 입력이 있는 폼은 holdLeaveGuard로 등록하고, 링크와 뒤로/앞으로 이동에서 같은 확인을 띄운다.
const leaveMessage =
  "저장하지 않은 변경 사항이 있어요. 이 페이지를 떠나면 입력한 내용이 사라집니다.";
let guards = 0;

export function confirmLeave() {
  return guards === 0 || window.confirm(leaveMessage);
}

type NavigateEvent = Event & {
  navigationType: string;
  cancelable: boolean;
  destination: { sameDocument: boolean };
};
type NavigationTarget = EventTarget & {
  addEventListener(
    type: "navigate",
    listener: (event: NavigateEvent) => void,
  ): void;
  removeEventListener(
    type: "navigate",
    listener: (event: NavigateEvent) => void,
  ): void;
};

function guardTraversal(event: NavigateEvent) {
  // 링크 이동은 AppLink에서 확인하므로 뒤로/앞으로 이동만 막는다.
  if (
    event.navigationType === "traverse" &&
    event.destination.sameDocument &&
    event.cancelable &&
    !confirmLeave()
  )
    event.preventDefault();
}

export function holdLeaveGuard() {
  guards += 1;
  const navigation = (window as { navigation?: NavigationTarget }).navigation;
  if (guards === 1) navigation?.addEventListener("navigate", guardTraversal);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    guards -= 1;
    if (guards === 0)
      navigation?.removeEventListener("navigate", guardTraversal);
  };
}

export function useLeaveGuard(active: boolean) {
  useEffect(() => (active ? holdLeaveGuard() : undefined), [active]);
}

export default function AppLink({
  onNavigate,
  ...props
}: ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      onNavigate={(event) => {
        if (!confirmLeave()) {
          event.preventDefault();
          return;
        }
        onNavigate?.(event);
      }}
    />
  );
}
