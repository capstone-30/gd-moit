import AppLink from "./components/app-link";
export default function NotFound() {
  return (
    <div className="empty-state">
      <h1>찾을 수 없는 화면입니다.</h1>
      <p>주소가 바뀌었거나 삭제된 화면입니다.</p>
      <AppLink className="button primary" href="/">
        홈으로 돌아가기
      </AppLink>
    </div>
  );
}
