const paths = {
  home: (
    <>
      <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" />
      <path d="M9 21v-8h6v8" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  plus: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="6" />
      <path d="M12 8v8m-4-4h8" />
    </>
  ),
  campus: <path d="m3 8 9-5 9 5-9 5-9-5Zm3 2v7c4 3 8 3 12 0v-7M21 8v8" />,
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
    </>
  ),
  study: (
    <>
      <rect x="4.5" y="5" width="15" height="10.5" rx="2" />
      <path d="M2.5 19.5h19M9.5 9l-1.8 1.4L9.5 12M14.5 9l1.8 1.4-1.8 1.6" />
    </>
  ),
  coffee: (
    <>
      <path d="M4.5 9h12v6.5a4.5 4.5 0 0 1-4.5 4.5H9a4.5 4.5 0 0 1-4.5-4.5Z" />
      <path d="M16.5 10.5h1.2a2.6 2.6 0 0 1 0 5.2h-1.2M8.5 3v2.6M12.5 3v2.6" />
    </>
  ),
  lunch: (
    <>
      <path d="M3 11.5h18a9 9 0 0 1-5 8H8a9 9 0 0 1-5-8Z" />
      <path d="M9 8c0-1.6 1.2-1.6 1.2-3.2M13.5 8c0-1.6 1.2-1.6 1.2-3.2" />
    </>
  ),
  reflection: (
    <>
      <path d="M6 3.5h11a2 2 0 0 1 2 2V20.5H7.5A2.5 2.5 0 0 1 5 18V4.5a1 1 0 0 1 1-1Z" />
      <path d="M5 18a2.5 2.5 0 0 1 2.5-2.5H19M9 8h6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5.2l3.4 2" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  block: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m5.8 5.8 12.4 12.4" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3v2.6M12 18.4V21M3 12h2.6M18.4 12H21M5.6 5.6l1.9 1.9M16.5 16.5l1.9 1.9M5.6 18.4l1.9-1.9M16.5 7.5l1.9-1.9" />
    </>
  ),
  left: <path d="m15 5-7 7 7 7" />,
  right: <path d="m9 5 7 7-7 7" />,
  down: <path d="m5 9 7 7 7-7" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
};
export type IconName = keyof typeof paths;

// 아이콘은 항상 라벨과 함께 쓰므로 보조 기술에는 숨긴다.
export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
export function IconTile({ name }: { name: IconName }) {
  return (
    <span className="icon-tile" aria-hidden="true">
      <Icon name={name} />
    </span>
  );
}
