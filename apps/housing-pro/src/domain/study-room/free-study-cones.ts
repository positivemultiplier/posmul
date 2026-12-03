/**
 * 스터디룸 무료 스터디콘 통합 카탈로그 (100% 무료 · 12종)
 * - 2.5D 일러스트 콘 7종 (자동 진화 Lv.1~4 + 무료 테마)
 * - 1시간 진화 SVG 콘 5종 (열공 불꽃 · 부엉이 · 청룡 · 복냥이 · 황금 사자)
 * - 유료 결제 항목은 노출하지 않음
 */

import {
  resolveStudyConeProgress,
  type StudyConeProgressSnapshot,
  type StudyConeStageLevel,
} from "./study-cone-evolution";

export type FreeStudyConeCategory = "evolution" | "theme" | "vector";

export interface FreeStudyConeItem {
  id: string;
  name: string;
  subtitle: string;
  category: FreeStudyConeCategory;
  /** 2.5D 일러스트 경로 (vector 타입일 때는 null) */
  artSrc: string | null;
  /** SVG 진화 캐릭터 패밀리 ID (vector 타입 전용) */
  svgFamily?: "CLASSIC_FLAME" | "FIRE_OWL" | "BLUE_DRAGON" | "LUCKY_CAT" | "GOLD_LION";
  ringColor: string;
  perkLabel: string;
  /** 무료 해금에 필요한 오늘 집중 시간(초). 0이면 즉시 무료 장착 */
  unlockFocusSeconds: number;
  linkedStageLevel?: StudyConeStageLevel;
}

export const FREE_STUDY_CONE_STORAGE_KEY = "housing_pro_equipped_free_cone_v1";
export const FREE_STUDY_CONE_SYNC_EVENT = "housing-pro-free-cone-sync";

