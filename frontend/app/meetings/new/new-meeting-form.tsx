"use client";
import { useState } from "react";
import type { Config } from "../../../../shared/contracts";
import {
  type MeetingType,
  meetingTypes,
} from "../../../../shared/meeting-types";
import { CapacityDots } from "../../components/client";
import { IconTile } from "../../components/icons";
import { Choice, StepFlow, StepTextField } from "../../components/step-flow";
import { rpc } from "../../components/trpc";

const typeDescriptions: Record<MeetingType, string> = {
  study: "모여서 각자 공부해요",
  coffee: "커피 마시며 이야기해요",
  lunch: "점심을 함께 먹어요",
  reflection: "한 일을 돌아보고 나눠요",
};

export default function NewMeetingForm({
  termId,
  places,
}: {
  termId: string;
  places: Config["places"];
}) {
  const [type, setType] = useState<MeetingType>("study");
  const [topic, setTopic] = useState("");
  const [placeId, setPlaceId] = useState("");
  const [capacity, setCapacity] = useState(3);
  const [dirty, setDirty] = useState(false);
  function choose(update: () => void) {
    update();
    setDirty(true);
  }
  return (
    <StepFlow
      label="모임 열기"
      back={{ href: "/meetings", label: "모임 찾기로 돌아가기" }}
      submitLabel="모임 열기"
      successMessage="모임을 열었어요."
      dirty={dirty}
      onDirtyChange={setDirty}
      submit={async () => {
        const { data } = await rpc.meetings.create.mutate({
          termId,
          topic,
          type,
          placeId,
          capacity,
          twoPersonAcknowledged: capacity === 2,
        });
        return `/meetings/manage/${data.id}`;
      }}
      confirm={{
        title: "이대로 모임을 열까요?",
        help: "일정은 참여자가 모이면 함께 정해요.",
        summary: [
          { term: "유형", value: meetingTypes[type] },
          { term: "제목", value: topic },
          { term: "장소", value: places.find((p) => p.id === placeId)?.name },
          { term: "인원", value: `${capacity}명` },
        ],
      }}
      steps={[
        {
          title: "어떤 모임을 열까요?",
          content: (
            <fieldset className="choices">
              <legend className="sr-only">모임 유형</legend>
              {(Object.keys(meetingTypes) as MeetingType[]).map((value) => (
                <Choice
                  key={value}
                  name="type"
                  value={value}
                  checked={type === value}
                  lead={<IconTile name={value} />}
                  title={meetingTypes[value]}
                  help={typeDescriptions[value]}
                  onSelect={() => choose(() => setType(value))}
                />
              ))}
            </fieldset>
          ),
        },
        {
          title: "모임 이름을 지어 주세요",
          help: "무엇을 함께할지 드러나면 좋아요.",
          content: (
            <StepTextField
              id="new-topic"
              name="topic"
              label="모임 제목"
              value={topic}
              placeholder="예: 둘이서 알고리즘 모각공"
              onChange={(value) => choose(() => setTopic(value))}
            />
          ),
        },
        {
          title: "어디에서 만날까요?",
          help: "학교에서 지정한 캠퍼스 내·주변 공개 장소예요.",
          content: (
            <fieldset className="choices">
              <legend className="sr-only">장소</legend>
              {places.map((place) => (
                <Choice
                  key={place.id}
                  name="place"
                  value={place.id}
                  checked={placeId === place.id}
                  lead={<IconTile name="pin" />}
                  title={place.name}
                  onSelect={() => choose(() => setPlaceId(place.id))}
                />
              ))}
            </fieldset>
          ),
        },
        {
          title: "몇 명이 모일까요?",
          help: "나를 포함한 인원이에요.",
          content: (
            <fieldset className="choices">
              <legend className="sr-only">인원</legend>
              {[2, 3, 4].map((n) => (
                <Choice
                  key={n}
                  name="capacity"
                  value={String(n)}
                  checked={capacity === n}
                  lead={
                    <span className="choice-dots" aria-hidden="true">
                      <CapacityDots capacity={n} memberCount={1} />
                    </span>
                  }
                  title={`${n}명`}
                  help={n === 2 ? "둘이서만 만나는 모임이에요" : undefined}
                  onSelect={() => choose(() => setCapacity(n))}
                />
              ))}
            </fieldset>
          ),
        },
      ]}
    />
  );
}
