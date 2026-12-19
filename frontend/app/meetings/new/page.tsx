"use client";
import AppLink from "../../components/app-link";
import { Heading, LoadFeedback, PageBackLink } from "../../components/client";
import { useAccountContext } from "../../components/data";
import NewMeetingForm from "./new-meeting-form";
export default function NewMeeting() {
  const state = useAccountContext(),
    d = state.data;
  return (
    <div className="narrow create-page">
      <PageBackLink href="/meetings">모임 찾기로 돌아가기</PageBackLink>
      <Heading
        title="모임 열기"
        description="관심사를 먼저 정하고, 시간은 참여자와 함께 맞춰요."
      />
      <LoadFeedback state={state} />
      {d &&
        (d.me.creationRestricted ? (
          <div className="empty-state">
            <h2>현재 개설이 제한되어 있습니다</h2>
            <p>
              신고 검토·이의 제기는 개인정보 안내의 운영자 연락처로
              요청해주세요.
            </p>
            <div className="form-actions">
              <AppLink className="button primary" href="/meetings">
                모임 찾기
              </AppLink>
              <AppLink className="button" href="/privacy">
                운영자 연락처 확인
              </AppLink>
            </div>
          </div>
        ) : !d.c.term || !d.c.places.length ? (
          <div className="empty-state">
            <h2>개설 준비 중입니다</h2>
            <p>학기와 공개 장소가 설정된 뒤 모임을 열 수 있습니다.</p>
            <AppLink className="button primary" href="/home">
              홈으로 돌아가기
            </AppLink>
          </div>
        ) : (
          <NewMeetingForm config={d.c} />
        ))}
    </div>
  );
}
