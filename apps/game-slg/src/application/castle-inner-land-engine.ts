import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type {
  BattleOutcome,
  BattleReportEntity,
  PlayerEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import {
  computeInnerLandTotalHourlyRates,
  getInnerLandGarrisonSpec,
  getInnerLandHourlyProduction,
  getInnerLandPlotSpec,
  getInnerLandTuntianReward,
  INNER_LAND_CONVERT_GOLD_COST,
  INNER_LAND_RESOURCE_META,
  MAX_ACCUMULATED_INNER_LAND_TUNTIAN,
  MAX_DAILY_INNER_LAND_TUNTIAN,
  MAX_INNER_LAND_LEVEL,
  normalizeInnerLandLevels,
  normalizeInnerLandTypes,
  type CastleInnerLandLevels,
  type CastleInnerLandTypes,
  type InnerLandPlotId,
  type InnerLandResourceType,
} from "@/domain/services/castle-inner-land-policy";
import { simulateBattleWithV3 } from "@/domain/services/combat-v3-battle-adapter";
import {
  addResourceRespectingCap,
  computeSyncedResources,
} from "@/domain/services/resource-sync.service";

function syncPlayerResources(
  player: PlayerEntity,
  nowMs: number,
  speedMultiplier: number
): PlayerEntity {
  const synced = computeSyncedResources(player, Math.max(1, speedMultiplier), nowMs);
  return {
    ...player,
    resources: {
      food: synced.food,
      wood: synced.wood,
      iron: synced.iron,
      stone: synced.stone,
      gold: synced.gold,
    },
    lastSyncedAt: new Date(nowMs).toISOString(),
  };
}

export interface InnerLandGeneralGrowthItem {
  readonly pgId: string;
  readonly name: string;
  readonly beforeLevel: number;
  readonly afterLevel: number;
  readonly gainedExp: number;
  readonly afterExp: number;
  readonly nextReqExp: number;
  readonly leveledUp: boolean;
}

export interface InnerLandOverlayLedger {
  readonly resourceBonus: {
    readonly food: number;
    readonly wood: number;
    readonly stone: number;
    readonly iron: number;
  };
  readonly goldSpent: number;
  readonly generalExpBonus: Readonly<Record<string, number>>;
  readonly generalStaminaSpent: Readonly<Record<string, number>>;
  readonly squadTroopLoss: Readonly<Record<string, number>>;
  readonly woundedBonus: number;
  readonly battleReports: ReadonlyArray<BattleReportEntity>;
}

export const EMPTY_INNER_LAND_LEDGER: InnerLandOverlayLedger = {
  resourceBonus: { food: 0, wood: 0, stone: 0, iron: 0 },
  goldSpent: 0,
  generalExpBonus: {},
  generalStaminaSpent: {},
  squadTroopLoss: {},
  woundedBonus: 0,
  battleReports: [],
};

export interface InnerLandBattleResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly snapshot?: WorldSnapshotDto;
  readonly innerLandLevels?: CastleInnerLandLevels;
  readonly outcome?: BattleOutcome;
  readonly plotId?: InnerLandPlotId;
  readonly attackerName?: string;
  readonly defenderName?: string;
  readonly staminaCost?: number;
  readonly newPlotLevel?: number;
  readonly attackerLosses?: number;
  readonly defenderLosses?: number;
  readonly woundedRecovered?: number;
  readonly hourlyDelta?: number;
  readonly instantLoot?: number;
  readonly resourceType?: InnerLandResourceType;
  readonly generalGrowth?: ReadonlyArray<InnerLandGeneralGrowthItem>;
  readonly battleReport?: BattleReportEntity;
  readonly message?: string;
}

export interface InnerLandTuntianResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly snapshot?: WorldSnapshotDto;
  readonly tuntianUsed?: number;
  readonly plotId?: InnerLandPlotId;
  readonly resourceType?: InnerLandResourceType;
  readonly gainedResource?: number;
  readonly generalGrowth?: ReadonlyArray<InnerLandGeneralGrowthItem>;
  readonly message?: string;
}

