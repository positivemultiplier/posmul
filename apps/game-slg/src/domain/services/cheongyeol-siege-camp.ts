/**
 * 《삼국지: 천하결전 (三国：谋定天下)》 공성 주둔지 (攻城大营) & 동맹 주둔지 (同盟营帐) 도메인 엔진
 *
 * 유튜브·공략 기반 원작 핵심 메커니즘 충실 구현:
 * 1. 4성문 공성 대영 지기 (동/서/남/북문 외곽) 점령 -> 정철·목재 소모하여 [공성 주둔지(공성 대영)] 건설
 * 2. 예약 공성 선전포고 (카운트다운 설정, 취소 시 5분 재선언 쿨다운)
 * 3. 위탁 집결 2-역할 분리:
 *    - [주력 공견대 (ASSAULT_MAIN)]: 주둔 수비군 + 성방 수비군(동탁군) 우선 격파
 *    - [공성 철거대 (SIEGE_DEMOLITION)]: 수비군 소멸 후 성문 내구도 집중 파괴
 * 4. 예약 카운트다운 종료 시 위탁된 모든 연맹 부대 반자동 일제 출진 -> 4성문 중 1문 함락 시 성지 점령 & 성지 공건 활성화
 * 5. [동맹 주둔지 (ALLIANCE_FORWARD_CAMP)]: 전선 관문 인근 건설 -> 연맹원 2배속 신속 조달, 사기 회복, 보급선 반경 연장
 */

export type GateDirection = "NORTH" | "SOUTH" | "WEST" | "EAST";
export type SiegeRallyRole = "ASSAULT_MAIN" | "SIEGE_DEMOLITION";
export type SiegeCampPhase = "FOUNDATION_NEUTRAL" | "CAMP_BUILT" | "DECLARED_COUNTDOWN" | "SIEGE_ACTIVE" | "CAPTURED";
export type FactionSide = "BLUE" | "RED";

export interface DelegatedSiegeSquad {
  readonly squadId: string;
  readonly playerId: string;
  readonly commanderName: string;
  readonly role: SiegeRallyRole;
  readonly power: number;
  readonly siegeValue: number;
  readonly troops: number;
}

export interface CityGateSiegeState {
  readonly direction: GateDirection;
  readonly label: string;
  readonly gx: number;
  readonly gz: number;
  readonly foundationGx: number;
  readonly foundationGz: number;
  readonly maxDurability: number;
  readonly currentDurability: number;
  readonly defenderGarrisonTroops: number;
  readonly wallDefenseTroops: number;
}

export interface SiegeCampEntity {
  readonly id: string;
  readonly cityId: string;
  readonly cityName: string;
  readonly gateDirection: GateDirection;
  readonly gx: number;
  readonly gz: number;
  readonly ownerSide: FactionSide | null;
  readonly phase: SiegeCampPhase;
  readonly declaredAtTick: number | null;
  readonly launchTick: number | null;
  readonly cancelCooldownUntilTick: number;
  readonly maxSquadSlots: number;
  readonly delegatedSquads: ReadonlyArray<DelegatedSiegeSquad>;
  readonly ironCostPaid: number;
  readonly coBuildActive: boolean;
}

export interface AllianceForwardCampEntity {
  readonly id: string;
  readonly allianceSide: FactionSide;
  readonly name: string;
  readonly gx: number;
  readonly gz: number;
  readonly maxGarrisonSlots: number;
  readonly garrisonedSquadIds: ReadonlyArray<string>;
  readonly supplyRadiusBonus: number;
  readonly transferSpeedMultiplier: number;
  readonly moraleRecoveryPerTick: number;
  readonly durability: number;
  readonly maxDurability: number;
}

export interface SiegeWaveResolution {
  readonly camp: SiegeCampEntity;
  readonly gate: CityGateSiegeState;
  readonly defendersKilled: number;
  readonly wallDamageDealt: number;
  readonly attackerTroopLoss: number;
  readonly gateBreached: boolean;
  readonly summary: string;
}

export const SIEGE_CAMP_IRON_COST = 4000;
export const SIEGE_CANCEL_COOLDOWN_TICKS = 5;
export const ALLIANCE_CAMP_DEFAULT_SLOTS = 12;
export const ALLIANCE_CAMP_TRANSFER_SPEED_MULT = 2.0;

