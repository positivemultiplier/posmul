/**
 * MOD-47: 《삼국지: 천하결전》 기초 가이드 100% 완결 6대 마무리 시스템 SSOT
 * 1) 토지 개발 중 타 플레이어 공격 면역 (5분 대기 중 공격 불가)
 * 2) 체력 자연 회복(3분당 1pt · 기본 200 / 진군 240) & 마이너스(-) 체력 행동 잠금(체력 20 미만 피격 시 귀환 외 불가)
 * 3) 공성 예약(집결 60분 초과 시 예약 · 60분 전 자동 출발 · 주력/철거 역할 구분)
 * 4) 군사훈련 4번째·9번째 관문 수동 군량 보상(자동 불가) & 일일 실패 횟수 제한(5회)
 * 5) 개척 누적/일일 한도(역도 토벌 누적 6회 · 내성 둔전 누적 20회 · 군둔 채굴 타직업 1회/병참 2회)
 * 6) 반란군 숙청 & 동맹 경매(옥석 입찰 → 주간 공헌도·무훈 비례 황금 배당) + 군왕전 Lv.6 병영·훈련소 해금 검증
 * - 저장 경로: vertical_game.players.buildings_json.basic_guide_100
 * - 100% 결정론적 순수 TypeScript (Zero Mock)
 */

import { getKstDayKey } from "./cheonha-yanwu-and-merit-shop-policy";
import { getOfficialMaxStamina } from "./cheonha-official-guide-policy";
import { hydrateS1FinishingState } from "./cheonha-s1-finishing-policy";

export const STAMINA_NATURAL_REGEN_INTERVAL_MS = 3 * 60 * 1000;
export const NEGATIVE_STAMINA_TRIGGER_THRESHOLD = 20;
export const NEGATIVE_STAMINA_FLOOR = -20;

export const SIEGE_RESERVATION_MIN_LEAD_MS = 60 * 60 * 1000;
export const SIEGE_AUTO_DEPART_BEFORE_MS = 60 * 60 * 1000;

export const DRILL_FOOD_REWARD_STAGES: ReadonlyArray<number> = [4, 9];
export const DRILL_FOOD_STAGE_REWARD = 18_000;
export const MAX_DAILY_DRILL_FAILURES = 5;

export const MAX_BANDIT_HUNT_STACK = 6;
export const MAX_INNER_TUNTIAN_STACK = 20;
export const ALLIANCE_MINE_DAILY_OTHER = 1;
export const ALLIANCE_MINE_DAILY_LOGISTICS = 2;
export const MAIN_HALL_BARRACKS_UNLOCK_LEVEL = 6;

export type SiegeReservationRole = "MAIN_FORCE" | "DEMOLITION";

export interface SiegeReservationRecord {
  readonly id: string;
  readonly cityName: string;
  readonly role: SiegeReservationRole;
  readonly siegeStartsAtMs: number;
  readonly autoDepartAtMs: number;
  readonly departed: boolean;
}

export interface BasicGuide100ServerState {
  readonly dayKey: string;
  readonly lastStaminaRegenAtMs: number;
  readonly negativeStaminaPenalty: number; // 0 이하 음수 시 귀환 외 모든 행동 불가
  readonly siegeReservations: ReadonlyArray<SiegeReservationRecord>;
  readonly dailyDrillFailures: number;
  readonly claimedDrillFoodStages: ReadonlyArray<string>; // e.g. "ch1-s4"
  readonly banditHuntCharges: number; // 최대 6 누적
  readonly innerTuntianCharges: number; // 최대 20 누적
  readonly dailyAllianceMineUsed: number;
  readonly auctionJadePool: number;
  readonly auctionBooksWon: number;
  readonly weeklyDividendClaimedDay: string | null;
}

