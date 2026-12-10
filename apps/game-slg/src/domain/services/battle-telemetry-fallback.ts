import type {
  BattleReportEntity,
  BattleTacticTelemetry,
  BattleTelemetry,
  BattleTurnSnapshot,
  BattleTurnUnitPoint,
  BattleUnitTelemetry,
  GeneralEntity,
} from "../entities/game-models";
import { calculateWoundedRecovery } from "./morale-and-wounded";

/**
 * report.telemetry가 있으면 그대로 반환하고,
 * 구버전 DB 전보(telemetry 미저장)는 rounds 로그에서 4탭 전황용 텔레메트리를 자동 재구성!
 */
export function resolveBattleTelemetry(
  report: BattleReportEntity,
  generals: ReadonlyArray<GeneralEntity> = []
): BattleTelemetry {
  if (report.telemetry) return report.telemetry;

  const genByName = new Map(generals.map((g) => [g.name, g]));
  const rounds = report.rounds ?? [];
  const last = rounds[rounds.length - 1];
  const atkRem = last?.attackerTroopsAfter ?? 0;
  const defRem = last?.defenderTroopsAfter ?? 0;
  const atkInit = Math.max(100, atkRem + report.attackerLosses);
  const defInit = Math.max(100, defRem + report.defenderLosses);
  const totalRounds = rounds.reduce((m, r) => (r.round > m ? r.round : m), 0);

  const buildSideUnits = (
    side: "ATTACKER" | "DEFENDER",
    sideInit: number,
    sideRem: number
  ): BattleUnitTelemetry[] => {
    const names: string[] = [];
    for (const r of rounds) {
      if (r.actor !== side) continue;
      if (r.generalName && !names.includes(r.generalName)) {
        names.push(r.generalName);
        if (names.length >= 3) break;
      }
    }
    if (names.length === 0) names.push(side === "ATTACKER" ? "아군 주장" : "적군 주장");

    const cnt = names.length;
    const perInit = Math.floor(sideInit / cnt);
    const perRem = Math.floor(sideRem / cnt);

    return names.map((name, idx) => {
      const g = genByName.get(name);
      const myLogs = rounds.filter((r) => r.actor === side && r.generalName === name);
      const skillMap = new Map<string, BattleTacticTelemetry>();
      let tacticDmg = 0;
      let normalDmg = 0;
      let totalHeal = 0;
      const statusInf: Record<string, number> = {};

      for (const l of myLogs) {
        if (l.skillTriggered) {
          tacticDmg += l.damage;
          const prev = skillMap.get(l.skillTriggered);
          skillMap.set(l.skillTriggered, {
            slot: prev?.slot ?? (skillMap.size === 0 ? "INNATE" : skillMap.size === 1 ? "SUB1" : "SUB2"),
            name: l.skillTriggered,
            category: l.tacticCategory ?? "액티브",
            level: 10,
            casts: (prev?.casts ?? 0) + 1,
            damage: (prev?.damage ?? 0) + l.damage,
            healed: (prev?.healed ?? 0) + l.healed,
          });
        } else {
          normalDmg += l.damage;
        }
        totalHeal += l.healed;
        if (l.statusLabel) {
          statusInf[l.statusLabel] = (statusInf[l.statusLabel] ?? 0) + 1;
        }
      }

      if (skillMap.size === 0 && g) {
        skillMap.set(g.skillName, {
          slot: "INNATE",
          name: g.skillName,
          category: "고유",
          level: 10,
          casts: 0,
          damage: 0,
          healed: 0,
        });
      }

      const initT = idx === 0 ? sideInit - perInit * (cnt - 1) : perInit;
      const remT = idx === 0 ? sideRem - perRem * (cnt - 1) : perRem;
      const loss = Math.max(0, initT - remT);
      const wounded = calculateWoundedRecovery(loss);

      return {
        unitKey: `${side === "ATTACKER" ? "ATK" : "DEF"}_${idx}`,
        side,
        slotIndex: idx,
        code: g?.code ?? `LEGACY_${side}_${idx}`,
        name,
        faction: g?.faction ?? (side === "ATTACKER" ? "SHU" : "WEI"),
        rarity: g?.rarity ?? 5,
        level: 30,
        troopType: "SPEAR",
        portraitUrl: g?.portraitUrl ?? null,
        equipmentCodes: [],
        initialTroops: initT,
        remainingTroops: remT,
        deadTroops: Math.max(0, loss - wounded),
        woundedTroops: wounded,
        isEliminated: remT <= 0,
        totalDamage: tacticDmg + normalDmg,
        tacticDamage: tacticDmg,
        normalDamage: normalDmg,
        damageTaken: loss,
        totalHealed: totalHeal,
        healedReceived: Math.round(totalHeal * 0.5),
        defenseCount: 0,
        tactics: Array.from(skillMap.values()).slice(0, 3),
        statusInflicted: statusInf,
        statusReceived: {},
      };
    });
  };

  const atkUnits = buildSideUnits("ATTACKER", atkInit, atkRem);
  const defUnits = buildSideUnits("DEFENDER", defInit, defRem);
  const allUnits = [...atkUnits, ...defUnits];

  const turns: BattleTurnSnapshot[] = [];
  for (let r = 0; r <= Math.max(1, totalRounds); r++) {
    const rLogs = rounds.filter((l) => l.round === r);
    const lastR = rLogs[rLogs.length - 1];
    const sideAtkAfter = lastR ? lastR.attackerTroopsAfter : r === 0 ? atkInit : atkRem;
    const sideDefAfter = lastR ? lastR.defenderTroopsAfter : r === 0 ? defInit : defRem;

    const unitMap: Record<string, BattleTurnUnitPoint> = {};
    for (const u of allUnits) {
      const myRLogs = rLogs.filter((l) => l.actor === u.side && l.generalName === u.name);
      const sideCount = u.side === "ATTACKER" ? atkUnits.length : defUnits.length;
      const sideAfter = u.side === "ATTACKER" ? sideAtkAfter : sideDefAfter;
      unitMap[u.unitKey] = {
        remainingTroops: Math.round(sideAfter / Math.max(1, sideCount)),
        damageDealt: myRLogs.reduce((s, l) => s + l.damage, 0),
        damageTaken: Math.round(
          rLogs.filter((l) => l.actor !== u.side).reduce((s, l) => s + l.damage, 0) /
            Math.max(1, sideCount)
        ),
        healed: myRLogs.reduce((s, l) => s + l.healed, 0),
        skillsCast: myRLogs.map((l) => l.skillTriggered).filter((s): s is string => Boolean(s)),
      };
    }
    turns.push({ round: r, units: unitMap });
  }

  return {
    totalRounds,
    meritEarned: Math.round(report.defenderLosses * 0.28 + (report.outcome === "VICTORY" ? 450 : 120)),
    attacker: {
      name: "아군 주력",
      formationCode: "BALANCED",
      formationName: "균형진",
      morale: 100,
      initialTroops: atkInit,
      remainingTroops: atkRem,
      losses: report.attackerLosses,
      synergyNames: [],
    },
    defender: {
      name: "적군 수비대",
      formationCode: "BALANCED",
      formationName: "균형진",
      morale: 100,
      initialTroops: defInit,
      remainingTroops: defRem,
      losses: report.defenderLosses,
      synergyNames: [],
    },
    units: allUnits,
    turns,
  };
}
