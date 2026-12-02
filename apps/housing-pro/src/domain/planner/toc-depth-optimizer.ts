/**
 * 목차 자동 Depth 결정 알고리즘 (순수 TypeScript 도메인 엔진)
 * - 업로드된 목차 트리(level 0~3)를 분석하여
 *   1회 스톱워치 학습(25~55분 / 10~25p)과 Power J 회독표(권당 12~45단원)에
 *   가장 이상적인 체크포인트 Depth(1: 편/대단원 · 2: 장/중단원 · 3: 절/세부단원)를 자동 선정
 */

import type { TocDraftNode, TocLevel } from "@/components/study/toc-drag-builder";

export type ConcreteCheckpointDepth = 1 | 2 | 3;

export interface DepthCandidateMetrics {
  depth: ConcreteCheckpointDepth;
  label: string;
  shortLabel: string;
  unitCount: number;
  avgMinutes: number;
  avgPages: number | null;
  totalMinutes: number;
  score: number;
  isAvailable: boolean;
}

export interface AutoDepthRecommendation {
  recommendedDepth: ConcreteCheckpointDepth;
  reason: string;
  candidates: DepthCandidateMetrics[];
  totalDetectedNodes: number;
  maxDetectedLevel: TocLevel;
}

const DEPTH_LABELS: Record<ConcreteCheckpointDepth, { label: string; shortLabel: string }> = {
  1: { label: "편 · 대단원 (넓게)", shortLabel: "편·대단원" },
  2: { label: "장 · 중단원 (표준)", shortLabel: "장·중단원" },
  3: { label: "절 · 세부단원 (촘촘히)", shortLabel: "절·세부단원" },
};

/** 인접한 pageStart를 이용해 누락된 pageEnd와 예상 시간 자동 보간 */
function enrichPageRanges(nodes: TocDraftNode[]): TocDraftNode[] {
  const result = nodes.map((n) => ({ ...n }));
  for (let i = 0; i < result.length; i += 1) {
    const cur = result[i];
    if (typeof cur.pageStart === "number" && typeof cur.pageEnd !== "number") {
      for (let j = i + 1; j < result.length; j += 1) {
        const nextP = result[j].pageStart;
        if (typeof nextP === "number" && nextP > cur.pageStart) {
          cur.pageEnd = nextP - 1;
          break;
        }
      }
      if (typeof cur.pageEnd !== "number") {
        // 마지막 단원은 직전 단원들의 평균 페이지(기본 14p)로 추정
        cur.pageEnd = cur.pageStart + 13;
      }
    }
  }
  return result;
}

/** 특정 Depth를 체크포인트 기준으로 삼았을 때 생성될 실제 회독 단원 수·평균 분량 시뮬레이션 */
function simulateDepth(
  rawNodes: TocDraftNode[],
  depth: ConcreteCheckpointDepth
): { unitCount: number; totalMinutes: number; totalPages: number; pagedCount: number; exactLevelCount: number } {
  const nodes = enrichPageRanges(rawNodes);
  let unitCount = 0;
  let totalMinutes = 0;
  let totalPages = 0;
  let pagedCount = 0;
  let exactLevelCount = 0;

  let hasCurrentCheckpoint = false;
  let curStart: number | undefined;
  let curEnd: number | undefined;
  let curMin = 35;

  const flushCheckpoint = () => {
    if (!hasCurrentCheckpoint) return;
    unitCount += 1;
    if (typeof curStart === "number" && typeof curEnd === "number" && curEnd >= curStart) {
      const pages = curEnd - curStart + 1;
      totalPages += pages;
      pagedCount += 1;
      totalMinutes += Math.min(180, Math.max(15, Math.round(pages * 2.5)));
    } else {
      totalMinutes += curMin;
    }
    hasCurrentCheckpoint = false;
    curStart = undefined;
    curEnd = undefined;
    curMin = 35;
  };

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    const nextNode = nodes[i + 1];
    if (node.level === 0) {
      flushCheckpoint();
      continue;
    }
    if (node.level === depth) exactLevelCount += 1;

    // 기준 Depth보다 깊은 항목은 직전 체크포인트의 하위 메모로 흡수
    if (node.level > depth && hasCurrentCheckpoint) {
      if (typeof node.pageEnd === "number" && (curEnd === undefined || node.pageEnd > curEnd)) {
        curEnd = node.pageEnd;
      } else if (typeof node.pageStart === "number" && (curEnd === undefined || node.pageStart > curEnd)) {
        curEnd = node.pageStart;
      }
      continue;
    }

    const hasDeeperChild = Boolean(nextNode && nextNode.level > node.level);
    const isCheckpoint = node.level === depth || (node.level < depth && !hasDeeperChild);
    if (isCheckpoint) {
      flushCheckpoint();
      hasCurrentCheckpoint = true;
      curStart = node.pageStart;
      curEnd = node.pageEnd ?? node.pageStart;
      curMin = node.estimatedMinutes ?? 35;
    } else {
      flushCheckpoint();
    }
  }
  flushCheckpoint();

  return { unitCount, totalMinutes, totalPages, pagedCount, exactLevelCount };
}