export interface InnerLandConvertResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly snapshot?: WorldSnapshotDto;
  readonly innerLandTypes?: CastleInnerLandTypes;
  readonly plotId?: InnerLandPlotId;
  readonly fromType?: InnerLandResourceType;
  readonly toType?: InnerLandResourceType;
  readonly goldCost?: number;
  readonly plotLevel?: number;
  readonly message?: string;
}

function getSquadMembers(
  squad: SquadEntity,
  generals: ReadonlyArray<PlayerGeneralEntity>
): PlayerGeneralEntity[] {
  const ids = [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId].filter(
    (id): id is string => Boolean(id)
  );
  const byId = new Map(generals.map((g) => [g.id, g]));
  return ids.map((id) => byId.get(id)).filter((g): g is PlayerGeneralEntity => Boolean(g));
}

function applyGeneralExpGain(
  generals: ReadonlyArray<PlayerGeneralEntity>,
  memberIds: ReadonlySet<string>,
  expGain: number
): {
  readonly nextGenerals: PlayerGeneralEntity[];
  readonly growth: InnerLandGeneralGrowthItem[];
} {
  const growth: InnerLandGeneralGrowthItem[] = [];
  const nextGenerals = generals.map((pg) => {
    if (!memberIds.has(pg.id)) return pg;
    const beforeLevel = pg.level;
    let nextLv = pg.level;
    let nextExp = pg.exp + Math.max(0, Math.round(expGain));
    while (nextLv < 50) {
      const req = Math.max(250, nextLv * 250);
      if (nextExp < req) break;
      nextExp -= req;
      nextLv += 1;
    }
    const finalExp = nextLv >= 50 ? 0 : nextExp;
    const nextReqExp = Math.max(250, nextLv * 250);
    growth.push({
      pgId: pg.id,
      name: pg.general.name,
      beforeLevel,
      afterLevel: nextLv,
      gainedExp: Math.max(0, Math.round(expGain)),
      afterExp: finalExp,
      nextReqExp,
      leveledUp: nextLv > beforeLevel,
    });
    return {
      ...pg,
      level: nextLv,
      exp: finalExp,
    };
  });
  return { nextGenerals, growth };
}

function addResourceByType(
  resources: WorldSnapshotDto["myPlayer"] extends infer P
    ? P extends { resources: infer R }
      ? R
      : never
    : never,
  resourceType: InnerLandResourceType,
  amount: number,
  storageCap: number
) {
  if (resourceType === "FOOD") {
    const r = addResourceRespectingCap(resources.food, amount, storageCap);
    return { resources: { ...resources, food: r.next }, added: r.added };
  }
  if (resourceType === "WOOD") {
    const r = addResourceRespectingCap(resources.wood, amount, storageCap);
    return { resources: { ...resources, wood: r.next }, added: r.added };
  }
  if (resourceType === "STONE") {
    const r = addResourceRespectingCap(resources.stone, amount, storageCap);
    return { resources: { ...resources, stone: r.next }, added: r.added };
  }
  const r = addResourceRespectingCap(resources.iron, amount, storageCap);
  return { resources: { ...resources, iron: r.next }, added: r.added };
}

/**
 * 천하결전식 내성 토지 개간 전투 (행군 0초 · v3 단일 전투 엔진 직결)
 */
