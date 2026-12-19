"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className="empty-state">
      <h1>화면을 불러오지 못했습니다.</h1>
      <p>잠시 후 다시 시도해주세요.</p>
      <div className="form-actions">
        <button type="button" className="button primary" onClick={reset}>
          다시 시도
        </button>
        <a className="button" href="/">
          홈으로 돌아가기
        </a>
      </div>
    </div>
  );
}
