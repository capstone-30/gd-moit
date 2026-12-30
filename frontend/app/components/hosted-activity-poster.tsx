import NextImage from "next/image";
import {
  type HostedActivityType,
  hostedActivities,
} from "../../../shared/hosted-activities";

import { IconTile } from "./icons";

// Node ESM exposes Next's CommonJS module before unwrapping its default export.
const PosterImage = (
  "default" in NextImage ? NextImage.default : NextImage
) as typeof NextImage;

export function ActivityThumbnail({ type }: { type?: HostedActivityType }) {
  const preview = type && hostedActivities[type].preview;
  return preview ? (
    <PosterImage
      unoptimized
      className="row-poster"
      src={preview.small}
      alt=""
      width={48}
      height={60}
      loading="lazy"
      decoding="async"
    />
  ) : (
    <IconTile name="campus" />
  );
}
export function HostedActivityCover({ type }: { type: HostedActivityType }) {
  const activity = hostedActivities[type];
  return (
    <div className="project-card-cover">
      {activity.preview ? (
        <picture>
          <source
            srcSet={`${activity.preview.small} 600w, ${activity.preview.large} ${activity.preview.largeWidth}w`}
            sizes="(max-width: 30rem) 100vw, 30rem"
          />
          <PosterImage
            unoptimized
            loading="lazy"
            src={activity.preview.small}
            alt={`${activity.label} 활동 안내 포스터`}
            width={600}
            height={850}
          />
        </picture>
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
