import {
  auditGeneralReadiness,
  auditSquadReadiness,
  computeBattleUnitContributions,
} from "@/domain/services/squad-readiness-audit";
import { getGeneralStatPoints } from "@/domain/services/policy-and-tactics";
import type {
  BattleUnitTelemetry,
  PlayerGeneralEntity,
} from "@/domain/entities/game-models";

function maxStatPointsFor(level: number, stars = 0): number {
  return getGeneralStatPoints({
    level,
    stars,
    bonusMight: 0,
    bonusIntellect: 0,
    bonusLeadership: 0,
    bonusSpeed: 0,
  }).totalPoints;
}

function makePg(overrides: Partial<PlayerGeneralEntity> & { id: string; name: string }): PlayerGeneralEntity {
  const { id, name, ...rest } = overrides;
  const level = rest.level ?? 10;
  const stars = rest.stars ?? 0;
  return {
    id,
    playerId: "p-1",
    generalId: `g-${id}`,
    level,
    exp: 0,
    stamina: 100,
    stars,
    equippedTactic1: "낙봉파",
    equippedTactic2: "파죽지세",
    bonusMight: maxStatPointsFor(level, stars),
    bonusIntellect: 0,
    bonusLeadership: 0,
    bonusSpeed: 0,
    weaponCode: "WPN_GREEN_DRAGON",
    mountCode: "MNT_RED_HARE",
    bookCode: "BOOK_SUN_TZU",
    isAwakened: false,
    general: { name } as PlayerGeneralEntity["general"],
    ...rest,
  } as PlayerGeneralEntity;
}

describe("squad-readiness-audit SSOT", () => {
  it("전법·스탯·각성·보물이 모두 갖춰진 장수는 100점 및 누락 0건으로 판정한다", () => {
    const pg = makePg({ id: "pg-1", name: "관우", level: 20, isAwakened: true });
    const report = auditGeneralReadiness(pg);

    expect(report.hasGap).toBe(false);
    expect(report.missingTacticSlots).toBe(0);
    expect(report.unspentStatPoints).toBe(0);
    expect(report.canAwaken).toBe(false);
    expect(report.readinessScore).toBe(100);
    expect(report.priorityBadges).toEqual([]);
  });

  it("보조전법 빈칸·미배분 스탯·Lv.20 미각성을 정확히 감지하고 우선순위 배지를 최대 2개 반환한다", () => {
    const pg = makePg({
      id: "pg-2",
      name: "조운",
      level: 20,
      isAwakened: false,
      equippedTactic1: null,
      equippedTactic2: "",
      bonusMight: 0,
      weaponCode: null,
    });
    const report = auditGeneralReadiness(pg);

    expect(report.hasGap).toBe(true);
    expect(report.canAwaken).toBe(true);
    expect(report.missingTacticSlots).toBe(2);
    expect(report.unspentStatPoints).toBeGreaterThan(0);
    expect(report.priorityBadges).toEqual(["각성!", "전법-2"]);
    expect(report.readinessScore).toBeLessThan(40);
  });

  it("부대 준비도 감사에서 누락 장수를 준비도 낮은 순으로 정렬해 반환한다", () => {
    const ready = makePg({ id: "pg-1", name: "관우", level: 10, isAwakened: true });
    const missingOne = makePg({
      id: "pg-2",
      name: "장비",
      level: 10,
      isAwakened: true,
      equippedTactic2: null,
    });
    const missingMany = makePg({
      id: "pg-3",
      name: "유비",
      level: 20,
      isAwakened: false,
      equippedTactic1: null,
      equippedTactic2: null,
      bonusMight: 0,
    });

    const audit = auditSquadReadiness([ready, missingOne, missingMany]);
    expect(audit.filledCount).toBe(3);
    expect(audit.needsAttentionMembers.map((m) => m.generalName)).toEqual(["유비", "장비"]);
    expect(audit.totalGapCount).toBe(4);
  });

  it("3초 전투 리포트 장수별 기여도 비중과 캐리/저활약 장수를 정확히 판정한다", () => {
    const units = [
      {
        unitKey: "u1",
        name: "관우",
        tactics: [{ name: "청룡언월", casts: 3, damage: 6000, healed: 0 }],
      },
      {
        unitKey: "u2",
        name: "장비",
        tactics: [{ name: "연인포효", casts: 2, damage: 3200, healed: 0 }],
      },
      {
        unitKey: "u3",
        name: "유비",
        tactics: [{ name: "인의", casts: 1, damage: 0, healed: 800 }],
      },
    ] as unknown as BattleUnitTelemetry[];

    const result = computeBattleUnitContributions(units);
    expect(result.map((r) => r.sharePct)).toEqual([60, 32, 8]);
    expect(result[0].isCarry).toBe(true);
    expect(result[2].isUnderperforming).toBe(true);
    expect(result[1].isUnderperforming).toBe(false);
  });
});