export function hydrateBasicGuide100State(
  raw: unknown,
  nowMs: number = Date.now()
): BasicGuide100ServerState {
  const today = getKstDayKey(nowMs);
  if (!raw || typeof raw !== "object") {
    return {
      dayKey: today,
      lastStaminaRegenAtMs: nowMs,
      negativeStaminaPenalty: 0,
      siegeReservations: [],
      dailyDrillFailures: 0,
      claimedDrillFoodStages: [],
      banditHuntCharges: MAX_BANDIT_HUNT_STACK,
      innerTuntianCharges: MAX_INNER_TUNTIAN_STACK,
      dailyAllianceMineUsed: 0,
      auctionJadePool: 0,
      auctionBooksWon: 0,
      weeklyDividendClaimedDay: null,
    };
  }
  const r = raw as Record<string, unknown>;
  const sameDay = r.dayKey === today;

  const siegeReservations: SiegeReservationRecord[] = Array.isArray(r.siegeReservations)
    ? r.siegeReservations
        .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
        .map((x) => ({
          id: String(x.id ?? ""),
          cityName: String(x.cityName ?? "성지"),
          role: (x.role === "DEMOLITION" ? "DEMOLITION" : "MAIN_FORCE") as SiegeReservationRole,
          siegeStartsAtMs: Number(x.siegeStartsAtMs ?? nowMs),
          autoDepartAtMs: Number(x.autoDepartAtMs ?? nowMs),
          departed: Boolean(x.departed),
        }))
        .filter((x) => x.id.length > 0 && x.siegeStartsAtMs > nowMs - 2 * 60 * 60 * 1000)
    : [];

  const claimedDrillFoodStages = Array.isArray(r.claimedDrillFoodStages)
    ? Array.from(new Set(r.claimedDrillFoodStages.filter((v): v is string => typeof v === "string")))
    : [];

  return {
    dayKey: today,
    lastStaminaRegenAtMs: Number.isFinite(Number(r.lastStaminaRegenAtMs))
      ? Number(r.lastStaminaRegenAtMs)
      : nowMs,
    negativeStaminaPenalty: Number.isFinite(Number(r.negativeStaminaPenalty))
      ? Math.min(0, Math.max(NEGATIVE_STAMINA_FLOOR, Math.floor(Number(r.negativeStaminaPenalty))))
      : 0,
    siegeReservations,
    dailyDrillFailures: sameDay && Number.isFinite(Number(r.dailyDrillFailures))
      ? Math.max(0, Math.floor(Number(r.dailyDrillFailures)))
      : 0,
    claimedDrillFoodStages,
    banditHuntCharges: Number.isFinite(Number(r.banditHuntCharges))
      ? Math.max(0, Math.min(MAX_BANDIT_HUNT_STACK, Math.floor(Number(r.banditHuntCharges))))
      : MAX_BANDIT_HUNT_STACK,
    innerTuntianCharges: Number.isFinite(Number(r.innerTuntianCharges))
      ? Math.max(0, Math.min(MAX_INNER_TUNTIAN_STACK, Math.floor(Number(r.innerTuntianCharges))))
      : MAX_INNER_TUNTIAN_STACK,
    dailyAllianceMineUsed: sameDay && Number.isFinite(Number(r.dailyAllianceMineUsed))
      ? Math.max(0, Math.floor(Number(r.dailyAllianceMineUsed)))
      : 0,
    auctionJadePool: Number.isFinite(Number(r.auctionJadePool))
      ? Math.max(0, Math.floor(Number(r.auctionJadePool)))
      : 0,
    auctionBooksWon: Number.isFinite(Number(r.auctionBooksWon))
      ? Math.max(0, Math.floor(Number(r.auctionBooksWon)))
      : 0,
    weeklyDividendClaimedDay:
      typeof r.weeklyDividendClaimedDay === "string" ? r.weeklyDividendClaimedDay : null,
  };
}

/** 1) 토지 개발 중 타 플레이어 공격 보호 여부 검증 */
export function isTileProtectedByLandDevelopment(params: {
  readonly ownerBuildingsJson: unknown;
  readonly q: number;
  readonly r: number;
  readonly nowMs: number;
}): { readonly protected: boolean; readonly remainingSec: number } {
  const b =
    params.ownerBuildingsJson && typeof params.ownerBuildingsJson === "object"
      ? (params.ownerBuildingsJson as Record<string, unknown>)
      : null;
  const s1Fin = hydrateS1FinishingState(b?.s1_finishing, params.nowMs);
  const match = s1Fin.pendingLandDevs.find(
    (d) => d.q === params.q && d.r === params.r && d.completesAtMs > params.nowMs
  );
  if (!match) return { protected: false, remainingSec: 0 };
  return {
    protected: true,
    remainingSec: Math.max(1, Math.ceil((match.completesAtMs - params.nowMs) / 1000)),
  };
}