const GATE_DIR_OFFSETS: ReadonlyArray<{
  readonly direction: GateDirection;
  readonly label: string;
  readonly gateDx: number;
  readonly gateDz: number;
  readonly campDx: number;
  readonly campDz: number;
}> = [
  { direction: "NORTH", label: "북문", gateDx: 0, gateDz: -3, campDx: 0, campDz: -5 },
  { direction: "SOUTH", label: "남문", gateDx: 0, gateDz: 3, campDx: 0, campDz: 5 },
  { direction: "WEST", label: "서문", gateDx: -3, gateDz: 0, campDx: -5, campDz: 0 },
  { direction: "EAST", label: "동문", gateDx: 3, gateDz: 0, campDx: 5, campDz: 0 },
];

export function createFourGateCitySiege(
  cityGx: number,
  cityGz: number,
  tier: "COUNTY" | "PREFECTURE" | "CAPITAL" | "LUOYANG"
): ReadonlyArray<CityGateSiegeState> {
  const maxDurability =
    tier === "LUOYANG" ? 12000 : tier === "CAPITAL" ? 7200 : tier === "PREFECTURE" ? 4800 : 2800;
  const defenderGarrisonTroops =
    tier === "LUOYANG" ? 36000 : tier === "CAPITAL" ? 22000 : tier === "PREFECTURE" ? 14000 : 8000;
  const wallDefenseTroops =
    tier === "LUOYANG" ? 18000 : tier === "CAPITAL" ? 11000 : tier === "PREFECTURE" ? 7000 : 4000;

  return GATE_DIR_OFFSETS.map((o) => ({
    direction: o.direction,
    label: o.label,
    gx: cityGx + o.gateDx,
    gz: cityGz + o.gateDz,
    foundationGx: cityGx + o.campDx,
    foundationGz: cityGz + o.campDz,
    maxDurability,
    currentDurability: maxDurability,
    defenderGarrisonTroops,
    wallDefenseTroops,
  }));
}

export function resolveSiegeCampIronCost(ironDiscountPct = 0): number {
  const clamped = Math.max(0, Math.min(80, ironDiscountPct));
  return Math.max(1, Math.round(SIEGE_CAMP_IRON_COST * (1 - clamped / 100)));
}

export function buildSiegeCampOnFoundation(params: {
  readonly cityId: string;
  readonly cityName: string;
  readonly gate: CityGateSiegeState;
  readonly ownerSide: FactionSide;
  readonly availableIron: number;
  readonly maxSquadSlots?: number;
  readonly ironDiscountPct?: number;
}): { readonly ok: boolean; readonly camp?: SiegeCampEntity; readonly reason?: string } {
  const effectiveIronCost = resolveSiegeCampIronCost(params.ironDiscountPct ?? 0);
  if (params.availableIron < effectiveIronCost) {
    return {
      ok: false,
      reason: `정철 부족 (필요 ${effectiveIronCost}, 보유 ${params.availableIron})`,
    };
  }
  return {
    ok: true,
    camp: {
      id: `siege-camp-${params.cityId}-${params.gate.direction}`,
      cityId: params.cityId,
      cityName: params.cityName,
      gateDirection: params.gate.direction,
      gx: params.gate.foundationGx,
      gz: params.gate.foundationGz,
      ownerSide: params.ownerSide,
      phase: "CAMP_BUILT",
      declaredAtTick: null,
      launchTick: null,
      cancelCooldownUntilTick: 0,
      maxSquadSlots: params.maxSquadSlots ?? 30,
      delegatedSquads: [],
      ironCostPaid: effectiveIronCost,
      coBuildActive: false,
    },
  };
}

