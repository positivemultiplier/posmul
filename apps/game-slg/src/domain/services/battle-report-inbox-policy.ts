import type {
  BattleReportEntity,
  BattleRoundLog,
} from "../entities/game-models";

export type BattleReportCategory = "PIONEER" | "PVP";
export type BattleReportCategoryFilter = "ALL" | "PIONEER" | "PVP" | "STARRED";
export type BattleReportScope = "PERSONAL" | "ALLIANCE";

export interface ReportCoordFilter {
  readonly q: number;
  readonly r: number;
}

export interface ReportCoordOption {
  readonly q: number;
  readonly r: number;
  readonly key: string;
  readonly count: number;
}

export interface BattleReportChainGroup {
  readonly groupId: string;
  readonly coordKey: string;
  readonly targetQ: number;
  readonly targetR: number;
  readonly primary: BattleReportEntity;
  readonly reports: ReadonlyArray<BattleReportEntity>;
  readonly isChain: boolean;
}

export interface BestTurnHighlight {
  readonly stepIdx: number;
  readonly round: number;
  readonly actor: "ATTACKER" | "DEFENDER";
  readonly generalName: string;
  readonly skillName: string;
  readonly damage: number;
  readonly healed: number;
  readonly note: string;
}

export const DEFAULT_CHAIN_WINDOW_MS = 10 * 60 * 1000;
export const STAR_TOGGLE_THROTTLE_MS = 500;
export const STAR_THROTTLE_TOAST_MESSAGE =
  "조작이 너무 빈번합니다! 잠시 쉬었다가 다시 시도해 주세요.";

/**
 * 전보 목록을 최신 전투 시간순(내림차순)으로 안정 정렬한다.
 * 유효하지 않은 시각은 최하단으로 배치한다.
 */
export function sortBattleReportsChronologically(
  reports: ReadonlyArray<BattleReportEntity>
): ReadonlyArray<BattleReportEntity> {
  return reports
    .map((report, index) => {
      const parsed = Date.parse(report.createdAt);
      const timeMs = Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
      return { report, index, timeMs };
    })
    .sort((a, b) => {
      if (b.timeMs !== a.timeMs) return b.timeMs - a.timeMs;
      return a.index - b.index;
    })
    .map((entry) => entry.report);
}

/**
 * 전보 생성 시각을 읽기 쉬운 고정폭 문자열(MM-DD HH:mm:ss)로 포맷한다.
 */
export function formatBattleReportTime(createdAt: string): string {
  const parsed = Date.parse(createdAt);
  if (!Number.isFinite(parsed)) return "시간 미상";
  const d = new Date(parsed);
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/**
 * 전보 분류 SSOT
 * - defenderPlayerId === null -> 개척(PIONEER): 중립 토지·NPC 수비군·중립 성채
 * - defenderPlayerId !== null -> 교전(PVP): 타 군주·연맹 교전
 */
export function classifyBattleReportCategory(
  report: Pick<BattleReportEntity, "defenderPlayerId">
): BattleReportCategory {
  return report.defenderPlayerId ? "PVP" : "PIONEER";
}

/**
 * 전보 목록에서 좌표별 집계 옵션 추출 (빈도 내림차순 -> q -> r)
 */
export function extractUniqueReportCoords(
  reports: ReadonlyArray<BattleReportEntity>
): ReadonlyArray<ReportCoordOption> {
  const counts = new Map<string, { q: number; r: number; count: number }>();
  for (const r of reports) {
    const key = `${r.targetQ},${r.targetR}`;
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { q: r.targetQ, r: r.targetR, count: 1 });
    }
  }
  return Array.from(counts.entries())
    .map(([key, item]) => ({
      q: item.q,
      r: item.r,
      key,
      count: item.count,
    }))
    .sort((a, b) => b.count - a.count || a.q - b.q || a.r - b.r);
}

export interface FilterBattleReportsParams {
  readonly reports: ReadonlyArray<BattleReportEntity>;
  readonly category: BattleReportCategoryFilter;
  readonly coordFilter: ReportCoordFilter | null;
  readonly searchQuery: string;
  readonly starredIds: ReadonlySet<string>;
}

/**
 * [전체/개척/교전/즐겨찾기] + 좌표 드롭다운 + 키워드 검색 통합 필터 (항상 최신 시간순 반환)
 */