export function resolveInnerCastleLandBattle(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly innerLandLevels?: Partial<CastleInnerLandLevels> | null;
  readonly innerLandTypes?: Partial<CastleInnerLandTypes> | null;
  readonly plotId: InnerLandPlotId;
  readonly squadId: string;
  readonly nowMs?: number;
}): InnerLandBattleResult {
  const nowMs = params.nowMs ?? Date.now();
  const basePlayer = params.snapshot.myPlayer;
  if (!basePlayer) return { ok: false, error: "플레이어 정보를 찾을 수 없습니다." };

  const levels = normalizeInnerLandLevels(params.innerLandLevels);
  const types = normalizeInnerLandTypes(params.innerLandTypes);
  const plot = getInnerLandPlotSpec(params.plotId, types);
  const curLv = levels[plot.id] ?? 0;
  if (curLv >= MAX_INNER_LAND_LEVEL) {
    return { ok: false, error: `${plot.name}은(는) 이미 최고 등급(Lv.${MAX_INNER_LAND_LEVEL})입니다.` };
  }

  const squad = params.snapshot.mySquads.find((s) => s.id === params.squadId);
  if (!squad) return { ok: false, error: "출정할 부대를 선택하세요." };

  const isMarching = params.snapshot.activeMarches.some(
    (m) => m.squadId === squad.id && m.status === "MARCHING"
  );
  if (isMarching) return { ok: false, error: `${squad.name}은(는) 현재 외성 행군 중입니다.` };
  if (squad.troopsCount <= 0) {
    return { ok: false, error: `${squad.name}에 편성된 병력이 없습니다. 먼저 징병 후 출정하세요.` };
  }

  const members = getSquadMembers(squad, params.snapshot.myGenerals);
  if (members.length === 0) {
    return { ok: false, error: `${squad.name}에 배치된 무장이 없습니다.` };
  }

  const targetLv = curLv + 1;
  const garrison = getInnerLandGarrisonSpec(plot, targetLv);
  const minStamina = Math.min(...members.map((m) => m.stamina));
  if (minStamina < garrison.staminaCost) {
    return {
      ok: false,
      error: `${squad.name} 소속 무장 체력이 부족합니다 (${minStamina}/${garrison.staminaCost}).`,
    };
  }

  const speedMult = Math.max(1, params.snapshot.season.speedMultiplier ?? 1);
  let nextPlayer = syncPlayerResources(basePlayer, nowMs, speedMult);

  const sim = simulateBattleWithV3({
    attacker: {
      name: squad.name,
      troopType: squad.troopType,
      troops: squad.troopsCount,
      generals: members,
      formation: squad.formation,
      morale: 100,
    },
    defender: {
      name: garrison.defenderName,
      troopType: garrison.troopType,
      troops: garrison.troops,
      generals: [],
    },
    isCitySiege: false,
    seed: (nowMs & 0xffff) ^ (targetLv * 7919) ^ plot.id.length * 131,
  });

  const isWin = sim.outcome === "VICTORY";
  const nextTroops = Math.max(0, squad.troopsCount - sim.attackerLosses);
  const woundedAdd = sim.woundedRecovered;

  const nextSquads = params.snapshot.mySquads.map((s) =>
    s.id === squad.id ? { ...s, troopsCount: nextTroops } : s
  );

  const expGain = isWin ? garrison.winExp : garrison.loseExp;
  const memberIds = new Set(members.map((m) => m.id));
  const { nextGenerals: expGenerals, growth } = applyGeneralExpGain(
    params.snapshot.myGenerals,
    memberIds,
    expGain
  );
  const nextGenerals = expGenerals.map((pg) =>
    memberIds.has(pg.id)
      ? { ...pg, stamina: Math.max(0, pg.stamina - garrison.staminaCost) }
      : pg
  );

  let nextLevels: CastleInnerLandLevels = levels;
  let hourlyDelta = 0;
  let instantLootAdded = 0;

  if (isWin) {
    nextLevels = {
      ...levels,
      [plot.id]: targetLv,
    };
    const prevHourly = getInnerLandHourlyProduction(curLv);
    const nextHourly = getInnerLandHourlyProduction(targetLv);
    hourlyDelta = Math.max(0, nextHourly - prevHourly);

    const lootApplied = addResourceByType(
      nextPlayer.resources,
      plot.resourceType,
      garrison.instantLoot,
      nextPlayer.storageCap
    );
    instantLootAdded = lootApplied.added;

    nextPlayer = {
      ...nextPlayer,
      resources: lootApplied.resources,
      hourlyRates: {
        ...nextPlayer.hourlyRates,
        food: nextPlayer.hourlyRates.food + (plot.resourceType === "FOOD" ? hourlyDelta : 0),
        wood: nextPlayer.hourlyRates.wood + (plot.resourceType === "WOOD" ? hourlyDelta : 0),
        stone: nextPlayer.hourlyRates.stone + (plot.resourceType === "STONE" ? hourlyDelta : 0),
        iron: nextPlayer.hourlyRates.iron + (plot.resourceType === "IRON" ? hourlyDelta : 0),
      },
      woundedTroops: (nextPlayer.woundedTroops ?? 0) + woundedAdd,
    };
  } else {
    nextPlayer = {
      ...nextPlayer,
      woundedTroops: (nextPlayer.woundedTroops ?? 0) + woundedAdd,
    };
  }

  const report: BattleReportEntity = {
    id: `inner-land-${plot.id}-${nowMs}`,
    attackerPlayerId: nextPlayer.id,
    defenderPlayerId: null,
    targetQ: nextPlayer.homeQ,
    targetR: nextPlayer.homeR,
    cityId: null,
    outcome: sim.outcome,
    attackerLosses: sim.attackerLosses,
    defenderLosses: sim.defenderLosses,
    siegeDamage: 0,
    rounds: sim.rounds,
    summary: isWin
      ? `[내성 개간 성공] ${plot.name} Lv.${targetLv} 점령! ${plot.resourceLabel} +${hourlyDelta}/h · 전리품 +${instantLootAdded.toLocaleString()} · 무장 EXP +${expGain}`
      : `[내성 개간 패배] ${plot.name} Lv.${targetLv} (${garrison.defenderName}) 돌파 실패 · 무장 EXP +${expGain}`,
    telemetry: sim.telemetry,
    createdAt: new Date(nowMs).toISOString(),
  };

  const nextSnapshot: WorldSnapshotDto = {
    ...params.snapshot,
    myPlayer: nextPlayer,
    mySquads: nextSquads,
    myGenerals: nextGenerals,
    myBattleReports: [report, ...params.snapshot.myBattleReports].slice(0, 60),
  };

  const levelUpNames = growth
    .filter((g) => g.leveledUp)
    .map((g) => `${g.name} Lv.${g.afterLevel}`);

  const message = isWin
    ? `${plot.icon} ${plot.name} Lv.${targetLv} 개간 성공! ${plot.resourceLabel} +${hourlyDelta}/h · EXP +${expGain}${levelUpNames.length > 0 ? ` · 🎉 레벨업(${levelUpNames.join(", ")})` : ""}`
    : `${plot.icon} ${plot.name} Lv.${targetLv} 개간 실패 (아군 -${sim.attackerLosses}, EXP +${expGain})`;

  return {
    ok: true,
    snapshot: nextSnapshot,
    innerLandLevels: nextLevels,
    outcome: sim.outcome,
    plotId: plot.id,
    attackerName: squad.name,
    defenderName: garrison.defenderName,
    staminaCost: garrison.staminaCost,
    newPlotLevel: isWin ? targetLv : curLv,
    attackerLosses: sim.attackerLosses,
    defenderLosses: sim.defenderLosses,
    woundedRecovered: woundedAdd,
    hourlyDelta,
    instantLoot: instantLootAdded,
    resourceType: plot.resourceType,
    generalGrowth: growth,
    battleReport: report,
    message,
  };
}