export function declareScheduledSiege(
  camp: SiegeCampEntity,
  currentTick: number,
  countdownTicks: number
): { readonly ok: boolean; readonly camp: SiegeCampEntity; readonly reason?: string } {
  if (camp.phase !== "CAMP_BUILT") {
    return { ok: false, camp, reason: "공성 주둔지 건설 완료 상태에서만 선전포고 가능" };
  }
  if (currentTick < camp.cancelCooldownUntilTick) {
    return {
      ok: false,
      camp,
      reason: `재선전포고 쿨다운 중 (${camp.cancelCooldownUntilTick - currentTick}틱 남음)`,
    };
  }
  const safeCountdown = Math.max(1, Math.min(24, Math.round(countdownTicks)));
  return {
    ok: true,
    camp: {
      ...camp,
      phase: "DECLARED_COUNTDOWN",
      declaredAtTick: currentTick,
      launchTick: currentTick + safeCountdown,
    },
  };
}

export function cancelScheduledSiege(
  camp: SiegeCampEntity,
  currentTick: number
): SiegeCampEntity {
  return {
    ...camp,
    phase: "CAMP_BUILT",
    declaredAtTick: null,
    launchTick: null,
    cancelCooldownUntilTick: currentTick + SIEGE_CANCEL_COOLDOWN_TICKS,
    delegatedSquads: [],
  };
}

export function delegateSquadToSiegeCamp(
  camp: SiegeCampEntity,
  squad: DelegatedSiegeSquad
): { readonly ok: boolean; readonly camp: SiegeCampEntity; readonly reason?: string } {
  if (camp.phase !== "DECLARED_COUNTDOWN" && camp.phase !== "SIEGE_ACTIVE") {
    return { ok: false, camp, reason: "선전포고 이후에만 공성 주둔지에 위탁 집결 가능" };
  }
  if (camp.delegatedSquads.length >= camp.maxSquadSlots) {
    return { ok: false, camp, reason: "공성 주둔지 최대 집결 슬롯 초과" };
  }
  if (camp.delegatedSquads.some((s) => s.squadId === squad.squadId)) {
    return { ok: false, camp, reason: "이미 공성 주둔지에 위탁된 부대" };
  }
  return {
    ok: true,
    camp: {
      ...camp,
      delegatedSquads: [...camp.delegatedSquads, squad],
    },
  };
}

export function undelegateSquadFromSiegeCamp(
  camp: SiegeCampEntity,
  squadId: string
): { readonly ok: boolean; readonly camp: SiegeCampEntity; readonly reason?: string } {
  if (camp.phase === "CAPTURED") {
    return { ok: false, camp, reason: "이미 함락된 성문에서는 위탁을 철회할 수 없음" };
  }
  if (!camp.delegatedSquads.some((s) => s.squadId === squadId)) {
    return { ok: false, camp, reason: "위탁되지 않은 부대" };
  }
  return {
    ok: true,
    camp: {
      ...camp,
      delegatedSquads: camp.delegatedSquads.filter((s) => s.squadId !== squadId),
    },
  };
}

/**
 * 예약 공성 카운트다운 종료 후 반자동 공성 웨이브 결산:
 * 1) 주력 공견대(ASSAULT_MAIN)가 주둔 수비군 -> 성방 수비군 순서로 격파
 * 2) 수비군이 모두 소멸되면 공성 철거대(SIEGE_DEMOLITION)가 성문 내구도를 집중 타격
 * 3) 4성문 중 1문이라도 내구도 0 도달 시 성지 점령 및 성지 공건 활성화!
 */
