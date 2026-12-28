import type { CityEntity, HexTileEntity, PlayerEntity } from "../entities/game-models";
import type { ActiveTerrainTacticState } from "./battlefield-terrain-tactics";
import { computeSupplyNetwork, evaluateTileSupplyStatus } from "./supply-network-policy";

/**
 * 실제 BFS 보급선 차단 + 전장 지형 계략(화공·수공·매복)을 전투력·행군시간 보정치로 통합하는 브리지
 * - youxiandechilun/sanguo-slg `supply.go` + `tactics.go`의 실전 전투 연동 완성
 */
export interface CombinedBattlefieldModifiers {
  /** 공격 측 최종 전투력 배율 (예: 보급단절 0.80, 화공 +12% → 1.12) */
  readonly attackerPowerMultiplier: number;
  /** 수비 측 최종 전투력 배율 (예: 매복 +25% → 1.25) */
  readonly defenderPowerMultiplier: number;
  /** 행군 소요 시간 배율 (예: 수공 침수 타일 → 1.35배 느려짐) */
  readonly marchDurationMultiplier: number;
  /** UI/전보에 바로 노출할 활성 전장 보정 배지 목록 */
  readonly activeBadges: ReadonlyArray<{
    readonly kind: "BUFF" | "DEBUFF" | "WARNING";
    readonly label: string;
  }>;
}

export function evaluateCombinedBattlefieldModifiers(params: {
  readonly targetQ: number;
  readonly targetR: number;
  readonly tiles: ReadonlyArray<Pick<HexTileEntity, "q" | "r" | "ownerPlayerId" | "ownerAllianceId">>;
  readonly cities?: ReadonlyArray<Pick<CityEntity, "centerQ" | "centerR" | "ownerPlayerId" | "ownerAllianceId">>;
  readonly attackerPlayer: Pick<PlayerEntity, "id" | "allianceId" | "homeQ" | "homeR"> | null | undefined;
  readonly activeTerrainTactics: ReadonlyArray<ActiveTerrainTacticState>;
  readonly nowMs: number;
}): CombinedBattlefieldModifiers {
  const { targetQ, targetR, tiles, cities = [], attackerPlayer, activeTerrainTactics, nowMs } = params;
  const targetKey = `${targetQ},${targetR}`;

  let attackerPowerMultiplier = 1.0;
  let defenderPowerMultiplier = 1.0;
  let marchDurationMultiplier = 1.0;
  const activeBadges: Array<{ readonly kind: "BUFF" | "DEBUFF" | "WARNING"; readonly label: string }> = [];

  // 1) 실제 BFS 보급선 확인: 내 영토가 1칸이라도 고립되어 있거나, 공격 목표가 내 고립 영토 인접 전선일 때 경고
  if (attackerPlayer) {
    const net = computeSupplyNetwork({ tiles, player: attackerPlayer, cities });
    const tileSupply = evaluateTileSupplyStatus(targetQ, targetR, net);
    if (!tileSupply.connected) {
      attackerPowerMultiplier *= tileSupply.attackMultiplier;
      activeBadges.push({ kind: "DEBUFF", label: "⚠️ 보급선 차단 (-20%)" });
    }
  }

  // 2) 목표 타일에 활성화된 지형 계략(화공·수공·매복) 반영
  for (const tactic of activeTerrainTactics) {
    if (tactic.key !== targetKey || tactic.expiresAtMs <= nowMs) continue;
    if (tactic.tactic === "FIRE") {
      attackerPowerMultiplier *= 1.12;
      activeBadges.push({ kind: "BUFF", label: "🔥 화공 지속피해 (+12%)" });
    } else if (tactic.tactic === "FLOOD") {
      attackerPowerMultiplier *= 1.08;
      marchDurationMultiplier *= 1.35;
      activeBadges.push({ kind: "WARNING", label: "🌊 수공 침수 (피해 +8% · 행군 +35%)" });
    } else if (tactic.tactic === "AMBUSH") {
      const isMyAmbush = Boolean(attackerPlayer && tactic.casterPlayerId === attackerPlayer.id);
      if (isMyAmbush) {
        attackerPowerMultiplier *= 1.25;
        activeBadges.push({ kind: "BUFF", label: "🌿 아군 매복 기습 (+25%)" });
      } else {
        defenderPowerMultiplier *= 1.25;
        activeBadges.push({ kind: "DEBUFF", label: "🌿 적 매복 주의 (수비 +25%)" });
      }
    }
  }

  return {
    attackerPowerMultiplier: Math.round(attackerPowerMultiplier * 1000) / 1000,
    defenderPowerMultiplier: Math.round(defenderPowerMultiplier * 1000) / 1000,
    marchDurationMultiplier: Math.round(marchDurationMultiplier * 1000) / 1000,
    activeBadges,
  };
}
