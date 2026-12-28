/**
 * 컨텍스트 기반 동적 BGM 선택 순수 정책
 * - 현재 모달, 교전/공성 여부, 시즌 최종일(Day 3 배수진)에 따라 최적 BGM 트랙을 결정
 */

export type SceneBgmTrack = "OFF" | "PEACE" | "WAR" | "CALM" | "LAST_STAND";

export interface SceneBgmInput {
  readonly modal: string;
  readonly hasActiveCombat: boolean;
  readonly isSiegeOpen: boolean;
  readonly seasonDay: number;
}

export interface BgmTrackMeta {
  readonly mode: SceneBgmTrack;
  readonly shortLabel: string;
  readonly fullLabel: string;
  readonly icon: "off" | "calm" | "peace" | "war" | "lastStand";
}

export const BGM_TRACK_META: Readonly<Record<SceneBgmTrack, BgmTrackMeta>> = {
  OFF: {
    mode: "OFF",
    shortLabel: "BGM OFF",
    fullLabel: "배경음악 꺼짐",
    icon: "off",
  },
  CALM: {
    mode: "CALM",
    shortLabel: "주성 평온",
    fullLabel: "내성 장엄 평온 (호른·현악 심포니)",
    icon: "calm",
  },
  PEACE: {
    mode: "PEACE",
    shortLabel: "중원 서사",
    fullLabel: "중원 대서사시 (월드맵)",
    icon: "peace",
  },
  WAR: {
    mode: "WAR",
    shortLabel: "전장 군악",
    fullLabel: "전장 공성 군악 (교전·출진)",
    icon: "war",
  },
  LAST_STAND: {
    mode: "LAST_STAND",
    shortLabel: "배수진 결전",
    fullLabel: "Day 3 최종 결전 (배수진)",
    icon: "lastStand",
  },
};

const CALM_MODALS = new Set([
  "CASTLE",
  "BACKPACK",
  "APPEARANCE",
  "WELFARE",
  "TAVERN",
  "PROFESSION",
  "DONATION",
]);

const WAR_MODALS = new Set([
  "EXPEDITION",
  "MARCH_FORMATION",
  "REPORTS",
  "SQUAD",
  "TACTICS",
]);

/** 현재 게임 화면 맥락에 가장 어울리는 BGM 트랙 결정 */
export function resolveSceneBgmMode(input: SceneBgmInput): Exclude<SceneBgmTrack, "OFF"> {
  if (input.modal === "AUTH") {
    return "PEACE";
  }

  // 공성 캠프가 열려 있거나 월드에서 실제 교전/충돌이 발생 중이면 전장/배수진 음악 최우선
  if (input.isSiegeOpen || input.hasActiveCombat) {
    return input.seasonDay >= 3 ? "LAST_STAND" : "WAR";
  }

  if (WAR_MODALS.has(input.modal)) {
    return input.seasonDay >= 3 ? "LAST_STAND" : "WAR";
  }

  if (CALM_MODALS.has(input.modal)) {
    return "CALM";
  }

  // Day 3 최종 결전 월드맵
  if (input.seasonDay >= 3) {
    return "LAST_STAND";
  }

  return "PEACE";
}
