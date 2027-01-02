import type { PlayerEntity, PlayerGeneralEntity } from "../entities/game-models";
import { evaluateAllocatedStatsBonus } from "./cheongyeol-combat-depth";
import {
  evaluateRomanceTacticsCombatBonus,
  hydrateRomanceTacticsState,
} from "./cheonha-romance-tactics-policy";

/**
 * MOD-27 + MOD-37: 《삼국지: 천하결전》 실서버 전투 육성·연의전법 보너스 합산 브리지
 * - MOD-16 (1~5홍성 돌파: 성당 피해 +2% / 피감 +2%)
 * - MOD-19 (군략대 활성 전략 카드: 공방 +4%)
 * - MOD-20 (S2 8대 고급 병종 진급 +6%/+5% · 병종 정통 +4%/+3%)
 * - MOD-23 (무장 자유 스탯 분배: 무력/지력/통솔/선공 실전 스탯 합산)
 * - MOD-37 (한실의 융성 연의 전법 6종 중 4종 · 특성 포인트: 공격/방어/공성/회수 보너스 직결)
 */

export interface SquadProgressionCombatBonus {
  readonly offenseMult: number;
  readonly defenseMult: number;
  readonly siegeMult: number;
  readonly enrichedGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly summaryBadges: ReadonlyArray<string>;
}

export function resolveSquadProgressionCombatBonus(params: {
  readonly player: PlayerEntity | null;
  readonly squadId: string;
  readonly generals: ReadonlyArray<PlayerGeneralEntity>;
}): SquadProgressionCombatBonus {
  const { player, squadId, generals } = params;
  if (!player || generals.length === 0) {
    return {
      offenseMult: 1,
      defenseMult: 1,
      siegeMult: 1,
      enrichedGenerals: generals,
      summaryBadges: [],
    };
  }

  const badges: string[] = [];
  let offenseBonusPct = 0;
  let defenseBonusPct = 0;

  // 1. MOD-16: 1~5홍성 돌파 평균 보너스 (성당 +2% 공/방)
  const totalStars = generals.reduce((sum, g) => sum + Math.max(0, Math.min(5, g.stars ?? 0)), 0);
  const avgStars = totalStars / generals.length;
  if (avgStars > 0) {
    const starPct = Number((avgStars * 2).toFixed(1));
    offenseBonusPct += starPct;
    defenseBonusPct += starPct;
    badges.push(`홍성 +${starPct}%`);
  }

  // 2. MOD-20: S2 8대 고급 병종 진급 & 병종 정통 장착
  const advRec = player.advancedTroopsBySquad?.[squadId] ?? null;
  if (advRec?.advancedTroopId) {
    offenseBonusPct += 6;
    defenseBonusPct += 5;
    badges.push("고급병종 +6%");
    if (advRec.masteryName) {
      offenseBonusPct += 4;
      defenseBonusPct += 3;
      badges.push(`정통(${advRec.masteryName}) +4%`);
    }
  }

  // 3. MOD-19: 군략대 활성 전략 카드
  if (player.drillStrategyRomance?.activeStrategyCardId) {
    offenseBonusPct += 4;
    defenseBonusPct += 4;
    badges.push("군략대 +4%");
  }

  // 4. MOD-23: 무장 자유 스탯 분배 실전 스탯 & 배율 반영
  const allocMap = player.generalStatAllocByPg ?? null;
  let totalAllocOffensePct = 0;
  let totalAllocDefensePct = 0;
  let allocCount = 0;

  const enrichedGenerals = generals.map((pg) => {
    const alloc = allocMap?.[pg.id];
    if (!alloc) return pg;
    const sum = alloc.FORCE + alloc.INTELLIGENCE + alloc.COMMAND + alloc.INITIATIVE;
    if (sum <= 0) return pg;
    allocCount += 1;
    const statBonus = evaluateAllocatedStatsBonus(alloc);
    totalAllocOffensePct +=
      Math.max(statBonus.physicalDamageBonusPct, statBonus.strategyAndHealBonusPct) * 0.5;
    totalAllocDefensePct += statBonus.damageTakenReductionPct * 0.5;

    return {
      ...pg,
      bonusMight: (pg.bonusMight ?? 0) + alloc.FORCE,
      bonusIntellect: (pg.bonusIntellect ?? 0) + alloc.INTELLIGENCE,
      bonusLeadership: (pg.bonusLeadership ?? 0) + alloc.COMMAND,
      bonusSpeed: (pg.bonusSpeed ?? 0) + alloc.INITIATIVE,
    };
  });

  if (allocCount > 0) {
    const avgOff = Number((totalAllocOffensePct / generals.length).toFixed(1));
    const avgDef = Number((totalAllocDefensePct / generals.length).toFixed(1));
    offenseBonusPct += avgOff;
    defenseBonusPct += avgDef;
    badges.push(`자유스탯 +${avgOff}%`);
  }

  // 5. MOD-37: 《한실의 융성》 연의 전법 6종(최대 4종 장착 · 특성 포인트 분배) 실전 직결
  let siegeBonusPct = 0;
  if (player.romanceTactics) {
    const rtBonus = evaluateRomanceTacticsCombatBonus(
      hydrateRomanceTacticsState(player.romanceTactics)
    );
    if (rtBonus.activeCount > 0) {
      offenseBonusPct += rtBonus.offenseBonusPct;
      defenseBonusPct += rtBonus.defenseBonusPct;
      siegeBonusPct += rtBonus.siegeDamageBonusPct;
      badges.push(...rtBonus.summaryBadges);
    }
  }

  return {
    offenseMult: Number((1 + Math.min(0.55, offenseBonusPct / 100)).toFixed(4)),
    defenseMult: Number((1 + Math.min(0.5, defenseBonusPct / 100)).toFixed(4)),
    siegeMult: Number((1 + Math.min(0.3, siegeBonusPct / 100)).toFixed(4)),
    enrichedGenerals,
    summaryBadges: badges,
  };
}
