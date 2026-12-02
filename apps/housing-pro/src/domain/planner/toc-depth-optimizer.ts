/**
 * 목차 자동 Depth 결정 & 멀티 페이지 자동 정렬·과목 분리 도메인 엔진
 * - 적응형("adaptive"): 기본 장(Chapter) 단위 유지 + 대형 장(25p+ 또는 소단원 4개+)만 소단원 그대로 펼침
 * - 멀티 사진 업로드 시 pageStart 기준 오름차순 자동 정렬 + PART 01 리셋 시 과목 자동 분리
 */

import {
  createDraftNode,
  draftNodesToSubjectInputs,
  type TocDraftNode,
  type TocLevel,
} from "@/components/study/toc-drag-builder";

export type ConcreteCheckpointDepth = "adaptive" | 1 | 2 | 3;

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
  expandedBigChaptersCount?: number;
}

export interface AutoDepthRecommendation {
  recommendedDepth: ConcreteCheckpointDepth;
  reason: string;
  candidates: DepthCandidateMetrics[];
  totalDetectedNodes: number;
  maxDetectedLevel: TocLevel;
  bigChapterNames: string[];
}

const DEPTH_LABELS: Record<ConcreteCheckpointDepth, { label: string; shortLabel: string }> = {
  adaptive: { label: "자동 맞춤 (큰 장만 펼침)", shortLabel: "자동 맞춤" },
  1: { label: "편 · 대단원 (넓게)", shortLabel: "편·대단원" },
  2: { label: "장 · 중단원 (표준)", shortLabel: "장·중단원" },
  3: { label: "절 · 세부단원 (촘촘히)", shortLabel: "절·세부단원" },
};

/** 인접한 pageStart를 이용해 누락된 pageEnd 자동 보간 */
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
        cur.pageEnd = cur.pageStart + 13;
      }
    }
  }
  return result;
}

/** 대형 챕터(하위 소단원 4개+ 또는 25p+ & 소단원 2개+) 이름 탐지 */
function detectBigChapters(nodes: TocDraftNode[]): string[] {
  const enriched = enrichPageRanges(nodes);
  const names: string[] = [];
  for (let i = 0; i < enriched.length; i += 1) {
    const node = enriched[i];
    if (node.level !== 2) continue;
    let childCount = 0;
    let maxChildPage = node.pageEnd ?? node.pageStart ?? 0;
    for (let k = i + 1; k < enriched.length; k += 1) {
      if (enriched[k].level <= 2) break;
      if (enriched[k].level === 3) {
        childCount += 1;
        const cp = enriched[k].pageEnd ?? enriched[k].pageStart ?? 0;
        if (cp > maxChildPage) maxChildPage = cp;
      }
    }
    const spanPages =
      typeof node.pageStart === "number" && maxChildPage >= node.pageStart
        ? maxChildPage - node.pageStart + 1
        : 0;
    if (childCount >= 4 || (childCount >= 2 && spanPages >= 25)) {
      names.push(node.title);
    }
  }
  return names;
}

/** 특정 Depth(adaptive | 1 | 2 | 3) 적용 시 생성될 단원 수·평균 분량 시뮬레이션 */
function simulateDepth(rawNodes: TocDraftNode[], depth: ConcreteCheckpointDepth) {
  const enriched = enrichPageRanges(rawNodes);
  const built = draftNodesToSubjectInputs({
    nodes: enriched,
    defaultSubjectTitle: "미리보기",
    defaultColor: "#4F7CAC",
    category: "기본",
    checkpointDepth: depth,
  });

  const topics = built.flatMap((s) => s.units.flatMap((u) => u.topics));
  let totalMinutes = 0;
  let totalPages = 0;
  let pagedCount = 0;

  for (const t of topics) {
    totalMinutes += t.estimatedMinutes ?? 35;
    if (typeof t.pageStart === "number" && typeof t.pageEnd === "number" && t.pageEnd >= t.pageStart) {
      totalPages += t.pageEnd - t.pageStart + 1;
      pagedCount += 1;
    }
  }

  const exactLevelCount =
    depth === "adaptive"
      ? enriched.filter((n) => n.level >= 2).length
      : enriched.filter((n) => n.level === depth).length;

  return {
    unitCount: topics.length,
    totalMinutes,
    totalPages,
    pagedCount,
    exactLevelCount,
  };
}