export function resolveAutoSiegeWave(
  camp: SiegeCampEntity,
  gate: CityGateSiegeState,
  currentTick: number,
  options?: { readonly siegeDamageBonusPct?: number }
): SiegeWaveResolution {
  if (camp.launchTick !== null && currentTick < camp.launchTick) {
    return {
      camp,
      gate,
      defendersKilled: 0,
      wallDamageDealt: 0,
      attackerTroopLoss: 0,
      gateBreached: false,
      summary: `예약 공성 대기 중 (${camp.launchTick - currentTick}틱 후 자동 출진)`,
    };
  }
  if (camp.delegatedSquads.length === 0) {
    return {
      camp,
      gate,
      defendersKilled: 0,
      wallDamageDealt: 0,
      attackerTroopLoss: 0,
      gateBreached: false,
      summary: "위탁된 공성 부대가 없어 출진하지 못했습니다.",
    };
  }

  const assaultSquads = camp.delegatedSquads.filter((s) => s.role === "ASSAULT_MAIN");
  const demoSquads = camp.delegatedSquads.filter((s) => s.role === "SIEGE_DEMOLITION");

  const assaultPower = assaultSquads.reduce((acc, s) => acc + Math.max(0, s.power), 0);
  const demoSiege = demoSquads.reduce((acc, s) => acc + Math.max(0, s.siegeValue), 0);
  const residualAssaultSiege = assaultSquads.reduce((acc, s) => acc + Math.max(0, s.siegeValue * 0.35), 0);

  let nextGarrison = gate.defenderGarrisonTroops;
  let nextWallDef = gate.wallDefenseTroops;
  let defendersKilled = 0;

  if (nextGarrison + nextWallDef > 0 && assaultPower > 0) {
    const rawKill = Math.round(assaultPower * 0.42);
    const killGarrison = Math.min(nextGarrison, rawKill);
    nextGarrison -= killGarrison;
    const remKill = Math.max(0, rawKill - killGarrison);
    const killWall = Math.min(nextWallDef, remKill);
    nextWallDef -= killWall;
    defendersKilled = killGarrison + killWall;
  }

  let wallDamageDealt = 0;
  let nextDurability = gate.currentDurability;
  const siegeDamageMult = 1 + Math.max(0, options?.siegeDamageBonusPct ?? 0) / 100;
  if (nextGarrison + nextWallDef === 0) {
    wallDamageDealt = Math.round((demoSiege + residualAssaultSiege) * siegeDamageMult);
    nextDurability = Math.max(0, nextDurability - wallDamageDealt);
  }

  const attackerTroopLoss = Math.round(defendersKilled * 0.28 + wallDamageDealt * 0.08);
  const gateBreached = nextDurability <= 0;

  const nextCamp: SiegeCampEntity = {
    ...camp,
    phase: gateBreached ? "CAPTURED" : "SIEGE_ACTIVE",
    coBuildActive: gateBreached,
  };
  const nextGate: CityGateSiegeState = {
    ...gate,
    defenderGarrisonTroops: nextGarrison,
    wallDefenseTroops: nextWallDef,
    currentDurability: nextDurability,
  };

  return {
    camp: nextCamp,
    gate: nextGate,
    defendersKilled,
    wallDamageDealt,
    attackerTroopLoss,
    gateBreached,
    summary: gateBreached
      ? `${camp.cityName} ${gate.label} 함락! 성지 공건 활성화`
      : nextGarrison + nextWallDef > 0
        ? `${gate.label} 주력 교전: 수비군 ${defendersKilled.toLocaleString()} 격파 (잔여 ${(nextGarrison + nextWallDef).toLocaleString()})`
        : `${gate.label} 성문 철거: 내구도 -${wallDamageDealt.toLocaleString()} (잔여 ${nextDurability.toLocaleString()})`,
  };
}

export function createAllianceForwardCamp(params: {
  readonly id: string;
  readonly allianceSide: FactionSide;
  readonly name: string;
  readonly gx: number;
  readonly gz: number;
}): AllianceForwardCampEntity {
  return {
    id: params.id,
    allianceSide: params.allianceSide,
    name: params.name,
    gx: params.gx,
    gz: params.gz,
    maxGarrisonSlots: ALLIANCE_CAMP_DEFAULT_SLOTS,
    garrisonedSquadIds: [],
    supplyRadiusBonus: 8,
    transferSpeedMultiplier: ALLIANCE_CAMP_TRANSFER_SPEED_MULT,
    moraleRecoveryPerTick: 6,
    durability: 2400,
    maxDurability: 2400,
  };
}

export function transferSquadToAllianceCamp(
  camp: AllianceForwardCampEntity,
  squadId: string
): { readonly ok: boolean; readonly camp: AllianceForwardCampEntity; readonly reason?: string } {
  if (camp.garrisonedSquadIds.includes(squadId)) {
    return { ok: true, camp };
  }
  if (camp.garrisonedSquadIds.length >= camp.maxGarrisonSlots) {
    return { ok: false, camp, reason: "동맹 주둔지 최대 주둔 슬롯 초과" };
  }
  return {
    ok: true,
    camp: {
      ...camp,
      garrisonedSquadIds: [...camp.garrisonedSquadIds, squadId],
    },
  };
}
