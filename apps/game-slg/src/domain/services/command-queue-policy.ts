/**
 * E-12 ~ E-18: 부대 지령대열(Command Queue) 순수 도메인 정책
 *
 * 규칙 정본:
 * - E-12: 명령 최대 3개까지 순서대로 예약 (이동 · 주둔 · 점령 · 공성 · 채굴 · 동원)
 * - E-13: 점령·공성·주둔·채굴·동원은 마지막 명령으로만 배치 가능 (중간에는 이동만 배치 가능)
 * - E-14: 첫 번째 명령은 삭제 불가 · 실행 중인 대열은 편집 불가 · 다른 단독 명령 시 기존 대열 중단
 * - E-15: 마지막 명령이 시작되면 대열 상태 종료, 그 명령은 계속 실행
 * - E-16: 대열 중 자동 징병 없음 · 마지막이 동원(MOBILIZE)이면 도착 후 조건 충족 시 자동 징병
 * - E-17: 출정 화면에서 대열 편성 · 초안 유지 · 삭제/편집 규칙 표시
 * - E-18: 대열 중간 명령 실패·중단(목표 선점, 체력 부족 등) 시 대열 중단 + 사유를 전보에 기록
 */

import { HexCoord } from "../value-objects/hex-coord";
import {
  calculateLoopStaminaCost,
  calculateUnifiedMarchDurationSeconds,
  PLAYER_LOOP_NUMBERS,
} from "./player-loop-config";

export const MAX_COMMAND_QUEUE_LENGTH = 3;

export type SquadQueueCommandType =
  | "MOVE"
  | "GARRISON"
  | "OCCUPY"
  | "SIEGE"
  | "MINE"
  | "MOBILIZE";

export interface SquadQueueCommandSpec {
  readonly type: SquadQueueCommandType;
  readonly label: string;
  readonly terminalOnly: boolean;
  readonly hint: string;
}

export const SQUAD_QUEUE_COMMAND_SPECS: Readonly<Record<SquadQueueCommandType, SquadQueueCommandSpec>> = {
  MOVE: {
    type: "MOVE",
    label: "이동",
    terminalOnly: false,
    hint: "경유지 이동 (중간·마지막 모두 배치 가능)",
  },
  GARRISON: {
    type: "GARRISON",
    label: "주둔",
    terminalOnly: true,
    hint: "도착 타일 현지 주둔 (마지막 명령 전용)",
  },
  OCCUPY: {
    type: "OCCUPY",
    label: "점령",
    terminalOnly: true,
    hint: "적·중립 타일 교전 및 점령 (마지막 명령 전용)",
  },
  SIEGE: {
    type: "SIEGE",
    label: "공성",
    terminalOnly: true,
    hint: "성채 성벽 공성 (마지막 명령 전용)",
  },
  MINE: {
    type: "MINE",
    label: "채굴",
    terminalOnly: true,
    hint: "아군 자원지 둔전 채굴 (마지막 명령 전용)",
  },
  MOBILIZE: {
    type: "MOBILIZE",
    label: "동원",
    terminalOnly: true,
    hint: "본성·막사 도착 후 조건 충족 시 자동 징병 (마지막 명령 전용)",
  },
};

export interface SquadQueueCommandItem {
  readonly id: string;
  readonly type: SquadQueueCommandType;
  readonly targetQ: number;
  readonly targetR: number;
  readonly targetLabel: string;
  readonly onRoad?: boolean;
}

export interface SquadActiveCommandQueue {
  readonly squadId: string;
  /** 대열 상태: RUNNING(실행 중 · 편집 불가) — 마지막 명령이 시작되면 대열 객체 자체가 종료·해제됨(E-15) */
  readonly status: "RUNNING";
  readonly commands: ReadonlyArray<SquadQueueCommandItem>;
  /** 현재 실행 중인 명령 인덱스 (0부터 시작) */
  readonly currentIndex: number;
  /** 현재 실행 중인 marchId */
  readonly activeMarchId: string | null;
  readonly startedAtMs: number;
}