/** 2A) 체력 자연 회복 계산 (3분당 1pt · 기본 200 / 진군 240 상한) */
export function evaluateNaturalStaminaRegen(params: {
  readonly state: BasicGuide100ServerState;
  readonly currentStamina: number;
  readonly professionId?: string | null;
  readonly nowMs: number;
}): {
  readonly gainedPoints: number;
  readonly nextStamina: number;
  readonly maxStamina: number;
  readonly nextState: BasicGuide100ServerState;
} {
  const maxStamina = getOfficialMaxStamina(params.professionId);
  const elapsedMs = Math.max(0, params.nowMs - params.state.lastStaminaRegenAtMs);
  const ticks = Math.floor(elapsedMs / STAMINA_NATURAL_REGEN_INTERVAL_MS);
  if (ticks <= 0) {
    return {
      gainedPoints: 0,
      nextStamina: Math.min(maxStamina, params.currentStamina),
      maxStamina,
      nextState: params.state,
    };
  }
  const effectiveBefore =
    params.state.negativeStaminaPenalty < 0
      ? params.state.negativeStaminaPenalty
      : params.currentStamina;
  const rawAfter = Math.min(maxStamina, effectiveBefore + ticks);
  const nextPenalty = rawAfter < 0 ? rawAfter : 0;
  const nextStamina = rawAfter < 0 ? 0 : rawAfter;
  return {
    gainedPoints: ticks,
    nextStamina,
    maxStamina,
    nextState: {
      ...params.state,
      lastStaminaRegenAtMs:
        params.state.lastStaminaRegenAtMs + ticks * STAMINA_NATURAL_REGEN_INTERVAL_MS,
      negativeStaminaPenalty: nextPenalty,
    },
  };
}

/** 2B) 체력 20 미만 피격 시 마이너스(-) 체력 전환 판정 */
export function evaluateLowStaminaInterceptPenalty(params: {
  readonly state: BasicGuide100ServerState;
  readonly currentStamina: number;
  readonly staminaLossOnHit?: number;
}): {
  readonly triggeredNegative: boolean;
  readonly effectiveStamina: number;
  readonly nextState: BasicGuide100ServerState;
  readonly note: string;
} {
  const loss = Math.max(1, Math.floor(params.staminaLossOnHit ?? 20));
  if (params.currentStamina >= NEGATIVE_STAMINA_TRIGGER_THRESHOLD) {
    return {
      triggeredNegative: false,
      effectiveStamina: params.currentStamina - loss,
      nextState: params.state,
      note: "체력 20 이상이므로 정상 소모되었습니다.",
    };
  }
  const nextNeg = Math.max(NEGATIVE_STAMINA_FLOOR, params.currentStamina - loss);
  return {
    triggeredNegative: nextNeg < 0,
    effectiveStamina: nextNeg,
    nextState: {
      ...params.state,
      negativeStaminaPenalty: nextNeg < 0 ? nextNeg : 0,
    },
    note:
      nextNeg < 0
        ? `⚠️ 체력 20 미만 상태에서 피격되어 마이너스 체력(${nextNeg})으로 전환 — 귀환 외 모든 행동 불가`
        : `체력이 ${nextNeg}로 감소했습니다.`,
  };
}

/** 3) 공성 예약 (집결 60분 초과 시 예약 가능 · 공성 60분 전 자동 출발 · 주력/철거 역할) */
export function evaluateSiegeReservation(params: {
  readonly state: BasicGuide100ServerState;
  readonly cityName: string;
  readonly role: SiegeReservationRole;
  readonly siegeStartsAtMs: number;
  readonly nowMs: number;
  readonly reservationId: string;
}):
  | { readonly ok: true; readonly nextState: BasicGuide100ServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const leadMs = params.siegeStartsAtMs - params.nowMs;
  if (leadMs <= SIEGE_RESERVATION_MIN_LEAD_MS) {
    return {
      ok: false,
      reason: "공성 예약은 집결까지 남은 시간이 60분을 초과할 때만 등록할 수 있습니다.",
    };
  }
  const autoDepartAtMs = params.siegeStartsAtMs - SIEGE_AUTO_DEPART_BEFORE_MS;
  const record: SiegeReservationRecord = {
    id: params.reservationId,
    cityName: params.cityName.trim() || "성지",
    role: params.role,
    siegeStartsAtMs: params.siegeStartsAtMs,
    autoDepartAtMs,
    departed: false,
  };
  return {
    ok: true,
    nextState: {
      ...params.state,
      siegeReservations: [...params.state.siegeReservations.slice(-11), record],
    },
    note: `🏰 [${record.cityName}] 공성 예약 완료 (${record.role === "MAIN_FORCE" ? "주력 부대" : "철거 부대"} · 공성 60분 전 자동 출발)`,
  };
}

