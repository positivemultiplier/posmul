/**
 * 예측 의사결정 무자각(Implicit) 텔레메트리 순수 계산 헬퍼 (외부 의존 0)
 */

/** 단순 스크롤 스침을 제외하고 실제 브리핑/AI 정독으로 인정하는 최소 체류 시간(ms) */
export const MIN_MEANINGFUL_BRIEFING_DWELL_MS = 3500;

export type ConvictionPresetId = "explore" | "confident" | "all_in_focus";
export type DecisionMirrorTone = "emerald" | "sky" | "amber" | "purple";

export interface ConvictionStakePreset {
  readonly id: ConvictionPresetId;
  readonly label: string;
  readonly subLabel: string;
  readonly defaultAmount: number;
  readonly tone: "sky" | "emerald" | "amber";
}

export const CONVICTION_STAKE_PRESETS: readonly ConvictionStakePreset[] = [
  {
    id: "explore",
    label: "가볍게 탐색",
    subLabel: "직관 체크",
    defaultAmount: 100,
    tone: "sky",
  },
  {
    id: "confident",
    label: "확신 진입",
    subLabel: "근거 기반",
    defaultAmount: 500,
    tone: "emerald",
  },
  {
    id: "all_in_focus",
    label: "승부수",
    subLabel: "강한 확신",
    defaultAmount: 1500,
    tone: "amber",
  },
] as const;

export interface ResolvedConvictionPreset extends ConvictionStakePreset {
  readonly amount: number;
}

export interface MicroMirrorFeedback {
  readonly badge: string;
  readonly message: string;
  readonly tone: DecisionMirrorTone;
}

export function clampDeliberationSec(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  return Math.min(86400, Math.round(elapsedMs / 1000));
}

export function calculateStakeConvictionRatio(
  stakeAmount: number,
  balanceBefore: number
): number {
  if (!Number.isFinite(stakeAmount) || stakeAmount <= 0) return 0;
  const denom = Math.max(stakeAmount, Number.isFinite(balanceBefore) ? balanceBefore : 0);
  if (denom <= 0) return 0;
  return Number(Math.min(1, stakeAmount / denom).toFixed(4));
}

/**
 * 게임의 최소/최대 참여 PMP 범위 안으로 3단 확신 칩 금액을 안전하게 보정합니다.
 */
export function resolveConvictionAmounts(
  minimumStake = 100,
  maximumStake = 50000
): ResolvedConvictionPreset[] {
  const safeMin = Number.isFinite(minimumStake) && minimumStake > 0 ? Math.round(minimumStake) : 100;
  const safeMax =
    Number.isFinite(maximumStake) && maximumStake >= safeMin
      ? Math.round(maximumStake)
      : Math.max(safeMin, 50000);

  const rawTargets = [
    Math.max(safeMin, 100),
    Math.max(safeMin * 3, 500),
    Math.max(safeMin * 8, 1500),
  ];

  return CONVICTION_STAKE_PRESETS.map((preset, idx) => {
    const clamped = Math.min(safeMax, Math.max(safeMin, rawTargets[idx] ?? preset.defaultAmount));
    return {
      ...preset,
      amount: clamped,
    };
  });
}

/**
 * 슬라이더 입력 없이 행동 시그널(참여 비율, 숙고 시간, 브리핑 열람)로
 * 서버 기록용 추정 확신도(0.50 ~ 0.95)를 산출합니다.
 */
export function computeRevealedConfidence(params: {
  stakeConvictionRatio: number;
  deliberationSec: number;
  viewedBriefing: boolean;
  viewedAiForecasts: boolean;
}): number {
  const stakeScore = Math.min(1, Math.max(0, params.stakeConvictionRatio * 2));
  const timeScore = Math.min(1, Math.max(0, params.deliberationSec / 60));
  const infoScore =
    (params.viewedBriefing ? 0.65 : 0) + (params.viewedAiForecasts ? 0.35 : 0);

  const weighted = 0.5 + 0.45 * (0.5 * stakeScore + 0.3 * timeScore + 0.2 * infoScore);
  return Number(Math.min(0.95, Math.max(0.5, weighted)).toFixed(2));
}

/**
 * 투표 직후 유저의 방금 행동에서 가장 두드러진 의사결정 DNA 시그널 1줄을 생성합니다.
 */
export function buildMicroMirrorFeedback(params: {
  optionProb?: number;
  stakeAmount: number;
  minimumStake?: number;
  viewedBriefing: boolean;
  viewedAiForecasts: boolean;
  deliberationSec: number;
  isQuickVote?: boolean;
}): MicroMirrorFeedback {
  const minStake =
    typeof params.minimumStake === "number" && params.minimumStake > 0
      ? params.minimumStake
      : 100;

  if (typeof params.optionProb === "number" && params.optionProb > 0 && params.optionProb <= 0.38) {
    return {
      badge: "역발상 배짱 DNA",
      message: "다수 여론에 휩쓸리지 않고 소수파 기회를 포착하셨네요!",
      tone: "purple",
    };
  }

  if (params.viewedBriefing && params.viewedAiForecasts) {
    return {
      badge: "입체 교차검증 DNA",
      message: "양측 균형 논거와 AI 전망을 모두 대조한 뒤 신중히 진입하셨습니다.",
      tone: "emerald",
    };
  }

  if (params.viewedBriefing) {
    return {
      badge: "숙의·팩트체크 DNA",
      message: "양측 근거를 먼저 확인하고 판단하는 숙의형 시그널이 기록되었습니다.",
      tone: "sky",
    };
  }

  if (params.stakeAmount >= Math.max(1500, minStake * 5)) {
    return {
      badge: "승부처 결단력 DNA",
      message: "확신이 서는 의제에 과감히 승부수를 띄우는 결단력이 포착되었습니다.",
      tone: "amber",
    };
  }

  if (params.isQuickVote || params.deliberationSec <= 12) {
    return {
      badge: "직관 스냅샷 DNA",
      message: "핵심 흐름을 빠르게 읽고 결단하는 직관형 시그널이 누적됩니다.",
      tone: "sky",
    };
  }

  return {
    badge: "균형 조율 DNA",
    message: "시장 컨센서스와 리스크를 안정적으로 조율하며 참여하셨습니다.",
    tone: "emerald",
  };
}
