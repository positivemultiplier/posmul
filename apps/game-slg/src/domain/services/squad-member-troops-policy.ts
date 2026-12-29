import type { PlayerGeneralEntity, SquadEntity } from "../entities/game-models";
import { calculateSquadMaxTroopsBreakdown } from "./troop-capacity-policy";

/**
 * MOD-02: 장수별 개별 병력 배분 · 빠른 분배 · 퇴진 패널티(B안) · 5×3 부대 스왑 단일 출처(SSOT)
 *
 * 규칙:
 * 1. 각 장수는 (무장 Lv × 100 + 병영 Lv × 250) 한도 내에서 개별 병력을 보유한다.
 * 2. 부대 총병력(troopsCount)은 항상 commanderTroops + vice1Troops + vice2Troops 와 일치한다.
 * 3. 초보자 보호 기간(nowMs < newbieShieldUntilMs) 중에는 장수 퇴진/교체 시 예비병 100% 무료 반환.
 * 4. 초보자 보호 기간 이후 장수 퇴진/교체 시 해당 장수의 기존 병력은 예비병으로 반환되지 않으며,
 *    징병에 사용된 군량(식량 2/명)의 80%가 군량으로 반환된다.
 */
export const RECRUIT_FOOD_COST_PER_TROOP = 2;
export const RETIRE_FOOD_REFUND_RATIO = 0.8;

export interface MemberTroopsTuple {
  readonly commander: number;
  readonly vice1: number;
  readonly vice2: number;
}

export interface SquadMemberTroopChangeInput {
  readonly prevSlots: readonly [string | null, string | null, string | null];
  readonly nextSlots: readonly [string | null, string | null, string | null];
  readonly prevTroops: MemberTroopsTuple;
  readonly desiredTroops: MemberTroopsTuple;
  readonly nextCaps: MemberTroopsTuple;
  readonly currentReserve: number;
  readonly maxReserve: number;
  readonly isNewbiePeriod: boolean;
}

export interface SquadMemberTroopChangeResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly finalTroops: MemberTroopsTuple;
  readonly totalFinalTroops: number;
  readonly retiredTroopsLost: number;
  readonly foodRefund: number;
  readonly reserveDelta: number;
  readonly newReserve: number;
}

/** 초보자 보호 기간 활성 여부 판정 */
export function isNewbiePeriodActive(
  newbieShieldUntil: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!newbieShieldUntil) return false;
  const untilMs = Date.parse(newbieShieldUntil);
  return Number.isFinite(untilMs) && untilMs > nowMs;
}

/**
 * 기존 SquadEntity(또는 DB row)로부터 장수별 개별 병력 3-튜플을 결정론적으로 복원.
 * - 명시적 개별 병력이 있고 합계가 troopsCount와 일치하면 그대로 사용.
 * - 기존 데이터(개별 컬럼 null/undefined)는 각 슬롯 상한 비율대로 정확히 분배해 합계 === troopsCount 보장.
 */
export function resolveSquadMemberTroops(params: {
  readonly squad: Pick<
    SquadEntity,
    "commanderPgId" | "vice1PgId" | "vice2PgId" | "troopsCount" | "commanderTroops" | "vice1Troops" | "vice2Troops"
  >;
  readonly caps: MemberTroopsTuple;
}): MemberTroopsTuple {
  const { squad, caps } = params;
  const hasExplicit =
    typeof squad.commanderTroops === "number" &&
    typeof squad.vice1Troops === "number" &&
    typeof squad.vice2Troops === "number";

  if (hasExplicit) {
    const c = squad.commanderPgId ? Math.max(0, Math.min(caps.commander, Math.floor(squad.commanderTroops!))) : 0;
    const v1 = squad.vice1PgId ? Math.max(0, Math.min(caps.vice1, Math.floor(squad.vice1Troops!))) : 0;
    const v2 = squad.vice2PgId ? Math.max(0, Math.min(caps.vice2, Math.floor(squad.vice2Troops!))) : 0;
    if (c + v1 + v2 === Math.max(0, Math.floor(squad.troopsCount))) {
      return { commander: c, vice1: v1, vice2: v2 };
    }
  }

  return distributeTotalTroopsByCaps(squad.troopsCount, {
    commander: squad.commanderPgId ? caps.commander : 0,
    vice1: squad.vice1PgId ? caps.vice1 : 0,
    vice2: squad.vice2PgId ? caps.vice2 : 0,
  });
}