export function triggerDueSiegeReservations(
  state: BasicGuide100ServerState,
  nowMs: number
): {
  readonly departedCount: number;
  readonly nextState: BasicGuide100ServerState;
} {
  let departedCount = 0;
  const updated = state.siegeReservations.map((r) => {
    if (!r.departed && r.autoDepartAtMs <= nowMs) {
      departedCount += 1;
      return { ...r, departed: true };
    }
    return r;
  });
  return {
    departedCount,
    nextState: { ...state, siegeReservations: updated },
  };
}

/** 4) 군사훈련 4·9관문 수동 군량 보상(자동 불가) & 일일 실패 횟수 5회 제한 */
export function evaluateMilitaryDrillStage(params: {
  readonly state: BasicGuide100ServerState;
  readonly chapter: number;
  readonly stage: number;
  readonly isAutoDrill: boolean;
  readonly won: boolean;
}):
  | {
      readonly ok: true;
      readonly foodReward: number;
      readonly nextState: BasicGuide100ServerState;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  if (!params.won) {
    if (params.state.dailyDrillFailures >= MAX_DAILY_DRILL_FAILURES) {
      return {
        ok: false,
        reason: `군사훈련 일일 실패 횟수(${MAX_DAILY_DRILL_FAILURES}회)를 모두 소진했습니다.`,
      };
    }
    const nextFails = params.state.dailyDrillFailures + 1;
    return {
      ok: true,
      foodReward: 0,
      nextState: { ...params.state, dailyDrillFailures: nextFails },
      note: `군사훈련 패배 (오늘 실패 ${nextFails}/${MAX_DAILY_DRILL_FAILURES}회)`,
    };
  }
  if (params.state.dailyDrillFailures >= MAX_DAILY_DRILL_FAILURES) {
    return {
      ok: false,
      reason: `군사훈련 일일 실패 상한(${MAX_DAILY_DRILL_FAILURES}회)에 도달해 오늘은 재도전할 수 없습니다.`,
    };
  }
  const stageKey = `ch${params.chapter}-s${params.stage}`;
  const isFoodStage = DRILL_FOOD_REWARD_STAGES.includes(params.stage);
  const alreadyClaimed = params.state.claimedDrillFoodStages.includes(stageKey);
  if (isFoodStage && !params.isAutoDrill && !alreadyClaimed) {
    return {
      ok: true,
      foodReward: DRILL_FOOD_STAGE_REWARD,
      nextState: {
        ...params.state,
        claimedDrillFoodStages: [...params.state.claimedDrillFoodStages, stageKey],
      },
      note: `🌾 군사훈련 ${params.chapter}장 ${params.stage}관문 수동 돌파 — 군량 +${DRILL_FOOD_STAGE_REWARD.toLocaleString()} 획득!`,
    };
  }
  return {
    ok: true,
    foodReward: 0,
    nextState: params.state,
    note:
      isFoodStage && params.isAutoDrill
        ? "자동 군사훈련에서는 4·9관문 군량 보상을 획득할 수 없습니다(수동 돌파 필요)."
        : `군사훈련 ${params.chapter}장 ${params.stage}관문 돌파 완료.`,
  };
}

/** 5) 개척 누적/일일 한도 소비 (역도 6회 · 내성 둔전 20회 · 군둔 채굴 타직업 1회/병참 2회) */
export type PioneerQuotaKind = "BANDIT_HUNT" | "INNER_TUNTIAN" | "ALLIANCE_MINE";

