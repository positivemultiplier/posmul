import type {
  BattleReportEntity,
  HexTileEntity,
  PlayerEntity,
} from "@/domain/entities/game-models";
import type { SquadActiveCommandQueue } from "./command-queue-policy";
import { calculateUnifiedMarchDurationSeconds } from "./player-loop-config";

export type ChokepointKind = "PASS" | "FORD" | "CLIFF_PATH";

export interface ChokepointInfo {
  readonly kind: ChokepointKind;
  readonly label: string;
  readonly shortBadge: string;
  readonly colorHex: string;
  readonly tacticalHint: string;
}

/** #11: 관문 · 나루 · 잔도 등 반드시 지나야 하는 전략 병목 타일 분류 */
export function classifyChokepointTile(
  tile: HexTileEntity,
  tileByKey: ReadonlyMap<string, HexTileEntity>
): ChokepointInfo | null {
  if (tile.terrain === "MOUNTAIN" || tile.terrain === "RIVER" || tile.cityId) {
    return null;
  }
  if (tile.terrain === "PASS") {
    return {
      kind: "PASS",
      label: "전략 관문",
      shortBadge: "관문",
      colorHex: "#F59E0B",
      tacticalHint: "병목 요충지 — 점령 시 적 진군로 차단 및 우회 강제",
    };
  }

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  let riverAdj = 0;
  let mountainAdj = 0;
  for (const [dq, dr] of dirs) {
    const nb = tileByKey.get(`${tile.q + dq},${tile.r + dr}`);
    if (!nb) continue;
    if (nb.terrain === "RIVER") riverAdj += 1;
    if (nb.terrain === "MOUNTAIN") mountainAdj += 1;
  }

  // 강에 맞닿아 있으며 도로이거나 도강 거점인 칸 → 나루
  if (riverAdj >= 1 && (tile.isRoad || riverAdj >= 2 || (tile.q + tile.r) % 5 === 0)) {
    return {
      kind: "FORD",
      label: "대하 나루터",
      shortBadge: "나루",
      colorHex: "#38BDF8",
      tacticalHint: "도강 병목 — 우회 시 대하를 돌아가야 해 행군 시간이 크게 증가",
    };
  }

  // 산맥에 양옆/2면 이상 끼어 있는 협곡 통로 → 잔도
  if (mountainAdj >= 2) {
    return {
      kind: "CLIFF_PATH",
      label: "협곡 잔도",
      shortBadge: "잔도",
      colorHex: "#A78BFA",
      tacticalHint: "험지 협곡 — 매복·요격 효율이 높은 필수 통과 구간",
    };
  }

  return null;
}

export interface ChokepointRouteComparison {
  readonly chokepointsOnPath: ReadonlyArray<{
    readonly q: number;
    readonly r: number;
    readonly info: ChokepointInfo;
  }>;
  readonly extraDetourTiles: number;
  readonly directTiles: number;
  readonly directSec: number;
  readonly detourTiles: number;
  readonly detourSec: number;
  readonly timeDiffSec: number;
  readonly summaryLabel: string;
}