/**
 * 천하결전식 내성 토지 둔전(屯田) 실행
 */
export function executeInnerCastleLandTuntian(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly innerLandLevels?: Partial<CastleInnerLandLevels> | null;
  readonly innerLandTypes?: Partial<CastleInnerLandTypes> | null;
  readonly tuntianUsed?: number;
  readonly plotId: InnerLandPlotId;
  readonly squadId: string;
  readonly nowMs?: number;
}): InnerLandTuntianResult {
  const nowMs = params.nowMs ?? Date.now();
  const basePlayer = params.snapshot.myPlayer;
  if (!basePlayer) return { ok: false, error: "플레이어 정보를 찾을 수 없습니다." };

  const used = Math.max(0, Math.floor(params.tuntianUsed ?? 0));
  const effectiveCap = Math.max(MAX_DAILY_INNER_LAND_TUNTIAN, MAX_ACCUMULATED_INNER_LAND_TUNTIAN);
  if (used >= effectiveCap) {
    return {
      ok: false,
      error: `내성 둔전 누적 횟수(${effectiveCap}회)를 모두 사용했습니다.`,
    };
  }

  const levels = normalizeInnerLandLevels(params.innerLandLevels);
  const types = normalizeInnerLandTypes(params.innerLandTypes);
  const plot = getInnerLandPlotSpec(params.plotId, types);
  const curLv = levels[plot.id] ?? 0;
  if (curLv <= 0) {
    return { ok: false, error: `${plot.name}을(를) 먼저 Lv.1 이상 개간해야 둔전할 수 있습니다.` };
  }

  const squad = params.snapshot.mySquads.find((s) => s.id === params.squadId);
  if (!squad) return { ok: false, error: "둔전에 투입할 부대를 선택하세요." };
  const members = getSquadMembers(squad, params.snapshot.myGenerals);
  if (members.length === 0) {
    return { ok: false, error: `${squad.name}에 배치된 무장이 없습니다.` };
  }

  const speedMult = Math.max(1, params.snapshot.season.speedMultiplier ?? 1);
  let nextPlayer = syncPlayerResources(basePlayer, nowMs, speedMult);
  const reward = getInnerLandTuntianReward(curLv);
  const resApplied = addResourceByType(
    nextPlayer.resources,
    plot.resourceType,
    reward.resourceAmount,
    nextPlayer.storageCap
  );
  nextPlayer = {
    ...nextPlayer,
    resources: resApplied.resources,
  };

  const memberIds = new Set(members.map((m) => m.id));
  const { nextGenerals, growth } = applyGeneralExpGain(
    params.snapshot.myGenerals,
    memberIds,
    reward.generalExp
  );

  const nextSnapshot: WorldSnapshotDto = {
    ...params.snapshot,
    myPlayer: nextPlayer,
    myGenerals: nextGenerals,
  };

  const levelUpNames = growth
    .filter((g) => g.leveledUp)
    .map((g) => `${g.name} Lv.${g.afterLevel}`);

  const message = `${plot.icon} ${plot.name} Lv.${curLv} 둔전 완료! ${plot.resourceLabel} +${resApplied.added.toLocaleString()} · 무장 EXP +${reward.generalExp}${levelUpNames.length > 0 ? ` · 🎉 레벨업(${levelUpNames.join(", ")})` : ""}`;

  return {
    ok: true,
    snapshot: nextSnapshot,
    tuntianUsed: used + 1,
    plotId: plot.id,
    resourceType: plot.resourceType,
    gainedResource: resApplied.added,
    generalGrowth: growth,
    message,
  };
}

