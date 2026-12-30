"use client";
import { createContext, type ReactNode, useEffect, useState } from "react";
import { Icon, type IconName, IconTile } from "./icons";
import { ConfirmDialog, PopupDialog } from "./popup";

// 저장 후 닫을 때 메시지를 넘기면 닫힌 팝업 대신 설정 메뉴 위에 표시한다.
export const CloseProfileCard = createContext((_message?: string) => {});

export type ProfileCard = {
  id: string;
  label: string;
  icon: IconName;
  // 메뉴 행에 보여 줄 설명과 현재 값
  help?: string;
  value?: string;
  // 같은 group끼리 한 묶음으로 표시한다.
  group?: string;
  content: ReactNode;
  dirty?: boolean;
  busy?: boolean;
  onDiscard?: () => void;
};

export function ProfileHeader({ children }: { children?: ReactNode }) {
  return (
    <div className="profile-header">
      <span className="profile-mark" aria-hidden="true">
        <Icon name="profile" size={32} />
      </span>
      <div>
        <h1>프로필</h1>
        {children && <p className="lede">{children}</p>}
      </div>
    </div>
  );
}

export default function ProfileCards({ cards }: { cards: ProfileCard[] }) {
  const [active, setActive] = useState<string | null>(null),
    [confirming, setConfirming] = useState(false),
    [notice, setNotice] = useState("");
  useEffect(() => {
    function fromHash() {
      setActive(
        cards.find((card) => `#${card.id}` === window.location.hash)?.id ??
          null,
      );
    }
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => {
      window.removeEventListener("hashchange", fromHash);
    };
  }, [cards]);

  function open(id: string) {
    window.history.replaceState(window.history.state, "", `#${id}`);
    setNotice("");
    setActive(id);
  }
  function close(message = "") {
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search,
    );
    setNotice(message);
    setActive(null);
  }
  function requestClose(card: ProfileCard) {
    if (card.busy) return;
    if (card.dirty) setConfirming(true);
    else close();
  }
  function discard(card: ProfileCard) {
    if (card.busy) return;
    setConfirming(false);
    card.onDiscard?.();
    close();
  }
  const current = cards.find((card) => card.id === active);
  const groups = [...new Set(cards.map((card) => card.group))];
  return (
    <>
      <p className="feedback success-message" role="status">
        {notice}
      </p>
      <div className="list-groups">
        {groups.map((group) => (
          <section
            className="list-panel"
            key={group ?? ""}
            aria-label={group ?? "프로필 설정"}
          >
            {group && (
              <div className="list-panel-heading">
                <h2>{group}</h2>
              </div>
            )}
            <ul className="rows">
              {cards
                .filter((card) => card.group === group)
                .map((card) => (
                  <li key={card.id}>
                    <button
                      type="button"
                      className="row row-button"
                      aria-haspopup="dialog"
                      onClick={() => open(card.id)}
                    >
                      <IconTile name={card.icon} />
                      <span className="row-text">
                        <strong>{card.label}</strong>
                        {card.help && <span>{card.help}</span>}
                      </span>
                      {card.value && (
                        <span className="row-value">{card.value}</span>
                      )}
                      <Icon name="right" size={20} />
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
      {cards.map((card) => (
        <PopupDialog
          key={card.id}
          title={card.label}
          open={active === card.id}
          onClose={() => requestClose(card)}
        >
          <div className="profile-panel">
            <CloseProfileCard value={close}>{card.content}</CloseProfileCard>
          </div>
        </PopupDialog>
      ))}
      <ConfirmDialog
        open={confirming && !!current}
        title="변경한 내용을 삭제하겠습니까?"
        message="지금 돌아가면 변경한 내용이 모두 삭제됩니다."
        confirmLabel="삭제"
        cancelLabel="계속 변경"
        onConfirm={() => current && discard(current)}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
