/**
 * 스터디룸 무료 스터디콘 카탈로그 (100% 무료 구성)
 * - 기본 무료 스터디콘 + 집중 시간/회독 누적 무료 해금 스터디콘만 포함
 * - 유료 결제 항목은 노출하지 않음 (추후 시즌 한정 확장 대비 구조)
 */

import {
  resolveStudyConeProgress,
  type StudyConeProgressSnapshot,
  type StudyConeStageLevel,
} from "./study-cone-evolution";

export type FreeStudyConeCategory = "evolution" | "theme";

export interface FreeStudyConeItem {
  id: string;
  name: string;
  subtitle: string;
  category: FreeStudyConeCategory;
  artSrc: string;
  ringColor: string;
  perkLabel: string;
  /** 무료 해금에 필요한 오늘 집중 시간(초). 0이면 즉시 무료 장착 */
  unlockFocusSeconds: number;
  /** 시간 진화 단계와 연결된 경우 해당 레벨 */
  linkedStageLevel?: StudyConeStageLevel;
}

export const FREE_STUDY_CONE_STORAGE_KEY = "housing_pro_equipped_free_cone_v1";

export const FREE_STUDY_CONE_CATALOG: FreeStudyConeItem[] = [
  {
    id: "auto-evolution",
    name: "자동 진화 부엉이 (추천)",
    subtitle: "집중 시간에 따라 Lv.1 → Lv.4로 자동 변신",
    category: "evolution",
    artSrc: "/art/cone-lv1.jpg",
    ringColor: "#4ADE80",
    perkLabel: "실시간 4단계 진화 오라",
    unlockFocusSeconds: 0,
  },
  {
    id: "free-sprout-owl",
    name: "도토리 새싹 부엉이",
    subtitle: "차분하게 첫 페이지를 펼치는 기본 스터디콘",
    category: "evolution",
    artSrc: "/art/cone-lv1.jpg",
    ringColor: "#4ADE80",
    perkLabel: "새싹 연필 · 원목 책상",
    unlockFocusSeconds: 0,
    linkedStageLevel: 1,
  },
  {
    id: "free-glasses-owl",
    name: "안경 낀 필기 부엉이",
    subtitle: "15분 이상 집중 시 무료 해금되는 필기 마스터",
    category: "evolution",
    artSrc: "/art/cone-lv2.jpg",
    ringColor: "#FBBF24",
    perkLabel: "따뜻한 스탠드 오라",
    unlockFocusSeconds: 15 * 60,
    linkedStageLevel: 2,
  },
  {
    id: "free-flame-owl",
    name: "불꽃 현자 부엉이",
    subtitle: "45분 이상 집중 시 무료 해금되는 딥포커스 현자",
    category: "evolution",
    artSrc: "/art/cone-lv3.jpg",
    ringColor: "#FB923C",
    perkLabel: "불꽃 스파클 · 사과 2개",
    unlockFocusSeconds: 45 * 60,
    linkedStageLevel: 3,
  },
  {
    id: "free-worldtree-owl",
    name: "황금 세계수 마스터",
    subtitle: "90분 이상 집중 시 무료 해금되는 전설 스터디콘",
    category: "evolution",
    artSrc: "/art/cone-lv4.jpg",
    ringColor: "#FDE047",
    perkLabel: "황금 월계관 회전 오라",
    unlockFocusSeconds: 90 * 60,
    linkedStageLevel: 4,
  },
  {
    id: "free-cozy-gardener",
    name: "숲속 코지 정원사",
    subtitle: "누구나 바로 장착할 수 있는 무료 테마 캐릭터",
    category: "theme",
    artSrc: "/art/gardener-mascot.jpg",
    ringColor: "#34D399",
    perkLabel: "따뜻한 온실 램프",
    unlockFocusSeconds: 0,
  },
  {
    id: "free-campfire-owl",
    name: "모닥불 새벽 서재지기",
    subtitle: "새벽·야간 집중에 어울리는 무료 테마 스터디콘",
    category: "theme",
    artSrc: "/art/study-room-campfire.jpg",
    ringColor: "#F97316",
    perkLabel: "타닥타닥 모닥불 오라",
    unlockFocusSeconds: 0,
  },
];

export function isFreeStudyConeUnlocked(
  item: FreeStudyConeItem,
  todayFocusSeconds: number
): boolean {
  return todayFocusSeconds >= item.unlockFocusSeconds;
}

export function findFreeStudyConeById(id: string | null | undefined): FreeStudyConeItem {
  return (
    FREE_STUDY_CONE_CATALOG.find((item) => item.id === id) ?? FREE_STUDY_CONE_CATALOG[0]
  );
}

export const STUDY_ROOM_SOCRATIC_QUESTIONS = [
  "방금 집중한 내용 중, 내일 아침까지 꼭 기억하고 싶은 한 문장은 무엇인가요?",
  "오늘 가장 헷갈렸거나 다시 정리하고 싶은 핵심 개념 1가지는 무엇인가요?",
  "방금 공부한 내용을 친구에게 한 줄로 설명해 준다면?",
] as const;

export function resolveEquippedFreeConeProgress(params: {
  effectiveSeconds: number;
  equippedConeId: string;
  previewLevel: StudyConeStageLevel | null;
}): StudyConeProgressSnapshot {
  const equipped = findFreeStudyConeById(params.equippedConeId);
  const forcedStage =
    params.previewLevel ??
    (equipped.id !== "auto-evolution" && equipped.linkedStageLevel
      ? equipped.linkedStageLevel
      : null);
  const base = resolveStudyConeProgress(params.effectiveSeconds, forcedStage);
  if (equipped.category === "theme" && params.previewLevel === null) {
    return {
      ...base,
      current: {
        ...base.current,
        title: equipped.name,
        subtitle: equipped.subtitle,
        artSrc: equipped.artSrc,
        ringColor: equipped.ringColor,
        deskPerk: equipped.perkLabel,
      },
    };
  }
  return base;
}
