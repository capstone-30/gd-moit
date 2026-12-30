import AccountControls from "../../components/account-controls";
import ProfileCards, { ProfileHeader } from "../../components/profile-cards";
import { requireAccount } from "../../components/server-session";

export const metadata = { title: "프로필" };

export default async function SettingsPage() {
  const account = await requireAccount("institution");
  return (
    <div className="profile-page">
      <ProfileHeader>
        <span className="break-word">{account.email}</span>
        <br />
        대학 담당자
      </ProfileHeader>
      <ProfileCards
        cards={[
          {
            id: "account-info",
            label: "계정 정보",
            icon: "profile",
            help: "학교 이메일과 계정 유형",
            content: (
              <section className="detail-section">
                <h2>계정 정보</h2>
                <dl className="profile-account-facts">
                  <div>
                    <dt>학교 이메일</dt>
                    <dd className="break-word">{account.email}</dd>
                  </div>
                  <div>
                    <dt>계정 유형</dt>
                    <dd>대학 담당자</dd>
                  </div>
                </dl>
              </section>
            ),
          },
          {
            id: "account",
            label: "계정",
            icon: "gear",
            help: "로그아웃, 탈퇴",
            content: <AccountControls />,
          },
        ]}
      />
    </div>
  );
}
