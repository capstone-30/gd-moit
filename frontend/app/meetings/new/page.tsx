"use client";
import AppLink from "../../components/app-link";
import { Heading, LoadFeedback, PageBackLink } from "../../components/client";
import { useAccountContext } from "../../components/data";
import "../../components/step-flow.css";
import NewMeetingForm from "./new-meeting-form";
export default function NewMeeting() {
  const state = useAccountContext(),
    d = state.data;
  const term =
    d && !d.me.creationRestricted && d.c.places.length ? d.c.term : null;
  return (
    <div className="create-page">
      {!term && (
        <>
          <PageBackLink href="/meetings">모임 찾기로 돌아가기</PageBackLink>
          <Heading title="모임 열기" />
        </>
      )}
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
        ) : !term ? (
          <div className="empty-state">
            <h2>개설 준비 중입니다</h2>
            <p>학기와 공개 장소가 설정된 뒤 모임을 열 수 있습니다.</p>
            <AppLink className="button primary" href="/home">
              홈으로 돌아가기
            </AppLink>
          </div>
        ) : (
          <NewMeetingForm termId={term.id} places={d.c.places} />
        ))}
    </div>
  );
}
