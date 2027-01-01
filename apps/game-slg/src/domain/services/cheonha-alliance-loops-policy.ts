/**
 * 《삼국지: 천하결전》 MOD-14 동맹 4대 핵심 순환 루프 도메인 정책 (SSOT)
 * - 보급품 운송 · 반란군 숙청/옥석 경매 배당 · 48h 원정 · 5인 결의 위탁 & 건국(국책)
 * - 외부 의존성 0 (순수 함수)
 */

import {
  calculateRebelPurgeAuctionDividend,
  EXPEDITION_RECHARGE_HOURS,
} from "./cheongyeol-alliance-buildings";

export const SUPPLY_TRANSPORT_COOLDOWN_MS = 4 * 60 * 60 * 1000; // 4시간
export const REBEL_PURGE_STAMINA_COST = 15;
export const SWORN_UPGRADE_GOLD_COSTS: Readonly<Record<1 | 2 | 3, number>> = {
  1: 0,
  2: 800,
  3: 1600,
};

export interface PlayerAllianceLoopsState {
  readonly lastSupplyAtMs?: number | null;
  readonly supplyCount?: number;
  readonly lastRebelPurgeDayKey?: string | null;
  readonly rebelPurgeCount?: number;
  readonly totalAuctionGoldEarned?: number;
  readonly lastExpeditionAtMs?: number | null;
  readonly expeditionCount?: number;
  readonly swornLevel?: 1 | 2 | 3;
  readonly swornName?: string | null;
  readonly swornFriendship?: number;
  readonly swornDelegatedSquadIds?: ReadonlyArray<string>;
  readonly nationFounded?: boolean;
  readonly nationTitle?: string | null;
}

/**
 * 1) 동맹 보급품 운송 판정 (관청: 쿨타임 -25%, 창고: 보상 +40%)
 */
export function evaluateSupplyTransportAction(params: {
  readonly hasAlliance: boolean;
  readonly hasOfficeBuilding: boolean;
  readonly hasWarehouseBuilding: boolean;
  readonly lastSupplyAtMs?: number | null;
  readonly nowMs: number;
}):
  | {
      readonly ok: true;
      readonly resourceEachGain: number;
      readonly meritGain: number;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  if (!params.hasAlliance) {
    return { ok: false, reason: "동맹 소속 상태에서만 보급품 운송을 실행할 수 있습니다." };
  }
  const effectiveCooldownMs = params.hasOfficeBuilding
    ? Math.round(SUPPLY_TRANSPORT_COOLDOWN_MS * 0.75)
    : SUPPLY_TRANSPORT_COOLDOWN_MS;
  if (params.lastSupplyAtMs && params.nowMs - params.lastSupplyAtMs < effectiveCooldownMs) {
    const remMin = Math.ceil((effectiveCooldownMs - (params.nowMs - params.lastSupplyAtMs)) / 60_000);
    return { ok: false, reason: `보급품 운송 대기 중입니다 (약 ${remMin}분 남음).` };
  }
  const resourceEachGain = params.hasWarehouseBuilding ? 840 : 600;
  const meritGain = 80;
  return {
    ok: true,
    resourceEachGain,
    meritGain,
    note: `🚚 보급품 운송 완료! 4자원 각 +${resourceEachGain.toLocaleString()} · 전공 +${meritGain}`,
  };
}

/**
 * 2) 반란군 숙청 & 옥석 경매 배당 (일일 1회 · 종군 막사 건설 시 전공 +15%)
 */
export function evaluateRebelPurgeAction(params: {
  readonly hasAlliance: boolean;
  readonly hasCampBarracks: boolean;
  readonly memberCount: number;
  readonly lastRebelPurgeDayKey?: string | null;
  readonly todayKey: string;
}):
  | {
      readonly ok: true;
      readonly goldDividend: number;
      readonly meritGain: number;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  if (!params.hasAlliance) {
    return { ok: false, reason: "동맹 소속 상태에서만 반란군 숙청에 참여할 수 있습니다." };
  }
  if (params.lastRebelPurgeDayKey === params.todayKey) {
    return { ok: false, reason: "오늘 반란군 숙청 및 옥석 경매 배당을 이미 완료했습니다." };
  }
  const safeMembers = Math.max(5, Math.min(60, params.memberCount));
  const simulatedJadePool = safeMembers * 450;
  const auction = calculateRebelPurgeAuctionDividend({
    totalJadeBid: simulatedJadePool,
    participantCount: safeMembers,
  });
  const goldDividend = Math.max(300, auction.goldDividendPerMember);
  const meritGain = params.hasCampBarracks ? 172 : 150;
  return {
    ok: true,
    goldDividend,
    meritGain,
    note: `⚔️ 반란군 숙청 완료! 옥석 경매 배당 동전 +${goldDividend.toLocaleString()} · 전공 +${meritGain}`,
  };
}