export function filterBattleReports({
  reports,
  category,
  coordFilter,
  searchQuery,
  starredIds,
}: FilterBattleReportsParams): ReadonlyArray<BattleReportEntity> {
  const q = searchQuery.trim().toLowerCase();
  const sorted = sortBattleReportsChronologically(reports);

  return sorted.filter((rep) => {
    if (category === "PIONEER" && classifyBattleReportCategory(rep) !== "PIONEER") {
      return false;
    }
    if (category === "PVP" && classifyBattleReportCategory(rep) !== "PVP") {
      return false;
    }
    if (category === "STARRED" && !starredIds.has(rep.id)) {
      return false;
    }
    if (
      coordFilter &&
      (rep.targetQ !== coordFilter.q || rep.targetR !== coordFilter.r)
    ) {
      return false;
    }
    if (!q) return true;

    const coordPlain = `${rep.targetQ},${rep.targetR}`;
    const coordParen = `(${rep.targetQ}, ${rep.targetR})`;
    const atkName = rep.telemetry?.attacker.name.toLowerCase() ?? "";
    const defName = rep.telemetry?.defender.name.toLowerCase() ?? "";
    return (
      rep.summary.toLowerCase().includes(q) ||
      coordPlain.includes(q) ||
      coordParen.includes(q) ||
      atkName.includes(q) ||
      defName.includes(q)
    );
  });
}

/**
 * 동일 좌표에서 일정 시간(기본 10분) 내 연속 발생한 전보를 최신 시간순 연전 아코디언 그룹으로 묶는다.
 */
export function groupConsecutiveBattleReports(
  reports: ReadonlyArray<BattleReportEntity>,
  windowMs: number = DEFAULT_CHAIN_WINDOW_MS
): ReadonlyArray<BattleReportChainGroup> {
  const ordered = sortBattleReportsChronologically(reports);
  const groups: BattleReportChainGroup[] = [];

  for (const rep of ordered) {
    const coordKey = `${rep.targetQ},${rep.targetR}`;
    const repTime = Date.parse(rep.createdAt);
    const prevGroup = groups[groups.length - 1];

    if (prevGroup && prevGroup.coordKey === coordKey) {
      const prevTail = prevGroup.reports[prevGroup.reports.length - 1];
      const prevTime = prevTail ? Date.parse(prevTail.createdAt) : Number.NaN;
      const withinWindow =
        Number.isFinite(repTime) &&
        Number.isFinite(prevTime) &&
        Math.abs(prevTime - repTime) <= windowMs;

      if (withinWindow) {
        const merged = [...prevGroup.reports, rep];
        groups[groups.length - 1] = {
          ...prevGroup,
          reports: merged,
          isChain: merged.length > 1,
        };
        continue;
      }
    }

    groups.push({
      groupId: rep.id,
      coordKey,
      targetQ: rep.targetQ,
      targetR: rep.targetR,
      primary: rep,
      reports: [rep],
      isChain: false,
    });
  }

  return groups;
}

/**
 * [정보] 탭 상단 "주요 전투 턴" 컷인 하이라이트 추출
 */
export function extractBestTurnHighlight(
  rounds: ReadonlyArray<BattleRoundLog>,
  fallbackStepIdx: number = -1
): BestTurnHighlight | null {
  if (rounds.length === 0) return null;

  let bestIdx = -1;
  let bestScore = -1;

  for (let i = 0; i < rounds.length; i += 1) {
    const log = rounds[i]!;
    const roundBonus = log.round >= 1 ? 100_000 : 0;
    const comboBonus = log.isKeyTacticCombo || log.comboLabel ? 500 : 0;
    const skillBonus = log.skillTriggered ? 150 : 0;
    const impact = log.damage * 1.2 + log.healed;
    const score = roundBonus + impact + comboBonus + skillBonus;

    if (impact > 0 && score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  if (bestIdx < 0) {
    if (fallbackStepIdx >= 0 && fallbackStepIdx < rounds.length) {
      bestIdx = fallbackStepIdx;
    } else {
      bestIdx = rounds.findIndex((r) => r.round >= 1);
      if (bestIdx < 0) bestIdx = 0;
    }
  }

  const chosen = rounds[bestIdx];
  if (!chosen) return null;

  return {
    stepIdx: bestIdx,
    round: chosen.round,
    actor: chosen.actor,
    generalName: chosen.generalName,
    skillName:
      chosen.skillTriggered ??
      chosen.comboLabel ??
      chosen.tacticCategory ??
      "일반 공격",
    damage: chosen.damage,
    healed: chosen.healed,
    note: chosen.note,
  };
}