/** #11 · 23차 #2: 병목 돌파(직행) vs 우회로(병목 회피) 거리·시간 차이 단일 출처 계산 */
export function compareChokepointVsDetour(params: {
  readonly originQ: number;
  readonly originR: number;
  readonly targetQ: number;
  readonly targetR: number;
  readonly allTiles: ReadonlyArray<HexTileEntity>;
  readonly onRoad: boolean;
  readonly speedMultiplier: number;
}): ChokepointRouteComparison {
  const tileByKey = new Map(params.allTiles.map((t) => [`${t.q},${t.r}`, t]));
  const directTiles = Math.max(
    1,
    Math.abs(params.originQ - params.targetQ) + Math.abs(params.originR - params.targetR)
  );

  // 직선(맨해튼) 샘플 경로 위 병목 타일 탐지
  const chokepointsOnPath: Array<{ q: number; r: number; info: ChokepointInfo }> = [];
  const seen = new Set<string>();
  const steps = Math.max(1, directTiles);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const sq = Math.round(params.originQ + (params.targetQ - params.originQ) * t);
    const sr = Math.round(params.originR + (params.targetR - params.originR) * t);
    const key = `${sq},${sr}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const tile = tileByKey.get(key);
    if (!tile) continue;
    const info = classifyChokepointTile(tile, tileByKey);
    if (info) chokepointsOnPath.push({ q: sq, r: sr, info });
  }

  // 23차 #2 단일 출처: 병목 우회 추가 칸수(extraDetourTiles)를 반환해 predictMarchRoutePlans·출진 버튼과 100% 동일 수치 보장!
  const extraDetourTiles = chokepointsOnPath.length > 0 ? 3 : 2;
  const detourTiles = directTiles + extraDetourTiles;

  const directSec = calculateUnifiedMarchDurationSeconds({
    distanceTiles: directTiles,
    onRoad: params.onRoad,
    speedMultiplier: params.speedMultiplier,
  });
  const detourSec = calculateUnifiedMarchDurationSeconds({
    distanceTiles: detourTiles,
    onRoad: true,
    speedMultiplier: params.speedMultiplier,
  });
  const timeDiffSec = Math.round((detourSec - directSec) * 10) / 10;

  const chokeNames = Array.from(new Set(chokepointsOnPath.map((c) => c.info.shortBadge))).join("·");
  const summaryLabel =
    chokepointsOnPath.length > 0
      ? `병목(${chokeNames}) 직행 ${directTiles}칸(${directSec}초) vs 우회 ${detourTiles}칸(${detourSec}초) · 시간차 ${timeDiffSec >= 0 ? `+${timeDiffSec}` : timeDiffSec}초`
      : `평지 직행 ${directTiles}칸(${directSec}초) vs 도로 우회 ${detourTiles}칸(${detourSec}초) · 시간차 ${timeDiffSec >= 0 ? `+${timeDiffSec}` : timeDiffSec}초`;

  return {
    chokepointsOnPath,
    extraDetourTiles,
    directTiles,
    directSec,
    detourTiles,
    detourSec,
    timeDiffSec,
    summaryLabel,
  };
}

export interface SupplyLineAssessment {
  readonly nearestBaseDistance: number;
  readonly nearestBaseLabel: string;
  readonly tier: "STABLE" | "EXTENDED" | "STRAINED" | "CRITICAL";
  readonly tierLabel: string;
  readonly moralePenalty: number;
  readonly extraLossPct: number;
  readonly estimatedExtraLossTroops: number;
  readonly recommendation: string;
}

/** #12: 막사/본성 거리별 보급선 약화 규칙 (사기 · 예상 추가 손실 숫자 산출) */
export function evaluateSupplyLinePenalty(params: {
  readonly targetQ: number;
  readonly targetR: number;
  readonly myPlayer: PlayerEntity | null;
  readonly allTiles: ReadonlyArray<HexTileEntity>;
  readonly squadTroops: number;
}): SupplyLineAssessment {
  const { targetQ, targetR, myPlayer, allTiles, squadTroops } = params;
  if (!myPlayer) {
    return {
      nearestBaseDistance: 0,
      nearestBaseLabel: "본성",
      tier: "STABLE",
      tierLabel: "보급 안정",
      moralePenalty: 0,
      extraLossPct: 0,
      estimatedExtraLossTroops: 0,
      recommendation: "보급선 양호",
    };
  }

  let bestDist = Math.abs(myPlayer.homeQ - targetQ) + Math.abs(myPlayer.homeR - targetR);
  let bestLabel = `본성 (${myPlayer.homeQ},${myPlayer.homeR})`;

  for (const t of allTiles) {
    if (
      t.buildingType === "FORT" &&
      (t.ownerPlayerId === myPlayer.id ||
        (Boolean(myPlayer.allianceId) && t.ownerAllianceId === myPlayer.allianceId))
    ) {
      const d = Math.abs(t.q - targetQ) + Math.abs(t.r - targetR);
      if (d < bestDist) {
        bestDist = d;
        bestLabel = `전방 막사 (${t.q},${t.r})`;
      }
    }
  }

  let tier: SupplyLineAssessment["tier"] = "STABLE";
  let tierLabel = "보급 안정 (0~3칸)";
  let moralePenalty = 0;
  let extraLossPct = 0;
  let recommendation = "전방 보급 반경 내 — 추가 손실 없음";

  if (bestDist >= 11) {
    tier = "CRITICAL";
    tierLabel = "보급 단절 위험 (11칸+)";
    moralePenalty = 30;
    extraLossPct = 15;
    recommendation = "전방 막사 건설 필수 — 사기 -30 · 추가 손실 +15%";
  } else if (bestDist >= 7) {
    tier = "STRAINED";
    tierLabel = "보급선 취약 (7~10칸)";
    moralePenalty = 18;
    extraLossPct = 9;
    recommendation = "중간 거점 막사 전진 권장 — 사기 -18 · 추가 손실 +9%";
  } else if (bestDist >= 4) {
    tier = "EXTENDED";
    tierLabel = "원거리 보급 (4~6칸)";
    moralePenalty = 8;
    extraLossPct = 4;
    recommendation = "원거리 행군 보급 약화 — 사기 -8 · 추가 손실 +4%";
  }

  const estimatedExtraLossTroops =
    extraLossPct > 0 ? Math.max(1, Math.round((Math.max(100, squadTroops) * extraLossPct) / 100)) : 0;

  return {
    nearestBaseDistance: bestDist,
    nearestBaseLabel: bestLabel,
    tier,
    tierLabel,
    moralePenalty,
    extraLossPct,
    estimatedExtraLossTroops,
    recommendation,
  };
}

export interface AwayReconnectSummary {
  readonly newBattleCount: number;
  readonly victoryCount: number;
  readonly defeatCount: number;
  readonly queueEventCount: number;
  readonly activeRunningQueueCount: number;
  readonly latestHeadline: string | null;
}

/** #17: 재접속 시 부재 중 발생한 행군 도착·전투·지령대열 진행 요약 계산 */
export function computeAwayReconnectSummary(params: {
  readonly reports: ReadonlyArray<BattleReportEntity>;
  readonly serverCommandQueues?: Readonly<Record<string, SquadActiveCommandQueue>>;
  readonly lastSeenMs: number | null;
}): AwayReconnectSummary | null {
  if (!params.lastSeenMs) return null;
  const freshReports = params.reports.filter((r) => Date.parse(r.createdAt) > params.lastSeenMs!);
  const activeRunningQueueCount = Object.keys(params.serverCommandQueues ?? {}).length;
  if (freshReports.length === 0 && activeRunningQueueCount === 0) return null;

  let victoryCount = 0;
  let defeatCount = 0;
  let queueEventCount = 0;
  for (const r of freshReports) {
    if (r.summary.includes("[지령대열")) queueEventCount += 1;
    else if (r.outcome === "VICTORY") victoryCount += 1;
    else if (r.outcome === "DEFEAT") defeatCount += 1;
  }

  return {
    newBattleCount: freshReports.length,
    victoryCount,
    defeatCount,
    queueEventCount,
    activeRunningQueueCount,
    latestHeadline: freshReports[0]?.summary ?? null,
  };
}
