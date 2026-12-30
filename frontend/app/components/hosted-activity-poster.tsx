import {
  type HostedActivityType,
  hostedActivities,
} from "../../../shared/hosted-activities";

export function HostedActivityCover({ type }: { type: HostedActivityType }) {
  const activity = hostedActivities[type];
  return (
    <div className="project-card-cover">
      {activity.preview ? (
        // 카드와 상세에는 축소본을 쓰고, 원본은 "포스터 원본 보기" 링크에서만 내려받는다.
        <img
          loading="lazy"
          decoding="async"
          src={activity.preview.small}
          srcSet={`${activity.preview.small} 600w, ${activity.preview.large} ${activity.preview.largeWidth}w`}
          sizes="(max-width: 30rem) 100vw, 30rem"
          alt={`${activity.label} 활동 안내 포스터`}
          width={600}
          height={850}
        />
      ) : (
        <span aria-hidden="true">＋</span>
      )}
    </div>
  );
}

export function HostedActivityPoster({ type }: { type: HostedActivityType }) {
  const activity = hostedActivities[type];
  return activity.poster ? (
    <a
      className="activity-poster"
      href={activity.poster}
      target="_blank"
      rel="noreferrer"
      aria-label={`${activity.label} 포스터 원본 보기 (새 탭)`}
    >
      <HostedActivityCover type={type} />
    </a>
  ) : null;
}
