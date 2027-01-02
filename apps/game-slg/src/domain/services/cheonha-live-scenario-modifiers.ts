import type { PlayerEntity } from "../entities/game-models";
import { hydrateCityBurnAndStructuresState } from "./cheonha-city-burn-and-structures-policy";
import {
  evaluateRomanceTacticsCombatBonus,
  hydrateRomanceTacticsState,
} from "./cheonha-romance-tactics-policy";
import { hydrateScenarioStratagemsState } from "./cheonha-scenario-stratagems-policy";

/**
 * MOD-38: 실서버 시나리오 계책(MOD-34) · 요충지/부흥(MOD-35) · 연의 구휼(MOD-37) 전투·행군 통합 브리지 (SSOT)
 * - command.use-cases.ts (출진 행군 속도) 및 world-session.use-cases.ts (전투 배율 · 부상병 예비병 회수 · 전보 요약)에서 공통 호출
 * - 외부 의존성 0 순수 도메인 서비스
 */

export interface LiveScenarioCombatAndMarchModifiers {
  readonly marchSpeedMult: number;
  readonly defenseMult: number;
  readonly siegeDamageMult: number;
  /** 전투 손실 병력 중 예비병(reserve_troops)으로 즉시 회수되는 추가 비율 (0 ~ 0.35) */
  readonly woundedRecoveryRatio: number;
  readonly activeBadges: ReadonlyArray<string>;
}

export function resolveLiveScenarioModifiers(params: {
  readonly player: PlayerEntity | null | undefined;
  readonly nowMs: number;
  readonly isCitySiege: boolean;
}): LiveScenarioCombatAndMarchModifiers {
  const { player, nowMs, isCitySiege } = params;
  if (!player) {
    return {
      marchSpeedMult: 1,
      defenseMult: 1,
      siegeDamageMult: 1,
      woundedRecoveryRatio: 0,
      activeBadges: [],
    };
  }

  let marchSpeedMult = 1;
  let defenseMult = 1;
  let siegeDamageMult = 1;
  let woundedRecoveryRatio = 0;
  const badges: string[] = [];

  // 1. MOD-34: 경기 전용 동맹 계책 5종 & 난세의 봉화 개인 능력(질주)
  if (player.scenarioStratagems) {
    const strat = hydrateScenarioStratagemsState(player.scenarioStratagems);
    const isAllianceActive =
      Boolean(strat.activeAllianceStratagemId) &&
      typeof strat.activeAllianceExpiresAtMs === "number" &&
      strat.activeAllianceExpiresAtMs > nowMs;

    if (isAllianceActive) {
      switch (strat.activeAllianceStratagemId) {
        case "FORCE_MARCH":
          marchSpeedMult *= 1.25;
          badges.push("급행군(행군+25%)");
          break;
        case "INVASION_FLAME":
          if (isCitySiege) {
            siegeDamageMult *= 1.15;
            badges.push("침략의 불길(공성+15%)");
          }
          break;
        case "ABSOLUTE_COUNTER":
          if (isCitySiege) {
            defenseMult *= 1.1;
            woundedRecoveryRatio += 0.15;
            badges.push("절대 반격(방어+10%·회수+15%)");
          }
          break;
        default:
          break;
      }
    }

    if (strat.sprintBoostActive) {
      marchSpeedMult *= 1.2;
      badges.push("질주(고속이동+20%)");
    }
  }

  // 2. MOD-35: 중립 요충지 보급선 · 야외 전술 구조물 소탕 · 성지 연소 [부흥의 시작]
  if (player.cityBurnAndStructures) {
    const cbs = hydrateCityBurnAndStructuresState(player.cityBurnAndStructures);
    const kpCount = cbs.capturedKeypointIds.length;
    if (kpCount > 0) {
      const kpSpeedPct = Math.min(15, kpCount * 5);
      marchSpeedMult *= 1 + kpSpeedPct / 100;
      badges.push(`요충지 보급선(행군+${kpSpeedPct}%)`);
    }

    const clearedStructs = cbs.destroyedStructureIds.length;
    if (clearedStructs > 0) {
      const moraleDefPct = Math.min(6, clearedStructs * 2);
      defenseMult *= 1 + moraleDefPct / 100;
      badges.push(`전술 소탕(방어+${moraleDefPct}%)`);
    }

    const hasRevivalBuff = Object.values(cbs.cityBurnByCityId).some(
      (rec) => rec.capturedAtMs !== null && rec.ruinedAtMs === null
    );
    if (hasRevivalBuff) {
      marchSpeedMult *= 1.1;
      woundedRecoveryRatio += 0.05;
      badges.push("부흥의 시작(동원+10%·회수+5%)");
    }
  }

  // 3. MOD-37: 연의 전법 [인덕 구휼] 부상병 회수 보너스
  if (player.romanceTactics) {
    const rtBonus = evaluateRomanceTacticsCombatBonus(
      hydrateRomanceTacticsState(player.romanceTactics)
    );
    if (rtBonus.woundedRecoveryBonusPct > 0) {
      woundedRecoveryRatio += rtBonus.woundedRecoveryBonusPct / 100;
      badges.push(`인덕 구휼(회수+${rtBonus.woundedRecoveryBonusPct}%)`);
    }
  }

  return {
    marchSpeedMult: Number(Math.min(2.0, marchSpeedMult).toFixed(4)),
    defenseMult: Number(Math.min(1.4, defenseMult).toFixed(4)),
    siegeDamageMult: Number(Math.min(1.4, siegeDamageMult).toFixed(4)),
    woundedRecoveryRatio: Number(Math.min(0.35, woundedRecoveryRatio).toFixed(4)),
    activeBadges: badges,
  };
}

export function computeRecoveredWoundedTroops(params: {
  readonly attackerLosses: number;
  readonly woundedRecoveryRatio: number;
}): number {
  if (params.attackerLosses <= 0 || params.woundedRecoveryRatio <= 0) return 0;
  return Math.max(0, Math.round(params.attackerLosses * Math.min(0.35, params.woundedRecoveryRatio)));
}
