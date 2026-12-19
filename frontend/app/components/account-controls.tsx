"use client";
import { Form } from "./form";
import Popup from "./popup";
import { rpc } from "./trpc";

export default function AccountControls() {
  return (
    <section className="account-controls">
      <h2>계정 관리</h2>
      <Form
        submit={async () => {
          await rpc.auth.logout.mutate();
          return "/login";
        }}
        label="로그아웃"
      >
        <h3>이 기기에서 로그아웃</h3>
        <p className="help">
          현재 로그인만 종료해요. 다시 학교 이메일로 로그인할 수 있어요.
        </p>
      </Form>
      <div className="profile-danger-zone stack">
        <h3>탈퇴 및 개인정보 삭제</h3>
        <p className="help">계정과 참여 기록·개설 모임을 영구 삭제합니다.</p>
        <Popup title="탈퇴 및 개인정보 삭제" triggerClassName="button danger">
          <Form
            danger
            label="탈퇴하고 삭제"
            submit={async () => {
              await rpc.account.delete.mutate();
              return "/login";
            }}
          >
            <p>
              계정과 관련 데이터·개설 모임을 삭제하고 모든 세션을 종료합니다.
              되돌릴 수 없습니다.
            </p>
            <label className="check-line">
              <input name="confirmDeletion" type="checkbox" required />
              삭제 내용을 확인했습니다.
            </label>
          </Form>
        </Popup>
      </div>
    </section>
  );
}
