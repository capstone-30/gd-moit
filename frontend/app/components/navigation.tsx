"use client";
import { usePathname } from "next/navigation";
import { accountHome } from "../../../shared/account";
import AppLink from "./app-link";
import { Icon } from "./icons";

export function navigationLinks(pathname: string, institution: boolean) {
  const links = institution
    ? ([
        { href: "/institutions", label: "홈", icon: "home" },
        {
          href: "/institutions/projects/new",
          label: "프로젝트 생성",
          icon: "plus",
        },
        {
          href: "/institutions/meetings",
          label: "프로젝트 관리",
          icon: "dashboard",
        },
        { href: "/institutions/esg", label: "ESG 성과", icon: "campus" },
        { href: "/institutions/settings", label: "프로필", icon: "profile" },
      ] as const)
    : ([
        { href: accountHome("student"), label: "홈", icon: "home" },
        { href: "/meetings", label: "모임 찾기", icon: "search" },
        { href: "/meetings/new", label: "모임 열기", icon: "plus" },
        { href: "/meetings/manage", label: "모임 관리", icon: "dashboard" },
        { href: "/profile", label: "프로필", icon: "profile" },
      ] as const);
  if (
    !institution &&
    (pathname === "/meetings/institution" ||
      pathname.startsWith("/meetings/institution/"))
  )
    pathname = "/meetings/manage";
  const active = links
    .filter(({ href }) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return links.map((link) => ({ ...link, active: link.href === active }));
}
// 넓은 화면에서는 상단 막대, 모바일에서는 하단 탭 바로 같은 메뉴를 표시한다.
export default function Navigation({
  institution = false,
}: {
  institution?: boolean;
}) {
  const pathname = usePathname();
  return (
    <header className="app-bar">
      <div className="app-bar-inner">
        <AppLink
          className="app-brand"
          href={accountHome(institution ? "institution" : "student")}
          aria-label="모잇 홈으로 이동"
        >
          <svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true">
            <rect width="64" height="64" rx="14.72" fill="#0D57A7" />
            <g fill="#F9F6F0">
              <circle cx="24" cy="18" r="4" />
              <circle cx="40" cy="18" r="4" />
            </g>
            <path
              d="M16 46V37C16 27 32 27 32 37V46M32 37C32 27 48 27 48 37V46"
              fill="none"
              stroke="#F9F6F0"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          모잇
        </AppLink>
        <nav className="app-menu" aria-label="주 메뉴">
          {navigationLinks(pathname, institution).map(
            ({ href, label, icon, active }) => {
              const compact =
                label === "프로젝트 생성"
                  ? "생성"
                  : label === "프로젝트 관리"
                    ? "관리"
                    : null;
              return (
                <AppLink
                  key={href}
                  href={href}
                  aria-label={label}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon name={icon} />
                  <span data-long={compact ? true : undefined}>{label}</span>
                  {compact && (
                    <span className="app-menu-compact" aria-hidden="true">
                      {compact}
                    </span>
                  )}
                </AppLink>
              );
            },
          )}
        </nav>
      </div>
    </header>
  );
}