export function isTerminalQueueCommand(type: SquadQueueCommandType): boolean {
  return SQUAD_QUEUE_COMMAND_SPECS[type].terminalOnly;
}

/** E-12 · E-13 · 19차 #14: 초안에 새 명령 추가 가능 여부 검사 (같은 타일·같은 명령 중복 예약 차단!) */
export function validateAppendQueueCommand(
  draft: ReadonlyArray<SquadQueueCommandItem>,
  nextType: SquadQueueCommandType,
  nextCoord?: { readonly targetQ: number; readonly targetR: number }
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (draft.length >= MAX_COMMAND_QUEUE_LENGTH) {
    return {
      ok: false,
      reason: `지령대열은 최대 ${MAX_COMMAND_QUEUE_LENGTH}개까지만 예약할 수 있습니다.`,
    };
  }
  const prev = draft[draft.length - 1];
  if (prev && isTerminalQueueCommand(prev.type)) {
    return {
      ok: false,
      reason: `[${SQUAD_QUEUE_COMMAND_SPECS[prev.type].label}]은 마지막 명령으로만 배치할 수 있어 뒤에 추가할 수 없습니다.`,
    };
  }
  if (nextCoord) {
    const isDuplicate = draft.some(
      (c) =>
        c.targetQ === nextCoord.targetQ &&
        c.targetR === nextCoord.targetR &&
        c.type === nextType
    );
    if (isDuplicate) {
      return {
        ok: false,
        reason: `같은 타일(${nextCoord.targetQ},${nextCoord.targetR})에 동일한 [${SQUAD_QUEUE_COMMAND_SPECS[nextType].label}] 명령은 중복 예약할 수 없습니다.`,
      };
    }
  }
  return { ok: true };
}

/** 19차 #15 단일 출처: 지령대열 개별 단계 체력 소모(guestDispatchMarch와 100% 동일 공식) */
export function calculateQueueStepStaminaCost(
  distanceTiles: number,
  commandType: SquadQueueCommandType
): number {
  const isNonCombat =
    commandType === "MOVE" ||
    commandType === "GARRISON" ||
    commandType === "MINE" ||
    commandType === "MOBILIZE";
  return Math.min(
    PLAYER_LOOP_NUMBERS.MAX_MARCH_STAMINA_COST,
    calculateLoopStaminaCost({
      distanceTiles: Math.max(1, Math.round(distanceTiles)),
      includeBattle: !isNonCombat,
    })
  );
}

export interface CommandQueueStepPreview {
  readonly stepIndex: number;
  readonly command: SquadQueueCommandItem;
  readonly originQ: number;
  readonly originR: number;
  readonly distanceTiles: number;
  readonly durationSec: number;
  readonly staminaCost: number;
  readonly estimatedArrivalAtMs: number;
}

export interface CommandQueuePlanPreview {
  readonly steps: ReadonlyArray<CommandQueueStepPreview>;
  readonly totalDurationSec: number;
  readonly totalStaminaCost: number;
}