export function evaluatePioneerQuotaAction(params: {
  readonly state: BasicGuide100ServerState;
  readonly kind: PioneerQuotaKind;
  readonly isLogisticsProfession: boolean;
}):
  | {
      readonly ok: true;
      readonly resourceGain: number;
      readonly nextState: BasicGuide100ServerState;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  if (params.kind === "BANDIT_HUNT") {
    if (params.state.banditHuntCharges <= 0) {
      return { ok: false, reason: `역도 토벌 누적 횟수(최대 ${MAX_BANDIT_HUNT_STACK}회)를 모두 사용했습니다.` };
    }
    const nextCharges = params.state.banditHuntCharges - 1;
    return {
      ok: true,
      resourceGain: 15_000,
      nextState: { ...params.state, banditHuntCharges: nextCharges },
      note: `⚔️ 역도 토벌 완료! 자원 +15,000 (잔여 누적 ${nextCharges}/${MAX_BANDIT_HUNT_STACK}회)`,
    };
  }
  if (params.kind === "INNER_TUNTIAN") {
    if (params.state.innerTuntianCharges <= 0) {
      return { ok: false, reason: `내성 둔전 누적 횟수(최대 ${MAX_INNER_TUNTIAN_STACK}회)를 모두 사용했습니다.` };
    }
    const nextCharges = params.state.innerTuntianCharges - 1;
    return {
      ok: true,
      resourceGain: 12_000,
      nextState: { ...params.state, innerTuntianCharges: nextCharges },
      note: `🌾 내성 둔전 완료! 자원 +12,000 (잔여 누적 ${nextCharges}/${MAX_INNER_TUNTIAN_STACK}회)`,
    };
  }
  const dailyLimit = params.isLogisticsProfession
    ? ALLIANCE_MINE_DAILY_LOGISTICS
    : ALLIANCE_MINE_DAILY_OTHER;
  if (params.state.dailyAllianceMineUsed >= dailyLimit) {
    return {
      ok: false,
      reason: `군둔 채굴 일일 한도(${params.isLogisticsProfession ? "병참 2회" : "타 직업 무료 1회"})를 모두 사용했습니다.`,
    };
  }
  const nextUsed = params.state.dailyAllianceMineUsed + 1;
  return {
    ok: true,
    resourceGain: 10_000,
    nextState: { ...params.state, dailyAllianceMineUsed: nextUsed },
    note: `⛏️ 군둔 채굴 완료! 자원 +10,000 (오늘 ${nextUsed}/${dailyLimit}회)`,
  };
}

/** 6) 반란군 숙청 & 동맹 경매 옥석 입찰 → 주간 공헌도·무훈 비례 황금 배당 + 군왕전 6레벨 검증 */
export function evaluateAllianceAuctionBid(params: {
  readonly state: BasicGuide100ServerState;
  readonly jadeBid: number;
}):
  | { readonly ok: true; readonly nextState: BasicGuide100ServerState; readonly note: string }
  | { readonly ok: false; readonly reason: string } {
  const bid = Math.floor(params.jadeBid);
  if (bid < 100) {
    return { ok: false, reason: "동맹 경매 최소 입찰가는 옥석 100개입니다." };
  }
  return {
    ok: true,
    nextState: {
      ...params.state,
      auctionJadePool: params.state.auctionJadePool + bid,
      auctionBooksWon: params.state.auctionBooksWon + 1,
    },
    note: `🔨 반란군 숙청 동맹 경매 낙찰! 병법 책자 +1 · 경매 풀 +${bid.toLocaleString()} 옥석 적립`,
  };
}

export function evaluateAllianceAuctionDividend(params: {
  readonly state: BasicGuide100ServerState;
  readonly weeklyContribution: number;
  readonly weeklyMerit: number;
}):
  | {
      readonly ok: true;
      readonly goldDividend: number;
      readonly nextState: BasicGuide100ServerState;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  if (params.state.auctionJadePool <= 0) {
    return { ok: false, reason: "정산할 동맹 경매 옥석 풀이 없습니다. 먼저 경매에 참여해 주세요." };
  }
  if (params.state.weeklyDividendClaimedDay === params.state.dayKey) {
    return { ok: false, reason: "오늘의 동맹 경매 황금 배당은 이미 수령했습니다." };
  }
  const weightRatio = Math.min(
    0.5,
    Math.max(0.1, (params.weeklyContribution * 0.6 + params.weeklyMerit * 0.4) / 50_000)
  );
  const goldDividend = Math.max(50, Math.round(params.state.auctionJadePool * weightRatio));
  return {
    ok: true,
    goldDividend,
    nextState: {
      ...params.state,
      auctionJadePool: Math.max(0, params.state.auctionJadePool - goldDividend),
      weeklyDividendClaimedDay: params.state.dayKey,
    },
    note: `💰 동맹 경매 황금 배당 수령: +${goldDividend.toLocaleString()} 황금 (주간 공헌·무훈 비례 ${(weightRatio * 100).toFixed(0)}%)`,
  };
}

export function evaluateMainHallLv6Unlock(mainHallLevel: number): {
  readonly unlocked: boolean;
  readonly label: string;
} {
  const lv = Math.max(1, Math.floor(mainHallLevel));
  const unlocked = lv >= MAIN_HALL_BARRACKS_UNLOCK_LEVEL;
  return {
    unlocked,
    label: unlocked
      ? `군왕전 Lv.${lv} — 병영·훈련소 해금 완료`
      : `군왕전 Lv.${lv}/${MAIN_HALL_BARRACKS_UNLOCK_LEVEL} (6레벨 달성 시 병영·훈련소 해금)`,
  };
}
