import type {
  BattleUnitTelemetry,
  PlayerGeneralEntity,
} from "@/domain/entities/game-models";
import { getGeneralStatPoints } from "@/domain/services/policy-and-tactics";
import { AWAKEN_MIN_LEVEL } from "@/domain/services/slg-depth-systems";

export interface GeneralReadinessReport {
  readonly pgId: string;
  readonly generalName: string;
  readonly level: number;
  readonly missingTacticSlots: number;
  readonly unspentStatPoints: number;
  readonly canAwaken: boolean;
  readonly missingEquipSlots: number;
  readonly hasGap: boolean;
  readonly readinessScore: number;
  /** UI 칩에 바로 노출할 최대 2개의 우선순위 압축 배지 */
  readonly priorityBadges: ReadonlyArray<string>;
}

export interface SquadReadinessAudit {
  readonly filledCount: number;
  readonly readinessPct: number;
  readonly totalGapCount: number;
  readonly members: ReadonlyArray<GeneralReadinessReport>;
  readonly needsAttentionMembers: ReadonlyArray<GeneralReadinessReport>;
}

export interface BattleUnitContribution {
  readonly unitKey: string;
  readonly name: string;
  readonly totalImpact: number;
  readonly damage: number;
  readonly healed: number;
  readonly sharePct: number;
  readonly isCarry: boolean;
  readonly isUnderperforming: boolean;
}

/**
 * 개별 보유 장수의 출진 전 육성 누락(전법 빈칸 · 미배분 스탯 · Lv.20 각성 가능 · 보물 빈칸)을
 * 단일 도메인 기준(SSOT)으로 진단한다.
 */
export function auditGeneralReadiness(pg: PlayerGeneralEntity): GeneralReadinessReport {
  const missingTacticSlots =
    (pg.equippedTactic1?.trim() ? 0 : 1) + (pg.equippedTactic2?.trim() ? 0 : 1);

  const unspentStatPoints = getGeneralStatPoints({
    level: pg.level,
    stars: pg.stars,
    bonusMight: pg.bonusMight ?? 0,
    bonusIntellect: pg.bonusIntellect ?? 0,
    bonusLeadership: pg.bonusLeadership ?? 0,
    bonusSpeed: pg.bonusSpeed ?? 0,
  }).remainingPoints;

  const canAwaken = !pg.isAwakened && pg.level >= AWAKEN_MIN_LEVEL;

  const missingEquipSlots =
    (pg.weaponCode?.trim() ? 0 : 1) +
    (pg.mountCode?.trim() ? 0 : 1) +
    (pg.bookCode?.trim() ? 0 : 1);

  const badges: string[] = [];
  if (canAwaken) badges.push("각성!");
  if (missingTacticSlots > 0) badges.push(`전법-${missingTacticSlots}`);
  if (unspentStatPoints > 0) badges.push(`스탯+${unspentStatPoints}`);

  const hasGap = missingTacticSlots > 0 || unspentStatPoints > 0 || canAwaken;

  const rawScore =
    100 -
    missingTacticSlots * 25 -
    (unspentStatPoints > 0 ? 20 : 0) -
    (canAwaken ? 20 : 0) -
    Math.min(10, missingEquipSlots * 3);

  return {
    pgId: pg.id,
    generalName: pg.general.name,
    level: pg.level,
    missingTacticSlots,
    unspentStatPoints,
    canAwaken,
    missingEquipSlots,
    hasGap,
    readinessScore: Math.max(0, Math.min(100, rawScore)),
    priorityBadges: badges.slice(0, 2),
  };
}

/**
 * 편성된 부대(최대 3인)의 출진 준비 상태를 일괄 진단한다.
 */
export function auditSquadReadiness(
  slotGenerals: ReadonlyArray<PlayerGeneralEntity | null | undefined>
): SquadReadinessAudit {
  const picked = slotGenerals.filter((pg): pg is PlayerGeneralEntity => Boolean(pg));
  if (picked.length === 0) {
    return {
      filledCount: 0,
      readinessPct: 0,
      totalGapCount: 0,
      members: [],
      needsAttentionMembers: [],
    };
  }

  const members = picked.map((pg) => auditGeneralReadiness(pg));
  const needsAttentionMembers = members
    .filter((m) => m.hasGap)
    .sort((a, b) => a.readinessScore - b.readinessScore);

  const readinessPct = Math.round(
    members.reduce((acc, m) => acc + m.readinessScore, 0) / members.length
  );
  const totalGapCount = members.reduce(
    (acc, m) =>
      acc +
      (m.missingTacticSlots > 0 ? 1 : 0) +
      (m.unspentStatPoints > 0 ? 1 : 0) +
      (m.canAwaken ? 1 : 0),
    0
  );

  return {
    filledCount: picked.length,
    readinessPct,
    totalGapCount,
    members,
    needsAttentionMembers,
  };
}

/**
 * 3초 전투 리포트용 장수별 딜+힐 기여도 비중(%) 및 캐리/저활약 판정
 */
export function computeBattleUnitContributions(
  units: ReadonlyArray<BattleUnitTelemetry>
): ReadonlyArray<BattleUnitContribution> {
  if (units.length === 0) return [];

  const totals = units.map((u) => {
    const damage = u.tactics.reduce((acc, t) => acc + Math.max(0, t.damage), 0);
    const healed = u.tactics.reduce((acc, t) => acc + Math.max(0, t.healed), 0);
    return { unit: u, damage, healed, totalImpact: damage + healed };
  });

  const teamTotal = totals.reduce((acc, item) => acc + item.totalImpact, 0);
  const maxImpact = Math.max(0, ...totals.map((item) => item.totalImpact));

  return totals.map((item) => {
    const sharePct = teamTotal > 0 ? Math.round((item.totalImpact / teamTotal) * 100) : 0;
    const isCarry = maxImpact > 0 && item.totalImpact === maxImpact;
    const isUnderperforming =
      units.length >= 2 && teamTotal > 0 && sharePct < 12;

    return {
      unitKey: item.unit.unitKey,
      name: item.unit.name,
      totalImpact: item.totalImpact,
      damage: item.damage,
      healed: item.healed,
      sharePct,
      isCarry,
      isUnderperforming,
    };
  });
}
