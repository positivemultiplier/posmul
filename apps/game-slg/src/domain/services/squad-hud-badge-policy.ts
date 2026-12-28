/**
 * 월드맵 우측 부대 퀵 HUD 배지 & 출진 가능 상태 SSOT (`squad-hud-badge-policy.ts`)
 * - 《삼국지: 전략판 / 천하결전》 핵심 UX: 우측 부대 초상화만 보고
 *   ① 병종(기/방/궁/창/공) ② 중상(<50%) ③ 저체력(<20 출진 불가)을 1초 만에 판별
 * - 순수 TypeScript 도메인 서비스
 */
import { TROOP_LABELS, type TroopType } from "../value-objects/troop-type";

export const MIN_MARCH_STAMINA = 20;

export interface TroopHudBadgeMeta {
  readonly troopType: TroopType;
  readonly shortChar: string;
  readonly fullLabel: string;
  readonly badgeClass: string;
}

const TROOP_HUD_BADGE_MAP: Record<TroopType, TroopHudBadgeMeta> = {
  CAVALRY: {
    troopType: "CAVALRY",
    shortChar: "기",
    fullLabel: TROOP_LABELS.CAVALRY,
    badgeClass: "border-rose-300/85 bg-[#5E1D24] text-rose-100",
  },
  SHIELD: {
    troopType: "SHIELD",
    shortChar: "방",
    fullLabel: TROOP_LABELS.SHIELD,
    badgeClass: "border-amber-300/85 bg-[#523914] text-amber-100",
  },
  ARCHER: {
    troopType: "ARCHER",
    shortChar: "궁",
    fullLabel: TROOP_LABELS.ARCHER,
    badgeClass: "border-emerald-300/85 bg-[#174734] text-emerald-100",
  },
  SPEAR: {
    troopType: "SPEAR",
    shortChar: "창",
    fullLabel: TROOP_LABELS.SPEAR,
    badgeClass: "border-sky-300/85 bg-[#1B3A5C] text-sky-100",
  },
  SIEGE: {
    troopType: "SIEGE",
    shortChar: "공",
    fullLabel: TROOP_LABELS.SIEGE,
    badgeClass: "border-purple-300/85 bg-[#3F2357] text-purple-100",
  },
};

export function getTroopHudBadgeMeta(troopType: TroopType | null | undefined): TroopHudBadgeMeta {
  return TROOP_HUD_BADGE_MAP[troopType ?? "SPEAR"] ?? TROOP_HUD_BADGE_MAP.SPEAR;
}

export interface SquadHudReadiness {
  readonly isWounded: boolean;
  readonly isLowStamina: boolean;
  readonly canMarchNow: boolean;
  readonly tooltipWarning: string | null;
}

/** 부대 병력·체력 기반 출진 준비 상태 판정 */
export function evaluateSquadHudReadiness(params: {
  readonly hasCommander: boolean;
  readonly troopsCount: number;
  readonly maxTroops: number;
  readonly stamina: number;
  readonly isIdle: boolean;
}): SquadHudReadiness {
  const { hasCommander, troopsCount, maxTroops, stamina, isIdle } = params;
  if (!hasCommander) {
    return {
      isWounded: false,
      isLowStamina: false,
      canMarchNow: false,
      tooltipWarning: "미편성 · 클릭해 부대 편성",
    };
  }

  const safeMax = Math.max(1, maxTroops);
  const troopsPct = Math.round((Math.max(0, troopsCount) / safeMax) * 100);
  const isWounded = troopsPct < 50;
  const isLowStamina = stamina < MIN_MARCH_STAMINA;
  const canMarchNow = isIdle && troopsCount > 0 && !isLowStamina;

  let tooltipWarning: string | null = null;
  if (isLowStamina) {
    tooltipWarning = `체력 부족 (${stamina}/${MIN_MARCH_STAMINA} 미만 출진 불가)`;
  } else if (isWounded) {
    tooltipWarning = `중상 (${troopsPct}% · 보충 권장)`;
  }

  return {
    isWounded,
    isLowStamina,
    canMarchNow,
    tooltipWarning,
  };
}