/**
 * 천하결전식 내성 토지 자원 변환 (예: Lv.3 벌목장(목재) → Lv.3 둔전(식량))
 * - 개간 레벨(Lv.1~6)을 그대로 유지한 채 시간당 산출 및 둔전 자원 종류만 즉시 교체
 */
export function convertInnerCastleLandResource(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly innerLandLevels?: Partial<CastleInnerLandLevels> | null;
  readonly innerLandTypes?: Partial<CastleInnerLandTypes> | null;
  readonly plotId: InnerLandPlotId;
  readonly targetResourceType: InnerLandResourceType;
  readonly nowMs?: number;
}): InnerLandConvertResult {
  const nowMs = params.nowMs ?? Date.now();
  const basePlayer = params.snapshot.myPlayer;
  if (!basePlayer) return { ok: false, error: "플레이어 정보를 찾을 수 없습니다." };

  const levels = normalizeInnerLandLevels(params.innerLandLevels);
  const types = normalizeInnerLandTypes(params.innerLandTypes);
  const curLv = levels[params.plotId] ?? 0;
  if (curLv <= 0) {
    return { ok: false, error: "Lv.1 이상 개간한 내성 토지만 자원을 변환할 수 있습니다." };
  }

  const fromType = types[params.plotId];
  if (fromType === params.targetResourceType) {
    return { ok: false, error: "이미 해당 자원을 생산 중인 토지입니다." };
  }

  const speedMult = Math.max(1, params.snapshot.season.speedMultiplier ?? 1);
  const syncedPlayer = syncPlayerResources(basePlayer, nowMs, speedMult);
  if (syncedPlayer.resources.gold < INNER_LAND_CONVERT_GOLD_COST) {
    return {
      ok: false,
      error: `금화가 부족합니다 (필요: ${INNER_LAND_CONVERT_GOLD_COST}, 보유: ${Math.floor(syncedPlayer.resources.gold)}).`,
    };
  }

  const nextTypes: CastleInnerLandTypes = {
    ...types,
    [params.plotId]: params.targetResourceType,
  };
  const prod = getInnerLandHourlyProduction(curLv);
  const nextHourly = {
    ...syncedPlayer.hourlyRates,
    food:
      syncedPlayer.hourlyRates.food +
      (params.targetResourceType === "FOOD" ? prod : 0) -
      (fromType === "FOOD" ? prod : 0),
    wood:
      syncedPlayer.hourlyRates.wood +
      (params.targetResourceType === "WOOD" ? prod : 0) -
      (fromType === "WOOD" ? prod : 0),
    stone:
      syncedPlayer.hourlyRates.stone +
      (params.targetResourceType === "STONE" ? prod : 0) -
      (fromType === "STONE" ? prod : 0),
    iron:
      syncedPlayer.hourlyRates.iron +
      (params.targetResourceType === "IRON" ? prod : 0) -
      (fromType === "IRON" ? prod : 0),
  };

  const nextPlayer = {
    ...syncedPlayer,
    resources: {
      ...syncedPlayer.resources,
      gold: Math.max(0, syncedPlayer.resources.gold - INNER_LAND_CONVERT_GOLD_COST),
    },
    hourlyRates: {
      ...nextHourly,
      food: Math.max(0, nextHourly.food),
      wood: Math.max(0, nextHourly.wood),
      stone: Math.max(0, nextHourly.stone),
      iron: Math.max(0, nextHourly.iron),
    },
  };

  const fromMeta = INNER_LAND_RESOURCE_META[fromType];
  const toMeta = INNER_LAND_RESOURCE_META[params.targetResourceType];

  return {
    ok: true,
    snapshot: { ...params.snapshot, myPlayer: nextPlayer },
    innerLandTypes: nextTypes,
    plotId: params.plotId,
    fromType,
    toType: params.targetResourceType,
    goldCost: INNER_LAND_CONVERT_GOLD_COST,
    plotLevel: curLv,
    message: `🔄 ${fromMeta.icon}${fromMeta.label} → ${toMeta.icon}${toMeta.label} 변환 완료! (Lv.${curLv} 유지 · ${toMeta.label} +${prod.toLocaleString()}/h)`,
  };
}