function scoreUnitCount(count: number): number {
  if (count <= 0) return -100;
  if (count >= 12 && count <= 60) return 50;
  if (count >= 6 && count < 12) return 32 + (count - 6) * 2.5;
  if (count > 60 && count <= 90) return 44 - (count - 60) * 0.6;
  if (count < 6) return Math.max(5, count * 6);
  return Math.max(5, 20 - (count - 90) * 0.25);
}

function scoreAvgMinutes(avgMin: number): number {
  if (avgMin >= 20 && avgMin <= 55) return 35;
  if (avgMin >= 12 && avgMin < 20) return 22 + (avgMin - 12) * 1.4;
  if (avgMin > 55 && avgMin <= 90) return 32 - (avgMin - 55) * 0.5;
  return 12;
}

/**
 * 목차 노드 목록을 분석해 최적 체크포인트 Depth(대형 챕터 있으면 adaptive 우선!)와 근거 반환
 */
export function recommendOptimalTocDepth(nodes: TocDraftNode[]): AutoDepthRecommendation {
  const clean = nodes.filter((n) => n.title.trim().length > 0);
  const maxDetectedLevel = clean.reduce<TocLevel>(
    (acc, n) => (n.level > acc ? n.level : acc),
    0
  );
  const bigChapterNames = detectBigChapters(clean);

  const depths: ConcreteCheckpointDepth[] = ["adaptive", 1, 2, 3];
  const candidates: DepthCandidateMetrics[] = depths.map((depth) => {
    const sim = simulateDepth(clean, depth);
    const avgMinutes = sim.unitCount > 0 ? Math.round(sim.totalMinutes / sim.unitCount) : 0;
    const avgPages = sim.pagedCount > 0 ? Math.round(sim.totalPages / sim.pagedCount) : null;
    const isAvailable =
      depth === "adaptive"
        ? bigChapterNames.length > 0 && sim.unitCount > 0
        : sim.exactLevelCount > 0 || (depth === 2 && sim.unitCount > 0);

    const presenceBonus =
      depth === "adaptive"
        ? bigChapterNames.length > 0
          ? 28
          : -40
        : sim.exactLevelCount > 0
          ? 18
          : -25;
    const score = Math.round(
      scoreUnitCount(sim.unitCount) + scoreAvgMinutes(avgMinutes) + presenceBonus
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
      ...(depth === "adaptive" ? { expandedBigChaptersCount: bigChapterNames.length } : {}),
    };
  });

  const best =
    [...candidates]
      .filter((c) => c.unitCount > 0 && (c.depth !== "adaptive" || bigChapterNames.length > 0))
      .sort((a, b) => b.score - a.score)[0] ?? candidates[2];

  const pageHint = best.avgPages ? ` · 평균 ${best.avgPages}p` : "";
  const reason =
    best.depth === "adaptive" && bigChapterNames.length > 0
      ? `일반 장은 깔끔히 유지하고, 분량이 큰 [${bigChapterNames.slice(0, 2).join(", ")}${bigChapterNames.length > 2 ? ` 외 ${bigChapterNames.length - 2}개` : ""}]만 소단원으로 자동 펼쳐 총 ${best.unitCount}개 단원(평균 ${best.avgMinutes}분${pageHint})으로 맞췄습니다.`
      : best.unitCount > 0
        ? `총 ${best.unitCount}개 단원(평균 ${best.avgMinutes}분${pageHint})으로 구성되어 1회독 스톱워치 리듬에 가장 알맞은 [${best.shortLabel}] 기준을 자동 선택했습니다.`
        : "목차 사진을 올리거나 텍스트를 붙여넣으면 최적의 회독 단위를 자동 계산합니다.";

  return {
    recommendedDepth: best.depth,
    reason,
    candidates,
    totalDetectedNodes: clean.length,
    maxDetectedLevel,
    bigChapterNames,
  };
}