export const FREE_STUDY_CONE_CATALOG: FreeStudyConeItem[] = [
  {
    id: "auto-evolution",
    name: "자동 진화 부엉이 (추천)",
    subtitle: "집중 시간에 따라 Lv.1 → Lv.4로 자동 진화",
    category: "evolution",
    artSrc: "/art/cone-lv1.jpg",
    ringColor: "#10B981",
    perkLabel: "실시간 4단계 일러스트 진화",
    unlockFocusSeconds: 0,
  },
  {
    id: "free-sprout-owl",
    name: "도토리 새싹 부엉이",
    subtitle: "차분하게 첫 페이지를 펼치는 기본 스터디콘",
    category: "evolution",
    artSrc: "/art/cone-lv1.jpg",
    ringColor: "#34D399",
    perkLabel: "새싹 연필 · 원목 책상",
    unlockFocusSeconds: 0,
    linkedStageLevel: 1,
  },
  {
    id: "free-glasses-owl",
    name: "안경 낀 필기 부엉이",
    subtitle: "15분 집중 시 무료 해금되는 필기 마스터",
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
    subtitle: "45분 집중 시 무료 해금되는 딥포커스 현자",
    category: "evolution",
    artSrc: "/art/cone-lv3.jpg",
    ringColor: "#FB923C",
    perkLabel: "불꽃 스파클 · 집중 오라",
    unlockFocusSeconds: 45 * 60,
    linkedStageLevel: 3,
  },
  {
    id: "free-worldtree-owl",
    name: "황금 세계수 마스터",
    subtitle: "90분 집중 시 무료 해금되는 전설 스터디콘",
    category: "evolution",
    artSrc: "/art/cone-lv4.jpg",
    ringColor: "#FDE047",
    perkLabel: "황금 월계관 오라",
    unlockFocusSeconds: 90 * 60,
    linkedStageLevel: 4,
  },
  {
    id: "free-cozy-gardener",
    name: "숲속 코지 정원사",
    subtitle: "누구나 바로 장착하는 무료 테마 캐릭터",
    category: "theme",
    artSrc: "/art/gardener-mascot.jpg",
    ringColor: "#2FA87E",
    perkLabel: "따뜻한 온실 램프",
    unlockFocusSeconds: 0,
  },
  {
    id: "free-campfire-owl",
    name: "모닥불 새벽 서재지기",
    subtitle: "새벽·야간 집중에 어울리는 무료 테마",
    category: "theme",
    artSrc: "/art/study-room-campfire.jpg",
    ringColor: "#F97316",
    perkLabel: "모닥불 새벽 오라",
    unlockFocusSeconds: 0,
  },
  {
    id: "CLASSIC_FLAME",
    name: "열공 불꽃 (10단계 진화)",
    subtitle: "매 1시간마다 날개·성좌·왕관으로 진화",
    category: "vector",
    artSrc: null,
    svgFamily: "CLASSIC_FLAME",
    ringColor: "#E07A5F",
    perkLabel: "0h~10h+ 1시간 진화",
    unlockFocusSeconds: 0,
  },
  {
    id: "FIRE_OWL",
    name: "심야 부엉이 (10단계 진화)",
    subtitle: "밤낮없이 기출을 파고드는 집중 수호자",
    category: "vector",
    artSrc: null,
    svgFamily: "FIRE_OWL",
    ringColor: "#D49B38",
    perkLabel: "0h~10h+ 1시간 진화",
    unlockFocusSeconds: 0,
  },
  {
    id: "BLUE_DRAGON",
    name: "합격 청룡 (10단계 진화)",
    subtitle: "시간마다 뿔과 여의주가 깨어나는 영물",
    category: "vector",
    artSrc: null,
    svgFamily: "BLUE_DRAGON",
    ringColor: "#4E89E8",
    perkLabel: "0h~10h+ 1시간 진화",
    unlockFocusSeconds: 0,
  },
  {
    id: "LUCKY_CAT",
    name: "합격 복냥이 (10단계 진화)",
    subtitle: "함정 선지를 피하고 정답만 고르는 고양이",
    category: "vector",
    artSrc: null,
    svgFamily: "LUCKY_CAT",
    ringColor: "#2FA87E",
    perkLabel: "0h~10h+ 1시간 진화",
    unlockFocusSeconds: 0,
  },
  {
    id: "GOLD_LION",
    name: "황금 사자 (10단계 진화)",
    subtitle: "갈기와 왕관이 웅장해지는 수석 돌파 사자",
    category: "vector",
    artSrc: null,
    svgFamily: "GOLD_LION",
    ringColor: "#C9A14A",
    perkLabel: "0h~10h+ 1시간 진화",
    unlockFocusSeconds: 0,
  },
];

export function readEquippedFreeConeId(): string {
  if (typeof window === "undefined") return "auto-evolution";
  try {
    return window.localStorage.getItem(FREE_STUDY_CONE_STORAGE_KEY) || "auto-evolution";
  } catch {
    return "auto-evolution";
  }
}

export function writeEquippedFreeConeId(coneId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FREE_STUDY_CONE_STORAGE_KEY, coneId);
    window.dispatchEvent(new CustomEvent(FREE_STUDY_CONE_SYNC_EVENT, { detail: coneId }));
  } catch {
    // ignore storage errors
  }
}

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

/** 2.5D 일러스트 콘의 현재 시간 기준 이미지 경로 반환 (vector 콘이면 null) */
export function resolveFreeConeArtSrc(
  coneId: string | null | undefined,
  todayFocusSeconds: number
): { artSrc: string; ringColor: string; label: string } | null {
  if (!coneId) return null;
  const item = FREE_STUDY_CONE_CATALOG.find((c) => c.id === coneId);
  if (!item || !item.artSrc) return null;
  if (item.id === "auto-evolution") {
    const snap = resolveStudyConeProgress(todayFocusSeconds, null);
    return {
      artSrc: snap.current.artSrc,
      ringColor: snap.current.ringColor,
      label: snap.current.title,
    };
  }
  return {
    artSrc: item.artSrc,
    ringColor: item.ringColor,
    label: item.name,
  };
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
  if (equipped.category === "theme" && equipped.artSrc && params.previewLevel === null) {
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