/** 단원 수 적정성 점수 (12~45개 구간 최고점) */
function scoreUnitCount(count: number): number {
  if (count <= 0) return -100;
  if (count >= 12 && count <= 45) return 50;
  if (count >= 6 && count < 12) return 32 + (count - 6) * 2.5;
  if (count > 45 && count <= 75) return 45 - (count - 45) * 0.8;
  if (count < 6) return Math.max(5, count * 6);
  return Math.max(5, 20 - (count - 75) * 0.3);
}

/** 단원당 평균 학습시간 적정성 점수 (25~55분 구간 최고점) */
function scoreAvgMinutes(avgMin: number): number {
  if (avgMin >= 25 && avgMin <= 55) return 35;
  if (avgMin >= 15 && avgMin < 25) return 22 + (avgMin - 15) * 1.2;
  if (avgMin > 55 && avgMin <= 90) return 34 - (avgMin - 55) * 0.5;
  if (avgMin < 15) return 10;
  return 12;
}

/**
 * 목차 노드 목록을 분석해 최적 체크포인트 Depth와 설명 근거를 반환
 */
export function recommendOptimalTocDepth(nodes: TocDraftNode[]): AutoDepthRecommendation {
  const clean = nodes.filter((n) => n.title.trim().length > 0);
  const maxDetectedLevel = clean.reduce<TocLevel>(
    (acc, n) => (n.level > acc ? n.level : acc),
    0
  );

  const depths: ConcreteCheckpointDepth[] = [1, 2, 3];
  const candidates: DepthCandidateMetrics[] = depths.map((depth) => {
    const sim = simulateDepth(clean, depth);
    const avgMinutes = sim.unitCount > 0 ? Math.round(sim.totalMinutes / sim.unitCount) : 0;
    const avgPages = sim.pagedCount > 0 ? Math.round(sim.totalPages / sim.pagedCount) : null;
    const isAvailable = sim.exactLevelCount > 0 || (depth === 2 && sim.unitCount > 0);

    // 실제 해당 레벨이 목차에 존재할 때 가산점 부여 (없는 레벨 추천 방지)
    const presenceBonus = sim.exactLevelCount > 0 ? 18 : -25;
    const standardBonus = depth === 2 ? 4 : 0;
    const score = Math.round(
      scoreUnitCount(sim.unitCount) + scoreAvgMinutes(avgMinutes) + presenceBonus + standardBonus
    );

    return {
      depth,
      label: DEPTH_LABELS[depth].label,
      shortLabel: DEPTH_LABELS[depth].shortLabel,
      unitCount: sim.unitCount,
      avgMinutes,
      avgPages,
      totalMinutes: sim.totalMinutes,
      score,
      isAvailable,
    };
  });

  const best =
    [...candidates]
      .filter((c) => c.unitCount > 0)
      .sort((a, b) => b.score - a.score)[0] ?? candidates[1];

  const pageHint = best.avgPages ? ` · 평균 ${best.avgPages}p` : "";
  const reason =
    best.unitCount > 0
      ? `총 ${best.unitCount}개 단원(평균 ${best.avgMinutes}분${pageHint})으로 구성되어 1회독 스톱워치 리듬에 가장 알맞은 [${best.shortLabel}] 기준을 자동 선택했습니다.`
      : "목차 사진을 올리거나 텍스트를 붙여넣으면 최적의 회독 단위를 자동 계산합니다.";

  return {
    recommendedDepth: best.depth,
    reason,
    candidates,
    totalDetectedNodes: clean.length,
    maxDetectedLevel,
  };
}

/** 1초 체험용 주택관리사 실전 목차 샘플 */
export const SAMPLE_HOUSING_TOC_TEXT = `# 공동주택관리법규 핵심 기본서
PART 01 공동주택관리법 p.12
제1장 총칙 및 의무관리대상 p.14
01. 용어의 정의와 적용범위 p.14
02. 의무관리대상 공동주택의 전환 p.26
제2장 입주자대표회의 및 관리규약 p.40
01. 동별 대표자 선출 및 결격사유 p.40
02. 입주자대표회의 의결사항과 임원 p.56
03. 관리규약의 제정 및 개정 절차 p.70
제3장 관리비와 장기수선충당금 p.84
01. 관리비 비목 및 회계감사 p.84
02. 장기수선계획 수립·조정과 충당금 p.102
PART 02 주택법 및 건축법 p.124
제1장 주택의 건설과 공급 p.124
01. 사업계획승인 및 감리제도 p.124
02. 사용검사 및 매도청구 p.140
제2장 하자담보책임 및 리모델링 p.156
01. 담보책임기간과 하자보수보증금 p.156
02. 증축형 리모델링 허가 요건 p.172`;