/** 총병력을 슬롯별 상한(caps)에 비례해 정확히 합계가 일치하도록 분배 */
export function distributeTotalTroopsByCaps(
  totalTroops: number,
  caps: MemberTroopsTuple
): MemberTroopsTuple {
  const capArr = [
    Math.max(0, Math.floor(caps.commander)),
    Math.max(0, Math.floor(caps.vice1)),
    Math.max(0, Math.floor(caps.vice2)),
  ];
  const totalCap = capArr[0]! + capArr[1]! + capArr[2]!;
  const safeTotal = Math.max(0, Math.min(totalCap, Math.floor(totalTroops || 0)));
  if (safeTotal <= 0 || totalCap <= 0) {
    return { commander: 0, vice1: 0, vice2: 0 };
  }

  const out = [0, 0, 0];
  let remaining = safeTotal;
  for (let i = 0; i < 3; i++) {
    const share = Math.min(capArr[i]!, Math.floor((safeTotal * capArr[i]!) / totalCap));
    out[i] = share;
    remaining -= share;
  }
  for (let i = 0; i < 3 && remaining > 0; i++) {
    const room = capArr[i]! - out[i]!;
    if (room > 0) {
      const add = Math.min(room, remaining);
      out[i]! += add;
      remaining -= add;
    }
  }
  return { commander: out[0]!, vice1: out[1]!, vice2: out[2]! };
}

/**
 * [빠른 분배] 1클릭 계산:
 * 현재 배치된 3명 장수의 부족 병력을 보유 예비병 한도 내에서 균등/최대 만충으로 채운다.
 */
export function planQuickDistributeTroops(params: {
  readonly currentTroops: MemberTroopsTuple;
  readonly caps: MemberTroopsTuple;
  readonly availableReserve: number;
}): {
  readonly nextTroops: MemberTroopsTuple;
  readonly addedTotal: number;
  readonly remainingReserve: number;
} {
  const cur = [
    Math.max(0, Math.min(params.caps.commander, Math.floor(params.currentTroops.commander))),
    Math.max(0, Math.min(params.caps.vice1, Math.floor(params.currentTroops.vice1))),
    Math.max(0, Math.min(params.caps.vice2, Math.floor(params.currentTroops.vice2))),
  ];
  const caps = [
    Math.max(0, Math.floor(params.caps.commander)),
    Math.max(0, Math.floor(params.caps.vice1)),
    Math.max(0, Math.floor(params.caps.vice2)),
  ];
  const deficits = [
    Math.max(0, caps[0]! - cur[0]!),
    Math.max(0, caps[1]! - cur[1]!),
    Math.max(0, caps[2]! - cur[2]!),
  ];
  const totalDeficit = deficits[0]! + deficits[1]! + deficits[2]!;
  let pool = Math.max(0, Math.floor(params.availableReserve));
  if (totalDeficit <= 0 || pool <= 0) {
    return {
      nextTroops: { commander: cur[0]!, vice1: cur[1]!, vice2: cur[2]! },
      addedTotal: 0,
      remainingReserve: pool,
    };
  }

  const alloc = [cur[0]!, cur[1]!, cur[2]!];
  const toDistribute = Math.min(pool, totalDeficit);
  let remaining = toDistribute;

  // 부족 비율대로 균등 배분 후 잔여 1~2명 순서대로 채움
  for (let i = 0; i < 3; i++) {
    if (deficits[i]! <= 0) continue;
    const add = Math.min(deficits[i]!, Math.floor((toDistribute * deficits[i]!) / totalDeficit));
    alloc[i]! += add;
    remaining -= add;
  }
  for (let i = 0; i < 3 && remaining > 0; i++) {
    const room = caps[i]! - alloc[i]!;
    if (room > 0) {
      const add = Math.min(room, remaining);
      alloc[i]! += add;
      remaining -= add;
    }
  }

  const addedTotal = alloc[0]! - cur[0]! + (alloc[1]! - cur[1]!) + (alloc[2]! - cur[2]!);
  pool -= addedTotal;

  return {
    nextTroops: { commander: alloc[0]!, vice1: alloc[1]!, vice2: alloc[2]! },
    addedTotal,
    remainingReserve: pool,
  };
}