/**
 * 3초 서버 폴링(refreshWorld) 시에도 내성 토지 개간 산출·전리품·자원 변환·무장 EXP/레벨업·체력·전보 보존
 */
export function applyInnerLandOverlayToSnapshot(
  snapshot: WorldSnapshotDto,
  innerLandLevels: CastleInnerLandLevels,
  innerLandTypes: CastleInnerLandTypes,
  ledger: InnerLandOverlayLedger
): WorldSnapshotDto {
  const player = snapshot.myPlayer;
  if (!player) return snapshot;

  const hourlyBonus = computeInnerLandTotalHourlyRates(innerLandLevels, innerLandTypes);
  const hasAnyHourly =
    hourlyBonus.food > 0 ||
    hourlyBonus.wood > 0 ||
    hourlyBonus.stone > 0 ||
    hourlyBonus.iron > 0;
  const hasAnyRes =
    ledger.resourceBonus.food > 0 ||
    ledger.resourceBonus.wood > 0 ||
    ledger.resourceBonus.stone > 0 ||
    ledger.resourceBonus.iron > 0 ||
    ledger.goldSpent > 0;
  const hasAnyExp = Object.keys(ledger.generalExpBonus).length > 0;
  const hasAnyStamina = Object.keys(ledger.generalStaminaSpent).length > 0;
  const hasAnyLoss = Object.keys(ledger.squadTroopLoss).length > 0;
  const hasAnyReport = ledger.battleReports.length > 0;
  if (
    !hasAnyHourly &&
    !hasAnyRes &&
    !hasAnyExp &&
    !hasAnyStamina &&
    !hasAnyLoss &&
    !hasAnyReport &&
    ledger.woundedBonus <= 0
  ) {
    return snapshot;
  }

  const nextPlayer = {
    ...player,
    resources: {
      ...player.resources,
      food: addResourceRespectingCap(player.resources.food, ledger.resourceBonus.food, player.storageCap).next,
      wood: addResourceRespectingCap(player.resources.wood, ledger.resourceBonus.wood, player.storageCap).next,
      stone: addResourceRespectingCap(player.resources.stone, ledger.resourceBonus.stone, player.storageCap).next,
      iron: addResourceRespectingCap(player.resources.iron, ledger.resourceBonus.iron, player.storageCap).next,
      gold: Math.max(0, player.resources.gold - Math.max(0, ledger.goldSpent)),
    },
    hourlyRates: {
      ...player.hourlyRates,
      food: player.hourlyRates.food + hourlyBonus.food,
      wood: player.hourlyRates.wood + hourlyBonus.wood,
      stone: player.hourlyRates.stone + hourlyBonus.stone,
      iron: player.hourlyRates.iron + hourlyBonus.iron,
    },
    woundedTroops: (player.woundedTroops ?? 0) + Math.max(0, ledger.woundedBonus),
  };

  const nextGenerals = snapshot.myGenerals.map((pg) => {
    const bonusExp = Math.max(0, ledger.generalExpBonus[pg.id] ?? 0);
    const spentStamina = Math.max(0, ledger.generalStaminaSpent[pg.id] ?? 0);
    if (bonusExp === 0 && spentStamina === 0) return pg;
    let nextLv = pg.level;
    let nextExp = pg.exp + bonusExp;
    while (nextLv < 50) {
      const req = Math.max(250, nextLv * 250);
      if (nextExp < req) break;
      nextExp -= req;
      nextLv += 1;
    }
    return {
      ...pg,
      level: nextLv,
      exp: nextLv >= 50 ? 0 : nextExp,
      stamina: Math.max(0, pg.stamina - spentStamina),
    };
  });

  const nextSquads = snapshot.mySquads.map((sq) => {
    const loss = Math.max(0, ledger.squadTroopLoss[sq.id] ?? 0);
    if (loss === 0) return sq;
    return { ...sq, troopsCount: Math.max(0, sq.troopsCount - loss) };
  });

  const existingIds = new Set(snapshot.myBattleReports.map((r) => r.id));
  const mergedReports = [
    ...ledger.battleReports.filter((r) => !existingIds.has(r.id)),
    ...snapshot.myBattleReports,
  ].slice(0, 60);

  return {
    ...snapshot,
    myPlayer: nextPlayer,
    myGenerals: nextGenerals,
    mySquads: nextSquads,
    myBattleReports: mergedReports,
  };
}
