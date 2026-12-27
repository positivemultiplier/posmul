/**
 * 한국 선거 개표방송 스타일 실시간 중계 상황 판독기 (순수 함수 · 외부 의존 0)
 * - 초접전, 골든크로스(선두 역전), 맹추격, 1위 굳히기, 구간 등락폭(Momentum Delta)을 자동 판별합니다.
 */

export interface BroadcastOptionSnapshot {
  readonly id: string;
  readonly label: string;
  /** 0~100 퍼센트 */
  readonly pct: number;
  readonly color: string;
}

export type BroadcastStatusTone = "rose" | "amber" | "sky" | "emerald" | "slate";

export interface BroadcastTelemetrySummary {
  readonly badge: string;
  readonly headline: string;
  readonly subtext: string;
  readonly tone: BroadcastStatusTone;
  readonly gapPct: number;
  readonly leaderId: string;
  readonly runnerUpId: string | null;
  /** 시계열에서 1위가 바뀐 가장 최근 교차 포인트 인덱스 (없으면 null) */
  readonly crossoverIndex: number | null;
  /** 시작 시점 대비 현재 시점 등락폭(%p) */
  readonly deltasByOptionId: Record<string, number>;
}

function getLeaderIdAtPoint(
  point: Record<string, string | number>,
  optionIds: readonly string[]
): string | null {
  let bestId: string | null = null;
  let bestVal = -Infinity;
  for (const id of optionIds) {
    const raw = Number(point[id]);
    if (Number.isFinite(raw) && raw > bestVal) {
      bestVal = raw;
      bestId = id;
    }
  }
  return bestId;
}

export function analyzeBroadcastTelemetry(
  options: readonly BroadcastOptionSnapshot[],
  timeline?: ReadonlyArray<Record<string, string | number>>
): BroadcastTelemetrySummary {
  const sorted = [...options].sort((a, b) => b.pct - a.pct);
  const leader = sorted[0] ?? { id: "opt-1", label: "선두", pct: 50, color: "#10b981" };
  const runnerUp = sorted[1] ?? null;
  const gapPct = runnerUp ? Math.max(0, Math.round(leader.pct - runnerUp.pct)) : 0;

  const optionIds = options.map((o) => o.id);
  const deltasByOptionId: Record<string, number> = {};
  let crossoverIndex: number | null = null;
  let runnerUpClosingGap = false;

  if (timeline && timeline.length >= 2) {
    const firstPt = timeline[0];
    const lastPt = timeline[timeline.length - 1];
    for (const id of optionIds) {
      const startVal = Number(firstPt[id]);
      const endVal = Number(lastPt[id]);
      if (Number.isFinite(startVal) && Number.isFinite(endVal)) {
        deltasByOptionId[id] = Math.round(endVal - startVal);
      } else {
        deltasByOptionId[id] = 0;
      }
    }

    let prevLeader = getLeaderIdAtPoint(timeline[0], optionIds);
    for (let i = 1; i < timeline.length; i += 1) {
      const curLeader = getLeaderIdAtPoint(timeline[i], optionIds);
      if (curLeader && prevLeader && curLeader !== prevLeader) {
        crossoverIndex = i;
      }
      if (curLeader) prevLeader = curLeader;
    }

    if (runnerUp) {
      const prevPt = timeline[timeline.length - 2];
      const prevGap = Number(prevPt[leader.id]) - Number(prevPt[runnerUp.id]);
      const curGap = Number(lastPt[leader.id]) - Number(lastPt[runnerUp.id]);
      if (Number.isFinite(prevGap) && Number.isFinite(curGap) && prevGap - curGap >= 2) {
        runnerUpClosingGap = true;
      }
    }
  } else {
    for (const id of optionIds) {
      deltasByOptionId[id] = 0;
    }
  }

  const leaderDelta = deltasByOptionId[leader.id] ?? 0;
  const shortLeader = leader.label.replace(/\([^)]*\)/g, "").trim().slice(0, 14);
  const shortRunner = runnerUp
    ? runnerUp.label.replace(/\([^)]*\)/g, "").trim().slice(0, 12)
    : "";

  if (crossoverIndex !== null && timeline && crossoverIndex >= Math.max(1, timeline.length - 3)) {
    return {
      badge: "골든크로스 · 역전",
      headline: `'${shortLeader}' 선두 탈환!`,
      subtext:
        leaderDelta > 0
          ? `최근 +${leaderDelta}%p 상승하며 판세를 뒤집었습니다`
          : `1·2위 격차 ${gapPct}%p의 드라마틱한 역전 흐름입니다`,
      tone: "amber",
      gapPct,
      leaderId: leader.id,
      runnerUpId: runnerUp?.id ?? null,
      crossoverIndex,
      deltasByOptionId,
    };
  }

  if (gapPct <= 6) {
    return {
      badge: "초접전 살얼음판",
      headline: `격차 단 ${gapPct}%p! 피 말리는 승부`,
      subtext: runnerUp
        ? `'${shortLeader}' vs '${shortRunner}' 언제든 뒤집힐 수 있습니다`
        : "팽팽한 접전 흐름이 이어지고 있습니다",
      tone: "rose",
      gapPct,
      leaderId: leader.id,
      runnerUpId: runnerUp?.id ?? null,
      crossoverIndex,
      deltasByOptionId,
    };
  }

  if (runnerUpClosingGap && runnerUp) {
    return {
      badge: "맹추격 경보",
      headline: `'${shortRunner}' 막판 추격 개시!`,
      subtext: `선두 '${shortLeader}'와의 격차를 ${gapPct}%p까지 좁혔습니다`,
      tone: "sky",
      gapPct,
      leaderId: leader.id,
      runnerUpId: runnerUp.id,
      crossoverIndex,
      deltasByOptionId,
    };
  }

  if (gapPct >= 24) {
    return {
      badge: "1위 굳히기 돌입",
      headline: `'${shortLeader}' ${leader.pct}% 독주 체제`,
      subtext: `2위와 ${gapPct}%p 격차 — 역발상 반전 카드가 나올지 주목됩니다`,
      tone: "emerald",
      gapPct,
      leaderId: leader.id,
      runnerUpId: runnerUp?.id ?? null,
      crossoverIndex,
      deltasByOptionId,
    };
  }

  return {
    badge: "실시간 중계 ON AIR",
    headline: `'${shortLeader}' ${leader.pct}% 우세 유지`,
    subtext: runnerUp
      ? `2위 '${shortRunner}'와 ${gapPct}%p 차이로 경합 중입니다`
      : "시민 예측 데이터가 실시간으로 집계되고 있습니다",
    tone: "slate",
    gapPct,
    leaderId: leader.id,
    runnerUpId: runnerUp?.id ?? null,
    crossoverIndex,
    deltasByOptionId,
  };
}
