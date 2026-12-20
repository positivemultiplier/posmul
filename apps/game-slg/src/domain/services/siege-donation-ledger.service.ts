import type { FactionSide } from "./arena-tournament.service";
import {
  evaluateOfficerLogisticsImpact,
  type OfficerLogisticsStatus,
} from "./alliance-role-merc.service";
import {
  resolveSeason3DayTimeline,
  type Season3DayPhase,
} from "./season-3day-timeline.service";

export type DonationExecutionStatus =
  | "PLEDGE_CONFIRMED"
  | "SCHEDULED"
  | "EXECUTED";

export interface CoreCitySiegeState {
  readonly targetCityId: string;
  readonly targetCityName: string;
  readonly maxDurability: number;
  readonly currentDurability: number;
  readonly capturedBySide: FactionSide | null;
  readonly attackCount: number;
  readonly lastDamage: number;
  readonly lastDamageNote: string;
}

export interface DonationPledgeRecord {
  readonly pledgeId: string;
  readonly seasonNumber: number;
  readonly seasonCode: string;
  readonly winnerSide: FactionSide;
  readonly targetCityName: string;
  readonly pledgeBudgetKrw: number;
  readonly beneficiaryCategory: string;
  readonly executionStatus: DonationExecutionStatus;
  readonly mvpVanguardName: string;
  readonly mvpOfficerName: string;
  readonly confirmedAtIso: string;
}

export interface PersonalSeasonReward {
  readonly pmpReward: number; // 일일·시즌 Hard Cap 적용
  readonly pmpCap: number;
  /** 경제 헌법 절대 가드레일: 게임 내 PMC 직접 지급 0 고정 */
  readonly pmcDirectReward: 0;
  /** 현금화 원천 차단 */
  readonly cashoutAllowed: false;
  readonly honorTitle: string;
  readonly cosmeticBadge: string;
}

export interface CoreSiegeAttackResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly phase: Season3DayPhase;
  readonly damageDealt: number;
  readonly capturedNow: boolean;
  readonly nextSiegeState: CoreCitySiegeState;
  readonly confirmedPledge: DonationPledgeRecord | null;
  readonly personalReward: PersonalSeasonReward | null;
}

/** 개인 보상 PMP 시즌 상한 (경제 헌법 Hard Cap) */
export const PERSONAL_SEASON_PMP_CAP = 500;
/** MVP 핵심성 함락 시 공익 제3자 기부 약정 예산 */
export const DEFAULT_CORE_CAPTURE_DONATION_KRW = 3_000_000;

export const DONATION_STATUS_LABELS: Readonly<Record<DonationExecutionStatus, string>> = {
  PLEDGE_CONFIRMED: "약정 확정",
  SCHEDULED: "집행 예정",
  EXECUTED: "집행 완료",
};

export function createInitialCoreSiegeState(): CoreCitySiegeState {
  return {
    targetCityId: "core-red",
    targetCityName: "홍진영 핵심성 (업도 본진)",
    maxDurability: 10000,
    currentDurability: 10000,
    capturedBySide: null,
    attackCount: 0,
    lastDamage: 0,
    lastDamageNote: "Day 3(48h+) 진입 시 적 핵심성 공성 개시",
  };
}

/** 이전 시즌 모범 기부 집행 이력 (투명성 원장 초기 표시용) */
export function createInitialDonationLedger(): ReadonlyArray<DonationPledgeRecord> {
  return [
    {
      pledgeId: "PLEDGE-S0-001",
      seasonNumber: 0,
      seasonCode: "S0-PILOT",
      winnerSide: "BLUE",
      targetCityName: "낙양 파일럿 핵심성",
      pledgeBudgetKrw: 2_000_000,
      beneficiaryCategory: "아동·청소년 급식 지원 (제3자 공익기관 · 프리뷰 시드)",
      executionStatus: "EXECUTED",
      mvpVanguardName: "연무용병·천하무쌍",
      mvpOfficerName: "목우유마·보급관",
      confirmedAtIso: "2026-12-14T15:00:00Z",
    },
  ];
}

/**
 * 경제 헌법 엄수 개인 보상 정산:
 * - 오직 PMP(상한 PERSONAL_SEASON_PMP_CAP) + 명예 칭호/치장만 지급
 * - PMC 직접 지급 0 고정 (PMC는 Prediction 마켓 예측 성공 보상으로만 발행)
 */
export function calculatePersonalSeasonReward(params: {
  readonly rawPmpEarned: number;
  readonly isWinnerSide: boolean;
}): PersonalSeasonReward {
  const capped = Math.max(0, Math.min(PERSONAL_SEASON_PMP_CAP, Math.round(params.rawPmpEarned)));
  return {
    pmpReward: capped,
    pmpCap: PERSONAL_SEASON_PMP_CAP,
    pmcDirectReward: 0,
    cashoutAllowed: false,
    honorTitle: params.isWinnerSide ? "3일천하 천하통일 공신" : "3일천하 백전노장",
    cosmeticBadge: params.isWinnerSide ? "황금 옥새 테두리 (치장)" : "청동 훈장 테두리 (치장)",
  };
}

/**
 * 핵심성 성벽 공성 피해 미리보기 계산
 * - 관료 보급선(-20%) · 공병 투입(-70%) · 버프성 공격 보너스 · 연장전 증폭(+3%/h) 반영
 */