/** 19차 #15 · #16: 지령대열 단계별 거리·시간·예상 도착 시각·체력 소모 및 전체 합계 단일 산출 */
export function estimateCommandQueuePlan(params: {
  readonly originQ: number;
  readonly originR: number;
  readonly commands: ReadonlyArray<SquadQueueCommandItem>;
  readonly speedMultiplier?: number;
  readonly nowMs?: number;
  readonly startStepIndex?: number;
  readonly activeStepEndsAtMs?: number | null;
}): CommandQueuePlanPreview {
  const speedMult = Math.max(1, params.speedMultiplier ?? 1);
  const baseNowMs = params.nowMs ?? Date.now();
  const startIdx = Math.max(0, params.startStepIndex ?? 0);
  let curQ = params.originQ;
  let curR = params.originR;
  let cursorMs = baseNowMs;
  let totalDurationSec = 0;
  let totalStaminaCost = 0;
  const steps: CommandQueueStepPreview[] = [];

  for (let i = 0; i < params.commands.length; i++) {
    const cmd = params.commands[i]!;
    const dist = Math.max(1, new HexCoord(curQ, curR).distanceTo(new HexCoord(cmd.targetQ, cmd.targetR)));
    const durationSec = calculateUnifiedMarchDurationSeconds({
      distanceTiles: dist,
      onRoad: Boolean(cmd.onRoad),
      speedMultiplier: speedMult,
    });
    const staminaCost = calculateQueueStepStaminaCost(dist, cmd.type);

    let estArrivalMs: number;
    if (i < startIdx) {
      estArrivalMs = baseNowMs;
    } else if (i === startIdx && params.activeStepEndsAtMs) {
      estArrivalMs = params.activeStepEndsAtMs;
      cursorMs = Math.max(baseNowMs, params.activeStepEndsAtMs);
    } else {
      cursorMs += Math.round(durationSec * 1000);
      estArrivalMs = cursorMs;
    }

    steps.push({
      stepIndex: i,
      command: cmd,
      originQ: curQ,
      originR: curR,
      distanceTiles: dist,
      durationSec,
      staminaCost,
      estimatedArrivalAtMs: estArrivalMs,
    });
    totalDurationSec = Math.round((totalDurationSec + durationSec) * 10) / 10;
    totalStaminaCost += staminaCost;
    curQ = cmd.targetQ;
    curR = cmd.targetR;
  }

  return { steps, totalDurationSec, totalStaminaCost };
}

/** E-14: 초안에서 특정 인덱스 명령 삭제 가능 여부 검사 (첫 번째 명령 삭제 불가!) */
export function validateRemoveQueueCommand(
  draft: ReadonlyArray<SquadQueueCommandItem>,
  index: number,
  isRunning: boolean
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (isRunning) {
    return {
      ok: false,
      reason: "실행 중인 지령대열은 편집할 수 없습니다. 다른 단독 명령을 내리면 기존 대열이 중단됩니다.",
    };
  }
  if (index <= 0) {
    return {
      ok: false,
      reason: "첫 번째 명령은 삭제할 수 없습니다 (2·3번째 명령만 삭제 가능).",
    };
  }
  if (index >= draft.length) {
    return { ok: false, reason: "존재하지 않는 명령 순번입니다." };
  }
  return { ok: true };
}

/** E-13: 전체 대열 순서 정합성 검증 (종결 명령이 마지막이 아니면 거부) */
export function validateCommandQueueSequence(
  commands: ReadonlyArray<SquadQueueCommandItem>
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (commands.length === 0) {
    return { ok: false, reason: "최소 1개 이상의 명령을 추가해야 대열을 실행할 수 있습니다." };
  }
  if (commands.length > MAX_COMMAND_QUEUE_LENGTH) {
    return { ok: false, reason: `지령대열은 최대 ${MAX_COMMAND_QUEUE_LENGTH}개까지만 예약할 수 있습니다.` };
  }
  for (let i = 0; i < commands.length - 1; i++) {
    const cmd = commands[i]!;
    if (isTerminalQueueCommand(cmd.type)) {
      return {
        ok: false,
        reason: `${i + 1}번째 명령 [${SQUAD_QUEUE_COMMAND_SPECS[cmd.type].label}]은 마지막 명령으로만 배치할 수 있습니다.`,
      };
    }
  }
  return { ok: true };
}

/** E-15: 다음 명령을 시작할 때 그것이 마지막 명령인지 판정 (마지막이면 대열 상태 즉시 종료, 명령은 계속 실행) */
export function isFinalQueueStep(
  commands: ReadonlyArray<SquadQueueCommandItem>,
  stepIndex: number
): boolean {
  return stepIndex >= commands.length - 1;
}

/** E-16: 도착 시 자동 징병 허용 여부 (대열 진행 중엔 금지, 마지막이 MOBILIZE일 때만 허용) */
export function shouldAutoRecruitOnQueueArrival(params: {
  readonly isQueueRunning: boolean;
  readonly completedCommandType: SquadQueueCommandType | null;
}): boolean {
  if (params.isQueueRunning) return false;
  return params.completedCommandType === "MOBILIZE";
}