/**
 * 부대 편성 저장 시 장수별 개별 병력 증감 및 퇴진 패널티(B안) 서버 권위 계산기
 *
 * - 같은 부대 내 슬롯 위치만 바뀐 장수(예: 주장↔부장 스왑)는 퇴진으로 간주하지 않는다!
 * - 부대에서 완전히 빠진 장수(prevSlots에는 있었으나 nextSlots에는 없음)의 기존 병력만 퇴진 대상으로 판정한다.
 *   - 초보자 기간 중: 퇴진 병력 100% 예비병 반환.
 *   - 초보자 기간 이후: 퇴진 병력은 예비병 미반환 + 징병 군량(식량 2/명)의 80% 반환.
 */
export function evaluateSquadMemberTroopChange(
  input: SquadMemberTroopChangeInput
): SquadMemberTroopChangeResult {
  const prevTroopArr = [
    Math.max(0, Math.floor(input.prevTroops.commander)),
    Math.max(0, Math.floor(input.prevTroops.vice1)),
    Math.max(0, Math.floor(input.prevTroops.vice2)),
  ];
  const desiredArr = [
    input.nextSlots[0] ? Math.max(0, Math.min(input.nextCaps.commander, Math.floor(input.desiredTroops.commander))) : 0,
    input.nextSlots[1] ? Math.max(0, Math.min(input.nextCaps.vice1, Math.floor(input.desiredTroops.vice1))) : 0,
    input.nextSlots[2] ? Math.max(0, Math.min(input.nextCaps.vice2, Math.floor(input.desiredTroops.vice2))) : 0,
  ];

  // 기존 부대 장수별 보유 병력 맵 (부대 내 위치 이동 시 퇴진 오판 방지)
  const prevByGeneral = new Map<string, number>();
  for (let i = 0; i < 3; i++) {
    const pgId = input.prevSlots[i];
    if (pgId) prevByGeneral.set(pgId, prevTroopArr[i]!);
  }

  const nextGeneralSet = new Set(
    input.nextSlots.filter((id): id is string => Boolean(id))
  );

  let retiredTroopsLost = 0;
  let foodRefund = 0;
  let reserveRefundFromRetire = 0;

  for (const [pgId, carriedTroops] of prevByGeneral.entries()) {
    if (!nextGeneralSet.has(pgId) && carriedTroops > 0) {
      if (input.isNewbiePeriod) {
        reserveRefundFromRetire += carriedTroops;
      } else {
        retiredTroopsLost += carriedTroops;
        foodRefund += Math.floor(carriedTroops * RECRUIT_FOOD_COST_PER_TROOP * RETIRE_FOOD_REFUND_RATIO);
      }
    }
  }

  // 부대에 남아있거나 새로 들어온 장수들의 순수 병력 증감(delta)
  let netNeededFromReserve = 0;
  for (let i = 0; i < 3; i++) {
    const pgId = input.nextSlots[i];
    if (!pgId) continue;
    const prevCarried = prevByGeneral.get(pgId) ?? 0;
    netNeededFromReserve += desiredArr[i]! - prevCarried;
  }

  // 예비병 순변화: 양수면 예비병 소모, 음수면 예비병 반환
  const reserveDelta = netNeededFromReserve - reserveRefundFromRetire;
  const currentReserve = Math.max(0, Math.floor(input.currentReserve));
  const maxReserve = Math.max(currentReserve, Math.floor(input.maxReserve));

  if (reserveDelta > currentReserve) {
    return {
      ok: false,
      error: `예비병이 부족합니다. (필요: ${reserveDelta.toLocaleString()}명 / 보유: ${currentReserve.toLocaleString()}명)`,
      finalTroops: { commander: prevTroopArr[0]!, vice1: prevTroopArr[1]!, vice2: prevTroopArr[2]! },
      totalFinalTroops: prevTroopArr[0]! + prevTroopArr[1]! + prevTroopArr[2]!,
      retiredTroopsLost: 0,
      foodRefund: 0,
      reserveDelta: 0,
      newReserve: currentReserve,
    };
  }

  const newReserve = Math.max(0, Math.min(maxReserve, currentReserve - reserveDelta));
  const finalTroops: MemberTroopsTuple = {
    commander: desiredArr[0]!,
    vice1: desiredArr[1]!,
    vice2: desiredArr[2]!,
  };

  return {
    ok: true,
    finalTroops,
    totalFinalTroops: finalTroops.commander + finalTroops.vice1 + finalTroops.vice2,
    retiredTroopsLost,
    foodRefund,
    reserveDelta,
    newReserve,
  };
}