function extractPartNumber(title: string): number | null {
  const m = title.match(/(?:PART|제)\s*0*(\d+)\s*(?:편|\||:|\s|$)/i);
  return m ? Number(m[1]) : null;
}

/**
 * 멀티 페이지 스캔 결과를 페이지 번호(pageStart) 기준 오름차순 자동 정렬하고,
 * PART 01이 다시 시작되면(예: 법규 PART 01 -> 실무 PART 01) 자동으로 과목(level 0) 경계 삽입
 */
export function mergeAndSortMultiPageTocBatches(params: {
  pageBatches: Array<{ nodes: TocDraftNode[]; detectedTitle?: string }>;
  fallbackTitle: string;
}): { nodes: TocDraftNode[]; detectedTitle: string; reorderedByPage: boolean; autoSplitSubjectsCount: number } {
  const { pageBatches, fallbackTitle } = params;
  const withPageKey = pageBatches.map((batch, originalIndex) => {
    const pages = batch.nodes
      .map((n) => n.pageStart)
      .filter((p): p is number => typeof p === "number" && p > 0);
    const minPage = pages.length > 0 ? Math.min(...pages) : Number.MAX_SAFE_INTEGER;
    return { ...batch, originalIndex, minPage };
  });

  const sorted = [...withPageKey].sort((a, b) => {
    if (a.minPage !== b.minPage) return a.minPage - b.minPage;
    return a.originalIndex - b.originalIndex;
  });

  const reorderedByPage = sorted.some((b, idx) => b.originalIndex !== idx);
  const firstDetectedTitle =
    sorted.find((b) => b.detectedTitle && b.detectedTitle.trim())?.detectedTitle?.trim() ||
    fallbackTitle;

  const combined: TocDraftNode[] = [];
  let maxSeenPartNum = 0;
  let subjectSplitIdx = 1;

  for (const batch of sorted) {
    for (let i = 0; i < batch.nodes.length; i += 1) {
      const node = batch.nodes[i];
      // 2번째 배치 이후 중복 level 0 헤더는 스킵 (단, PART 01 리셋으로 과목이 새로 시작할 때만 삽입)
      if (combined.length > 0 && i === 0 && node.level === 0) {
        continue;
      }

      if (node.level === 1) {
        const partNo = extractPartNumber(node.title);
        if (partNo === 1 && maxSeenPartNum >= 2) {
          subjectSplitIdx += 1;
          const inferredSubj =
            node.title.replace(/^PART\s*0*1\s*[|:\-–—]?\s*/i, "").trim() ||
            `과목 ${subjectSplitIdx}`;
          combined.push(createDraftNode(0, `${inferredSubj} 영역`));
          maxSeenPartNum = 1;
        } else if (partNo !== null && partNo > maxSeenPartNum) {
          maxSeenPartNum = partNo;
        }
      }

      combined.push(node);
    }
  }

  return {
    nodes: combined,
    detectedTitle: firstDetectedTitle,
    reorderedByPage,
    autoSplitSubjectsCount: subjectSplitIdx,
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
04. 선거관리위원회 구성과 운영 p.82
제3장 관리비와 장기수선충당금 p.94
01. 관리비 비목 및 회계감사 p.94
02. 장기수선계획 수립·조정과 충당금 p.112
PART 02 주택법 및 건축법 p.134
제1장 주택의 건설과 공급 p.134
01. 사업계획승인 및 감리제도 p.134
02. 사용검사 및 매도청구 p.150`;