/**
 * 3) 동맹 원정 (48시간 1회 회복 · 최초 1회 즉시 가능 · 주성 예비병 손실 0)
 */
export function evaluateAllianceExpeditionAction(params: {
  readonly hasAlliance: boolean;
  readonly lastExpeditionAtMs?: number | null;
  readonly nowMs: number;
}):
  | {
      readonly ok: true;
      readonly goldGain: number;
      readonly meritGain: number;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  if (!params.hasAlliance) {
    return { ok: false, reason: "동맹 소속 상태에서만 동맹 원정에 출전할 수 있습니다." };
  }
  const cooldownMs = EXPEDITION_RECHARGE_HOURS * 60 * 60 * 1000;
  if (params.lastExpeditionAtMs && params.nowMs - params.lastExpeditionAtMs < cooldownMs) {
    const remHours = Math.ceil((cooldownMs - (params.nowMs - params.lastExpeditionAtMs)) / 3_600_000);
    return { ok: false, reason: `원정 횟수가 충전 중입니다 (다음 회복 약 ${remHours}시간 후).` };
  }
  return {
    ok: true,
    goldGain: 900,
    meritGain: 180,
    note: "🧭 동맹 원정 완주! (예비병 손실 0) 동전 +900 · 전공 +180 · 상마령/병법 책자 획득",
  };
}

/**
 * 4) 5인 결의 창설/승급 & 오프라인 2부대 위탁 설정
 */
export function evaluateSwornBrotherhoodUpdate(params: {
  readonly hasAlliance: boolean;
  readonly currentLevel: 1 | 2 | 3;
  readonly targetLevel: 1 | 2 | 3;
  readonly swornName: string;
  readonly delegatedSquadIds: ReadonlyArray<string>;
  readonly currentGold: number;
}):
  | {
      readonly ok: true;
      readonly goldCost: number;
      readonly nextLevel: 1 | 2 | 3;
      readonly cleanName: string;
      readonly cleanSquadIds: ReadonlyArray<string>;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  if (!params.hasAlliance) {
    return { ok: false, reason: "동맹 소속 상태에서만 5인 결의를 설정할 수 있습니다." };
  }
  const cleanName = params.swornName.trim().slice(0, 20) || "도원결의";
  const cleanSquadIds = params.delegatedSquadIds.slice(0, 2);
  const nextLevel: 1 | 2 | 3 = params.targetLevel > params.currentLevel ? params.targetLevel : params.currentLevel;
  const goldCost = nextLevel > params.currentLevel ? SWORN_UPGRADE_GOLD_COSTS[nextLevel] : 0;
  if (params.currentGold < goldCost) {
    return {
      ok: false,
      reason: `결의 Lv.${nextLevel} 승급 동전이 부족합니다 (필요 ${goldCost} / 보유 ${params.currentGold}).`,
    };
  }
  return {
    ok: true,
    goldCost,
    nextLevel,
    cleanName,
    cleanSquadIds,
    note:
      goldCost > 0
        ? `🤝 5인 결의 [${cleanName}] Lv.${nextLevel} 승급 및 오프라인 ${cleanSquadIds.length}부대 위탁 저장!`
        : `🤝 5인 결의 [${cleanName}] 오프라인 ${cleanSquadIds.length}부대 위탁 설정이 저장되었습니다.`,
  };
}

/**
 * 5) 건국(국책) 선포 판정 (T1/T2 주부급 성지 보유 필수)
 */
export function evaluateNationFoundingAction(params: {
  readonly hasAlliance: boolean;
  readonly ownsCapitalTierCity: boolean;
  readonly alreadyFounded: boolean;
  readonly nationTitle: string;
}):
  | {
      readonly ok: true;
      readonly cleanTitle: string;
      readonly meritGain: number;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  if (!params.hasAlliance) {
    return { ok: false, reason: "동맹에 소속되어 있어야 건국을 선포할 수 있습니다." };
  }
  if (params.alreadyFounded) {
    return { ok: false, reason: "이미 건국(국책)을 선포했습니다." };
  }
  if (!params.ownsCapitalTierCity) {
    return { ok: false, reason: "건국을 선포하려면 동맹이 주부급(T1·T2) 성지를 1곳 이상 점령해야 합니다." };
  }
  const cleanTitle = params.nationTitle.trim().slice(0, 10) || "한(漢)";
  return {
    ok: true,
    cleanTitle,
    meritGain: 500,
    note: `👑 국호 [${cleanTitle}] 건국 선포 완료! 동맹 계책이 국책으로 승격 · 전공 +500`,
  };
}