export interface CrossSquadSwapTarget {
  readonly squadId: string;
  readonly slotIndex: 0 | 1 | 2;
}

export interface CrossSquadSwapMutation {
  readonly squadId: string;
  readonly troopType: SquadEntity["troopType"];
  readonly formation: SquadEntity["formation"];
  readonly commanderPgId: string | null;
  readonly vice1PgId: string | null;
  readonly vice2PgId: string | null;
  readonly commanderTroops: number;
  readonly vice1Troops: number;
  readonly vice2Troops: number;
  readonly assignTroops: number;
}

export interface CrossSquadSwapPlan {
  readonly ok: boolean;
  readonly error?: string;
  readonly isCrossSquad: boolean;
  readonly mutations: ReadonlyArray<CrossSquadSwapMutation>;
}

/**
 * [전체보기] 5×3 부대 일괄 스왑 보드 순수 계획기
 * - 같은 부대 내 슬롯 스왑: 장수와 개별 병력이 함께 자리 이동 (1건 저장, 퇴진 패널티 0)
 * - 다른 부대 간 스왑: 행군 중 부대 차단, 각 부대 병력 상한 재클램프 후 2건 순차 저장 계획 생성
 */
export function planCrossSquadGeneralSwap(params: {
  readonly squads: ReadonlyArray<SquadEntity>;
  readonly generalsById: ReadonlyMap<string, Pick<PlayerGeneralEntity, "id" | "level">>;
  readonly barracksLevel: number;
  readonly from: CrossSquadSwapTarget;
  readonly to: CrossSquadSwapTarget;
}): CrossSquadSwapPlan {
  const { squads, generalsById, barracksLevel, from, to } = params;
  if (from.squadId === to.squadId && from.slotIndex === to.slotIndex) {
    return { ok: false, error: "동일한 슬롯입니다.", isCrossSquad: false, mutations: [] };
  }

  const sqA = squads.find((s) => s.id === from.squadId);
  const sqB = squads.find((s) => s.id === to.squadId);
  if (!sqA || !sqB) {
    return { ok: false, error: "대상 부대를 찾을 수 없습니다.", isCrossSquad: false, mutations: [] };
  }
  if (sqA.status !== "IDLE" || sqB.status !== "IDLE") {
    return {
      ok: false,
      error: "출정 중이거나 주둔 중인 부대의 장수는 변경할 수 없습니다.",
      isCrossSquad: sqA.id !== sqB.id,
      mutations: [],
    };
  }

  const getSlots = (sq: SquadEntity): [string | null, string | null, string | null] => [
    sq.commanderPgId ?? null,
    sq.vice1PgId ?? null,
    sq.vice2PgId ?? null,
  ];
  const getCaps = (slots: readonly [string | null, string | null, string | null]): MemberTroopsTuple => {
    const bd = calculateSquadMaxTroopsBreakdown({
      commanderPgId: slots[0],
      vice1PgId: slots[1],
      vice2PgId: slots[2],
      generalsById,
      barracksLevel,
    });
    return { commander: bd.commanderMax, vice1: bd.vice1Max, vice2: bd.vice2Max };
  };

  if (sqA.id === sqB.id) {
    const slots = getSlots(sqA);
    const caps = getCaps(slots);
    const mt = resolveSquadMemberTroops({ squad: sqA, caps });
    const troopsArr: [number, number, number] = [mt.commander, mt.vice1, mt.vice2];

    const tmpId = slots[from.slotIndex];
    slots[from.slotIndex] = slots[to.slotIndex];
    slots[to.slotIndex] = tmpId;

    const tmpTroop = troopsArr[from.slotIndex]!;
    troopsArr[from.slotIndex] = troopsArr[to.slotIndex]!;
    troopsArr[to.slotIndex] = tmpTroop;

    const total = troopsArr[0] + troopsArr[1] + troopsArr[2];
    return {
      ok: true,
      isCrossSquad: false,
      mutations: [
        {
          squadId: sqA.id,
          troopType: sqA.troopType,
          formation: sqA.formation,
          commanderPgId: slots[0],
          vice1PgId: slots[1],
          vice2PgId: slots[2],
          commanderTroops: troopsArr[0],
          vice1Troops: troopsArr[1],
          vice2Troops: troopsArr[2],
          assignTroops: total,
        },
      ],
    };
  }

  // 서로 다른 부대 간 스왑
  const slotsA = getSlots(sqA);
  const slotsB = getSlots(sqB);
  const mtA = resolveSquadMemberTroops({ squad: sqA, caps: getCaps(slotsA) });
  const mtB = resolveSquadMemberTroops({ squad: sqB, caps: getCaps(slotsB) });
  const troopsA: [number, number, number] = [mtA.commander, mtA.vice1, mtA.vice2];
  const troopsB: [number, number, number] = [mtB.commander, mtB.vice1, mtB.vice2];

  const pgA = slotsA[from.slotIndex];
  const pgB = slotsB[to.slotIndex];
  if (!pgA && !pgB) {
    return { ok: false, error: "빈 슬롯끼리는 교환할 수 없습니다.", isCrossSquad: true, mutations: [] };
  }

  slotsA[from.slotIndex] = pgB;
  slotsB[to.slotIndex] = pgA;

  // 교환된 슬롯의 새 병력 상한에 맞춰 기존 병력 유지/클램프 (빈 슬롯이면 0)
  const newCapsA = getCaps(slotsA);
  const newCapsB = getCaps(slotsB);
  const capsArrA = [newCapsA.commander, newCapsA.vice1, newCapsA.vice2];
  const capsArrB = [newCapsB.commander, newCapsB.vice1, newCapsB.vice2];

  troopsA[from.slotIndex] = pgB ? Math.min(capsArrA[from.slotIndex]!, troopsB[to.slotIndex]!) : 0;
  troopsB[to.slotIndex] = pgA ? Math.min(capsArrB[to.slotIndex]!, troopsA[from.slotIndex]!) : 0;

  return {
    ok: true,
    isCrossSquad: true,
    mutations: [
      {
        squadId: sqA.id,
        troopType: sqA.troopType,
        formation: sqA.formation,
        commanderPgId: slotsA[0],
        vice1PgId: slotsA[1],
        vice2PgId: slotsA[2],
        commanderTroops: troopsA[0],
        vice1Troops: troopsA[1],
        vice2Troops: troopsA[2],
        assignTroops: troopsA[0] + troopsA[1] + troopsA[2],
      },
      {
        squadId: sqB.id,
        troopType: sqB.troopType,
        formation: sqB.formation,
        commanderPgId: slotsB[0],
        vice1PgId: slotsB[1],
        vice2PgId: slotsB[2],
        commanderTroops: troopsB[0],
        vice1Troops: troopsB[1],
        vice2Troops: troopsB[2],
        assignTroops: troopsB[0] + troopsB[1] + troopsB[2],
      },
    ],
  };
}