export function estimateCoreSiegeWallDamage(params: {
  readonly baseSiegePower: number;
  readonly logistics: Pick<OfficerLogisticsStatus, "supplyActive" | "engineersDeployed">;
  readonly factionAttackBuffPct?: number;
  readonly overtimeBuffAmpPct?: number;
}): {
  readonly finalDamage: number;
  readonly moraleAttackMult: number;
  readonly siegeWallDamageMult: number;
  readonly buffTotalMult: number;
} {
  const impact = evaluateOfficerLogisticsImpact(params.logistics);
  const buffPct = (params.factionAttackBuffPct ?? 0) + (params.overtimeBuffAmpPct ?? 0);
  const buffTotalMult = 1 + buffPct / 100;
  const finalDamage = Math.max(
    1,
    Math.round(params.baseSiegePower * impact.moraleAttackMult * impact.siegeWallDamageMult * buffTotalMult)
  );
  return {
    finalDamage,
    moraleAttackMult: impact.moraleAttackMult,
    siegeWallDamageMult: impact.siegeWallDamageMult,
    buffTotalMult,
  };
}

/**
 * Phase C-3: Day 3 / 연장전 핵심성 공성 실행 & 함락 시 기부 약정 원장 자동 확정
 */
export function executeCoreCitySiegeAttack(params: {
  readonly siegeState: CoreCitySiegeState;
  readonly elapsedHours: number;
  readonly attackerSide: FactionSide;
  readonly baseSiegePower: number;
  readonly logistics: Pick<OfficerLogisticsStatus, "supplyActive" | "engineersDeployed">;
  readonly factionAttackBuffPct?: number;
  readonly seasonNumber: number;
  readonly seasonCode: string;
  readonly mvpVanguardName: string;
  readonly mvpOfficerName: string;
  readonly nowIso: string;
}): CoreSiegeAttackResult {
  const timeline = resolveSeason3DayTimeline({
    elapsedHours: params.elapsedHours,
    coreCityCaptured: Boolean(params.siegeState.capturedBySide),
  });

  if (!timeline.spec.coreSiegeUnlocked) {
    return {
      ok: false,
      reason: `핵심성 본진 공성은 Day 3(48h+)부터 개시됩니다. (현재: ${timeline.spec.title})`,
      phase: timeline.phase,
      damageDealt: 0,
      capturedNow: false,
      nextSiegeState: params.siegeState,
      confirmedPledge: null,
      personalReward: null,
    };
  }

  if (params.siegeState.capturedBySide) {
    return {
      ok: false,
      reason: "이미 핵심성이 함락되어 시즌 기부 약정이 확정되었습니다.",
      phase: timeline.phase,
      damageDealt: 0,
      capturedNow: false,
      nextSiegeState: params.siegeState,
      confirmedPledge: null,
      personalReward: null,
    };
  }

  const calc = estimateCoreSiegeWallDamage({
    baseSiegePower: params.baseSiegePower,
    logistics: params.logistics,
    factionAttackBuffPct: params.factionAttackBuffPct,
    overtimeBuffAmpPct: timeline.overtimeBuffAmpPct,
  });

  const nextDurability = Math.max(0, params.siegeState.currentDurability - calc.finalDamage);
  const capturedNow = nextDurability <= 0;

  const note = `피해 -${calc.finalDamage.toLocaleString()} (보급 ×${calc.moraleAttackMult.toFixed(
    2
  )} · 공병 ×${calc.siegeWallDamageMult.toFixed(2)} · 버프/연장 ×${calc.buffTotalMult.toFixed(2)})`;

  const nextSiegeState: CoreCitySiegeState = {
    ...params.siegeState,
    currentDurability: nextDurability,
    capturedBySide: capturedNow ? params.attackerSide : null,
    attackCount: params.siegeState.attackCount + 1,
    lastDamage: calc.finalDamage,
    lastDamageNote: note,
  };

  if (!capturedNow) {
    return {
      ok: true,
      phase: timeline.phase,
      damageDealt: calc.finalDamage,
      capturedNow: false,
      nextSiegeState,
      confirmedPledge: null,
      personalReward: null,
    };
  }

  const confirmedPledge: DonationPledgeRecord = {
    pledgeId: `PLEDGE-S${params.seasonNumber}-${Date.now().toString().slice(-4)}`,
    seasonNumber: params.seasonNumber,
    seasonCode: params.seasonCode,
    winnerSide: params.attackerSide,
    targetCityName: params.siegeState.targetCityName,
    pledgeBudgetKrw: DEFAULT_CORE_CAPTURE_DONATION_KRW,
    beneficiaryCategory: "취약계층 아동·청소년 교육 및 급식 지원 (제3자 공익기관)",
    executionStatus: "PLEDGE_CONFIRMED",
    mvpVanguardName: params.mvpVanguardName,
    mvpOfficerName: params.mvpOfficerName,
    confirmedAtIso: params.nowIso,
  };

  const personalReward = calculatePersonalSeasonReward({
    rawPmpEarned: 620, // 상한 500 PMP로 자동 캡 검증
    isWinnerSide: true,
  });

  return {
    ok: true,
    phase: timeline.phase,
    damageDealt: calc.finalDamage,
    capturedNow: true,
    nextSiegeState,
    confirmedPledge,
    personalReward,
  };
}
