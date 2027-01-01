/**
 * MOD-19: 《삼국지: 천하결전》 공식 사창점병(1~10장) · 군략대(전략 카드 6종 쿨타임) · 연의(역사 사건 4종) 실서버 DB 영속화 SSOT
 * - 100% 결정론적 순수 TypeScript
 */

import {
  OFFICIAL_ROMANCE_EVENTS,
  OFFICIAL_STRATEGY_BOARD_CARDS,
  type RomanceEventSpec,
  type StrategyBoardCardSpec,
} from "./cheongyeol-battle-drill-and-strategy";

export interface PlayerDrillStrategyRomanceState {
  readonly clearedChapters: ReadonlyArray<number>;
  readonly activeStrategyCardId: string | null;
  readonly strategyCooldownUntilById: Readonly<Record<string, number>>;
  readonly claimedRomanceIds: ReadonlyArray<string>;
}

export function hydrateDrillStrategyRomanceState(raw: unknown): PlayerDrillStrategyRomanceState {
  if (!raw || typeof raw !== "object") {
    return {
      clearedChapters: [],
      activeStrategyCardId: null,
      strategyCooldownUntilById: {},
      claimedRomanceIds: [],
    };
  }
  const r = raw as Record<string, unknown>;
  const clearedChapters = Array.isArray(r.clearedChapters)
    ? Array.from(
        new Set(
          r.clearedChapters
            .map((v) => Number(v))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 10)
        )
      ).sort((a, b) => a - b)
    : [];
  const claimedRomanceIds = Array.isArray(r.claimedRomanceIds)
    ? Array.from(new Set(r.claimedRomanceIds.filter((v): v is string => typeof v === "string")))
    : [];
  const cooldownRaw =
    r.strategyCooldownUntilById && typeof r.strategyCooldownUntilById === "object"
      ? (r.strategyCooldownUntilById as Record<string, unknown>)
      : {};
  const strategyCooldownUntilById: Record<string, number> = {};
  for (const [k, v] of Object.entries(cooldownRaw)) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) strategyCooldownUntilById[k] = Math.round(n);
  }
  return {
    clearedChapters,
    activeStrategyCardId:
      typeof r.activeStrategyCardId === "string" ? r.activeStrategyCardId : null,
    strategyCooldownUntilById,
    claimedRomanceIds,
  };
}

export function evaluateActivateStrategyCard(params: {
  readonly state: PlayerDrillStrategyRomanceState;
  readonly cardId: string;
  readonly nowMs: number;
}):
  | {
      readonly ok: true;
      readonly card: StrategyBoardCardSpec;
      readonly nextState: PlayerDrillStrategyRomanceState;
      readonly cooldownUntilMs: number;
    }
  | { readonly ok: false; readonly reason: string } {
  const card = OFFICIAL_STRATEGY_BOARD_CARDS.find((c) => c.id === params.cardId);
  if (!card) return { ok: false, reason: "존재하지 않는 군략대 전략 카드입니다." };
  const cdUntil = params.state.strategyCooldownUntilById[card.id] ?? 0;
  if (cdUntil > params.nowMs) {
    const remHours = Math.ceil((cdUntil - params.nowMs) / (60 * 60 * 1000));
    return {
      ok: false,
      reason: `[${card.name}] 쿨타임 진행 중입니다 (약 ${remHours}시간 남음).`,
    };
  }
  const cooldownUntilMs = params.nowMs + card.cooldownHours * 60 * 60 * 1000;
  return {
    ok: true,
    card,
    cooldownUntilMs,
    nextState: {
      ...params.state,
      activeStrategyCardId: card.id,
      strategyCooldownUntilById: {
        ...params.state.strategyCooldownUntilById,
        [card.id]: cooldownUntilMs,
      },
    },
  };
}

export function evaluateClaimRomanceEvent(params: {
  readonly state: PlayerDrillStrategyRomanceState;
  readonly eventId: string;
}):
  | {
      readonly ok: true;
      readonly event: RomanceEventSpec;
      readonly nextState: PlayerDrillStrategyRomanceState;
    }
  | { readonly ok: false; readonly reason: string } {
  const event = OFFICIAL_ROMANCE_EVENTS.find((e) => e.id === params.eventId);
  if (!event) return { ok: false, reason: "존재하지 않는 연의 역사 사건입니다." };
  if (params.state.claimedRomanceIds.includes(event.id)) {
    return { ok: false, reason: `[${event.title}] 보상은 이미 수령했습니다.` };
  }
  return {
    ok: true,
    event,
    nextState: {
      ...params.state,
      claimedRomanceIds: [...params.state.claimedRomanceIds, event.id],
    },
  };
}
