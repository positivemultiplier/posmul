import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type {
  AllianceEntity,
  AllianceRallyEntity,
  BattleReportEntity,
  ChatMessageEntity,
  CityEntity,
  GeneralEntity,
  HexTileEntity,
  MapBookmark,
  MarchEntity,
  PlayerEntity,
  PlayerGeneralEntity,
  PolicyCode,
  SquadEntity,
  TileBuildingType,
} from "@/domain/entities/game-models";
import { simulateBattle } from "@/domain/services/battle-simulator.service";
import {
  getAcademyMarchSpeedMultiplier,
  getCastleBuildingLevel,
  getCastleBuildingUpgradePlan,
  getMarketExchangeRatio,
  type ActiveCastleUpgrade,
  type CastleExtraLevels,
  type CastleSixBuildingKey,
} from "@/domain/services/castle-buildings-policy";
import { resolveCityDonationInfo } from "@/domain/services/city-siege-policy";
import {
  calculateMarchMorale,
  getHealWoundedFoodCost,
  resolveBattleCasualtySummary,
} from "@/domain/services/morale-and-wounded";
import {
  PLAYER_LOOP_NUMBERS,
  resolveEffectiveDefenderPower,
  type FirstVictoryInvestmentChoice,
  type StarterGeneralChoice,
} from "@/domain/services/player-loop-config";
import {
  DEFAULT_PROFESSION_TIERS,
  getRoleChangeRemainingSeconds,
  MAX_PROFESSION_TIER,
  PROFESSION_ROLE_TREES,
  resolveActiveProfessionModifiers,
  type ProfessionTierLevels,
} from "@/domain/services/profession-tree-policy";
import {
  getSeasonFactionSpec,
  getSeasonRoleSpec,
  type SeasonLoungeSelection,
  type SeasonRoleId,
} from "@/domain/services/season-macro-policy";
import {
  generateDeterministicGarrisonInfo,
} from "@/domain/services/slg-depth-systems";
import type { FormationType } from "@/domain/services/synergy-and-formation";
import { calculateMarchDurationSeconds, isPassableTerrain } from "@/domain/services/territory-policy";
import { buildScopedStorageKey } from "@/domain/services/user-persistence-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import type { BuildingKey } from "@/domain/value-objects/resource-bundle";
import type { TroopType } from "@/domain/value-objects/troop-type";
import { resolveGeneralPortraitUrl } from "@/presentation/assets/portrait-resolver";

export const GUEST_PLAY_STORAGE_VERSION = 1;

export const GUEST_PLAY_STORAGE_KEY = buildScopedStorageKey({
  baseKey: "posmul_slg_guest_play_state_v1",
  isGuestPreview: true,
  playerId: null,
});

export interface GuestTilePatch {
  readonly ownerPlayerId?: string | null;
  readonly ownerAllianceId?: string | null;
  readonly buildingType?: TileBuildingType;
  readonly isRoad?: boolean;
  readonly garrisonPower?: number;
}

export interface GuestCityPatch {
  readonly currentDurability?: number;
  readonly garrisonPower?: number;
  readonly ownerPlayerId?: string | null;
  readonly ownerAllianceId?: string | null;
  readonly occupiedAt?: string | null;
  readonly status?: CityEntity["status"];
}

export interface GuestSquadStreakState {
  readonly count: number;
  readonly totalMerit: number;
  readonly lastBattleAtMs: number;
}

export interface GuestLoopPersistedState {
  readonly loopStep: string;
  readonly starterGeneralCode: string | null;
  readonly loopStamina: number;
  readonly loopTroops: number;
  readonly loopTotalBattles: number;
  readonly loopTotalLosses: number;
  readonly loopBuiltRoadCount: number;
  readonly loopDetourRoadSecured: boolean;
  readonly loopInvestment: FirstVictoryInvestmentChoice | null;
  readonly loopSeenSiege: boolean;
  readonly loopSeenStreak: boolean;
  readonly loopAmbushCleared: boolean;
  readonly loopLastResourceReceipt: string | null;
}

export interface GuestLocalPlayState {
  readonly version: number;
  readonly seasonId: string;
  readonly savedAtIso: string;
  readonly speedMultiplier: number;
  readonly myPlayer: PlayerEntity;
  readonly myGenerals: PlayerGeneralEntity[];
  readonly mySquads: SquadEntity[];
  readonly activeMarches: MarchEntity[];
  readonly myBattleReports: BattleReportEntity[];
  readonly chatMessages: ChatMessageEntity[];
  readonly alliances?: AllianceEntity[];
  readonly activeRallies?: AllianceRallyEntity[];
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly cityPatches: Record<string, GuestCityPatch>;
  readonly squadStreaks: Record<string, GuestSquadStreakState>;
  readonly loungeSelection: SeasonLoungeSelection | null;
  readonly loopState: GuestLoopPersistedState | null;
  readonly castleExtraLevels?: CastleExtraLevels;
  readonly activeCastleUpgrade?: ActiveCastleUpgrade | null;
  readonly professionTiers?: ProfessionTierLevels;
  readonly roleLastChangedAtMs?: number | null;
}

export interface GuestBattleResolvedEvent {
  readonly report: BattleReportEntity;
  readonly targetQ: number;
  readonly targetR: number;
  readonly outcome: "VICTORY" | "DEFEAT" | "DRAW";
  readonly squadId: string;
  readonly commanderName: string;
  readonly commanderPortraitUrl: string | null;
  readonly streakCount: number;
  readonly streakMerit: number;
  readonly isMusou: boolean;
  readonly scatterReturnOrigin: { readonly q: number; readonly r: number } | null;
  readonly scatterReturnTarget: { readonly q: number; readonly r: number } | null;
  readonly scatterReturnSec: number;
  readonly summaryToast: string;
  readonly rangedFinalTickBlocked?: boolean;
  readonly cityCapturedName?: string | null;
  readonly donationNote?: string | null;
}

const FACTION_COLOR_MAP: Record<string, string> = {
  WEI: "#2563EB",
  SHU: "#16A34A",
  WU: "#DC2626",
};

export function createInitialGuestPlayState(
  snapshot: WorldSnapshotDto
): GuestLocalPlayState {
  const player = snapshot.myPlayer;
  if (!player) {
    throw new Error("게스트 플레이 초기 스냅샷에 플레이어 정보가 없습니다.");
  }
  return {
    version: GUEST_PLAY_STORAGE_VERSION,
    seasonId: snapshot.season.id,
    savedAtIso: new Date().toISOString(),
    speedMultiplier: snapshot.season.speedMultiplier ?? 1,
    myPlayer: player,
    myGenerals: [...snapshot.myGenerals],
    mySquads: [...snapshot.mySquads],
    activeMarches: [...snapshot.activeMarches.filter((m) => m.playerId === player.id)],
    myBattleReports: [...snapshot.myBattleReports],
    chatMessages: [...snapshot.chatMessages.slice(-30)],
    alliances: [...snapshot.alliances],
    activeRallies: [...snapshot.activeRallies],
    tilePatches: {},
    cityPatches: {},
    squadStreaks: {},
    loungeSelection: null,
    loopState: null,
    castleExtraLevels: { academy: 1, market: 1 },
    activeCastleUpgrade: null,
    professionTiers: { ...DEFAULT_PROFESSION_TIERS },
    roleLastChangedAtMs: null,
  };
}

/** 저장된 게스트 로컬 상태를 초기 월드 스냅샷 위에 비파괴 병합 */
export function applyGuestPlayStateToSnapshot(
  baseSnapshot: WorldSnapshotDto,
  state: GuestLocalPlayState
): WorldSnapshotDto {
  const tiles = baseSnapshot.tiles.map((t) => {
    const patch = state.tilePatches[`${t.q},${t.r}`];
    if (!patch) return t;
    return {
      ...t,
      ...patch,
    };
  });

  const cities = baseSnapshot.cities.map((c) => {
    const patch = state.cityPatches[c.id];
    if (!patch) return c;
    return {
      ...c,
      ...patch,
    };
  });

  const otherPlayers = baseSnapshot.players.filter((p) => p.id !== state.myPlayer.id);
  const otherMarches = baseSnapshot.activeMarches.filter((m) => m.playerId !== state.myPlayer.id);

  return {
    ...baseSnapshot,
    season: {
      ...baseSnapshot.season,
      speedMultiplier: state.speedMultiplier,
    },
    tiles,
    cities,
    alliances:
      state.alliances && state.alliances.length > 0 ? state.alliances : baseSnapshot.alliances,
    activeRallies:
      state.activeRallies && state.activeRallies.length > 0
        ? state.activeRallies
        : baseSnapshot.activeRallies,
    players: [...otherPlayers, state.myPlayer],
    activeMarches: [...otherMarches, ...state.activeMarches],
    chatMessages: state.chatMessages.length > 0 ? state.chatMessages : baseSnapshot.chatMessages,
    myPlayer: state.myPlayer,
    myGenerals: state.myGenerals,
    mySquads: state.mySquads,
    myBattleReports: state.myBattleReports,
  };
}

export function loadGuestPlayState(seasonId: string): GuestLocalPlayState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(GUEST_PLAY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuestLocalPlayState>;
    if (
      parsed.version !== GUEST_PLAY_STORAGE_VERSION ||
      parsed.seasonId !== seasonId ||
      !parsed.myPlayer ||
      !Array.isArray(parsed.mySquads) ||
      !Array.isArray(parsed.myGenerals)
    ) {
      return null;
    }
    return {
      version: GUEST_PLAY_STORAGE_VERSION,
      seasonId: parsed.seasonId,
      savedAtIso: parsed.savedAtIso ?? new Date().toISOString(),
      speedMultiplier: parsed.speedMultiplier ?? 1,
      myPlayer: parsed.myPlayer,
      myGenerals: parsed.myGenerals,
      mySquads: parsed.mySquads,
      activeMarches: Array.isArray(parsed.activeMarches) ? parsed.activeMarches : [],
      myBattleReports: Array.isArray(parsed.myBattleReports) ? parsed.myBattleReports : [],
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
      alliances: Array.isArray(parsed.alliances) ? parsed.alliances : undefined,
      activeRallies: Array.isArray(parsed.activeRallies) ? parsed.activeRallies : undefined,
      tilePatches: parsed.tilePatches ?? {},
      cityPatches: parsed.cityPatches ?? {},
      squadStreaks: parsed.squadStreaks ?? {},
      loungeSelection: parsed.loungeSelection ?? null,
      loopState: parsed.loopState ?? null,
      castleExtraLevels: parsed.castleExtraLevels ?? { academy: 1, market: 1 },
      activeCastleUpgrade: parsed.activeCastleUpgrade ?? null,
      professionTiers: parsed.professionTiers ?? { ...DEFAULT_PROFESSION_TIERS },
      roleLastChangedAtMs: parsed.roleLastChangedAtMs ?? null,
    };
  } catch {
    return null;
  }
}

export function saveGuestPlayState(state: GuestLocalPlayState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      GUEST_PLAY_STORAGE_KEY,
      JSON.stringify({
        ...state,
        savedAtIso: new Date().toISOString(),
      })
    );
  } catch {
    // 스토리지 용량 제한 등 무시
  }
}

export function clearGuestPlayStorage(): void {
  if (typeof window === "undefined") return;
  const keysToClear = [
    GUEST_PLAY_STORAGE_KEY,
    buildScopedStorageKey({
      baseKey: "posmul_slg_lounge_selection_v1",
      isGuestPreview: true,
      playerId: null,
    }),
    buildScopedStorageKey({
      baseKey: "posmul_slg_next_season_prereg_v1",
      isGuestPreview: true,
      playerId: null,
    }),
    "posmul_slg_enemy_garrison_stacks_v1",
  ];
  for (const key of keysToClear) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // 무시
    }
  }
}

/** B-9: 시즌 라운지 선택(세력·역할·스타터 무장)을 실제 플레이 상태에 반영 */
export function guestApplyLoungeSelection(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly selection: SeasonLoungeSelection;
  readonly starterChoice: StarterGeneralChoice;
}): { readonly snapshot: WorldSnapshotDto; readonly note: string } {
  const { snapshot, selection, starterChoice } = params;
  const player = snapshot.myPlayer;
  if (!player) return { snapshot, note: "플레이어 없음" };

  const factionSpec = getSeasonFactionSpec(selection.factionId);
  const roleSpec = getSeasonRoleSpec(selection.roleId);
  const factionColor = FACTION_COLOR_MAP[selection.factionId] ?? player.colorHex;

  // 선택한 스타터 무장을 allGenerals에서 매칭해 보유 무장 최상단에 두고 제1군 주장으로 편성
  const matchedCatalog = snapshot.allGenerals.find((g) => g.code === starterChoice.code);
  let nextGenerals = [...snapshot.myGenerals];
  let starterPgId = nextGenerals[0]?.id ?? null;

  if (matchedCatalog) {
    const existing = nextGenerals.find((pg) => pg.general.code === matchedCatalog.code);
    if (existing) {
      starterPgId = existing.id;
      nextGenerals = [existing, ...nextGenerals.filter((pg) => pg.id !== existing.id)];
    } else {
      const created: PlayerGeneralEntity = {
        id: `guest-pg-starter-${matchedCatalog.code.toLowerCase()}`,
        playerId: player.id,
        generalId: matchedCatalog.id,
        level: 30,
        exp: 0,
        stamina: starterChoice.startingStamina,
        stars: 2,
        isAwakened: true,
        tacticLevel: 6,
        general: matchedCatalog,
      };
      starterPgId = created.id;
      nextGenerals = [created, ...nextGenerals];
    }
  }

  // 역할별 즉시 반영 보너스
  const vanguardBonusTroops = selection.roleId === "VANGUARD" ? 100 : 0;
  const defenderBonusReserve = selection.roleId === "DEFENDER" ? 200 : 0;
  const nextSquads = snapshot.mySquads.map((sq, idx) => {
    if (idx !== 0) return sq;
    const desiredTroops = Math.min(
      sq.maxTroops + vanguardBonusTroops,
      starterChoice.startingPower + vanguardBonusTroops
    );
    return {
      ...sq,
      name: `[${factionSpec.shortName}] 제1군 · ${starterChoice.name}`,
      commanderPgId: starterPgId ?? sq.commanderPgId,
      vice1PgId: sq.vice1PgId === starterPgId ? sq.commanderPgId : sq.vice1PgId,
      vice2PgId: sq.vice2PgId === starterPgId ? null : sq.vice2PgId,
      troopsCount: desiredTroops,
      maxTroops: Math.max(sq.maxTroops, desiredTroops),
    };
  });

  const nextPlayer: PlayerEntity = {
    ...player,
    nickname: `[${factionSpec.shortName}·${roleSpec.name}] 게스트 군주`,
    colorHex: factionColor,
    reserveTroops: Math.min(player.maxReserveTroops, player.reserveTroops + defenderBonusReserve),
  };

  const nextPlayers = [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer];
  const bonusSummary =
    selection.roleId === "VANGUARD"
      ? "제1군 병력 +100"
      : selection.roleId === "ENGINEER"
        ? "막사·도로 건설비 -25% · 기여 ×1.5"
        : selection.roleId === "LOGISTICS"
          ? "행군 속도 +15% · 자원 획득 +15% · 기여 ×1.5"
          : "예비병 +200 · 수비 기여 ×1.2";

  return {
    snapshot: {
      ...snapshot,
      players: nextPlayers,
      myPlayer: nextPlayer,
      myGenerals: nextGenerals,
      mySquads: nextSquads,
    },
    note: `${factionSpec.shortName} · ${roleSpec.name}(${bonusSummary}) · 제1군 주장 [${starterChoice.name}] 반영 완료`,
  };
}

/** B-4: 게스트 부대 편성 및 진형·병력 배치 */
export function guestConfigureSquad(
  snapshot: WorldSnapshotDto,
  params: {
    readonly squadId: string;
    readonly troopType: TroopType;
    readonly formation: FormationType;
    readonly commanderPgId: string | null;
    readonly vice1PgId: string | null;
    readonly vice2PgId: string | null;
    readonly assignTroops: number;
  }
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };

  const target = snapshot.mySquads.find((s) => s.id === params.squadId);
  if (!target) return { ok: false, error: "대상 부대를 찾을 수 없습니다." };
  if (target.status === "MARCHING") {
    return { ok: false, error: "행군·교전 중인 부대는 귀환 후 편성할 수 있습니다." };
  }

  const maxAllowed = Math.min(target.maxTroops, target.troopsCount + player.reserveTroops);
  const clampedTroops = Math.max(0, Math.min(maxAllowed, Math.round(params.assignTroops)));
  const deltaTroops = clampedTroops - target.troopsCount;
  const nextReserve = Math.max(0, player.reserveTroops - deltaTroops);

  const nextSquads = snapshot.mySquads.map((sq) =>
    sq.id === target.id
      ? {
          ...sq,
          troopType: params.troopType,
          formation: params.formation,
          commanderPgId: params.commanderPgId,
          vice1PgId: params.vice1PgId,
          vice2PgId: params.vice2PgId,
          troopsCount: clampedTroops,
        }
      : sq
  );
  const nextPlayer: PlayerEntity = { ...player, reserveTroops: nextReserve };

  return {
    ok: true,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
      mySquads: nextSquads,
    },
    message: `${target.name} 편성 완료! (병력 ${clampedTroops.toLocaleString()}명 · 예비병 ${nextReserve.toLocaleString()}명)`,
  };
}

/** B-4: 게스트 목표 타일/성채 출진 (실제 MarchEntity 생성 → 실시간 행군 → 도착 시 전투 정산) */
export function guestDispatchMarch(
  snapshot: WorldSnapshotDto,
  params: {
    readonly squadId: string;
    readonly targetQ: number;
    readonly targetR: number;
    readonly autoReturn?: boolean;
    readonly loungeSelection?: SeasonLoungeSelection | null;
    readonly castleExtraLevels?: Partial<CastleExtraLevels> | null;
    readonly professionTiers?: Partial<ProfessionTierLevels> | null;
    readonly nowMs?: number;
  }
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly march: MarchEntity; readonly durationSec: number } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };

  const squad = snapshot.mySquads.find((s) => s.id === params.squadId);
  if (!squad) return { ok: false, error: "출진할 부대를 찾을 수 없습니다." };
  if (squad.status === "MARCHING") {
    return { ok: false, error: "이미 작전 행군 중인 부대입니다." };
  }
  if (!squad.commanderPgId) {
    return { ok: false, error: "부대에 주장을 배치한 뒤 출진해 주세요." };
  }
  if (squad.troopsCount < 100) {
    return { ok: false, error: "병력이 100명 이상이어야 출진할 수 있습니다. [군영]에서 병력을 보충하세요." };
  }

  const targetTile = snapshot.tiles.find((t) => t.q === params.targetQ && t.r === params.targetR);
  if (!targetTile) return { ok: false, error: "선택한 좌표의 타일을 찾을 수 없습니다." };
  if (!isPassableTerrain(targetTile.terrain)) {
    return { ok: false, error: "산맥이나 강은 행군할 수 없습니다. 다른 타일을 선택하세요." };
  }
  if (targetTile.ownerPlayerId === player.id && !targetTile.cityId) {
    return { ok: false, error: "이미 아군이 점령한 영토입니다." };
  }

  const pgById = new Map(snapshot.myGenerals.map((pg) => [pg.id, pg]));
  const commanderPg = pgById.get(squad.commanderPgId);
  const originQ = squad.status === "GARRISONED" ? squad.currentQ : player.homeQ;
  const originR = squad.status === "GARRISONED" ? squad.currentR : player.homeR;
  const dist = Math.max(1, new HexCoord(originQ, originR).distanceTo(new HexCoord(params.targetQ, params.targetR)));
  const staminaCost = Math.min(35, dist * PLAYER_LOOP_NUMBERS.STAMINA_COST_PER_TILE + PLAYER_LOOP_NUMBERS.STAMINA_COST_PER_BATTLE);

  if (commanderPg && commanderPg.stamina < 15) {
    return { ok: false, error: `${commanderPg.general.name}의 체력이 부족합니다(${commanderPg.stamina}/100). 막사 회복이나 정비 후 출진하세요.` };
  }

  const profMods = resolveActiveProfessionModifiers(
    params.loungeSelection?.roleId,
    params.professionTiers
  );
  const academyLv = getCastleBuildingLevel(player, "academy", params.castleExtraLevels);
  const academySpeedMult = getAcademyMarchSpeedMultiplier(academyLv);
  const effectiveSpeed =
    Math.max(1, snapshot.season.speedMultiplier ?? 1) *
    profMods.logisticsMarchSpeedMultiplier *
    academySpeedMult;
  const rawSec = calculateMarchDurationSeconds(
    new HexCoord(originQ, originR),
    new HexCoord(params.targetQ, params.targetR),
    squad.troopType,
    effectiveSpeed,
    { onRoad: Boolean(targetTile.isRoad) }
  );
  // 게스트 체감상 너무 길지 않게 최대 24초, 최소 3초로 완만히 클램프 (단, 1x 기준 타일당 8초 감각 유지)
  const durationSec = Math.max(3, Math.min(24, rawSec));
  const nowMs = params.nowMs ?? Date.now();
  const arrivesMs = nowMs + durationSec * 1000;

  const march: MarchEntity = {
    id: `guest-march-${squad.id}-${nowMs}`,
    seasonId: snapshot.season.id,
    playerId: player.id,
    squadId: squad.id,
    actionType: targetTile.cityId ? "SIEGE" : "OCCUPY",
    originQ,
    originR,
    targetQ: params.targetQ,
    targetR: params.targetR,
    departedAt: new Date(nowMs).toISOString(),
    battleEndsAt: null,
    arrivesAt: new Date(arrivesMs).toISOString(),
    status: "MARCHING",
    commanderName: commanderPg?.general.name ?? squad.name,
    commanderPortraitUrl: commanderPg ? resolveGeneralPortraitUrl(commanderPg.general) : null,
    commanderRarity: commanderPg?.general.rarity ?? 5,
  };

  const memberIds = new Set(
    [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId].filter((id): id is string => Boolean(id))
  );
  const nextGenerals = snapshot.myGenerals.map((pg) =>
    memberIds.has(pg.id) ? { ...pg, stamina: Math.max(0, pg.stamina - staminaCost) } : pg
  );
  const nextSquads = snapshot.mySquads.map((sq) =>
    sq.id === squad.id
      ? {
          ...sq,
          status: "MARCHING" as const,
          autoReturn: params.autoReturn ?? sq.autoReturn ?? true,
        }
      : sq
  );

  return {
    ok: true,
    march,
    durationSec,
    snapshot: {
      ...snapshot,
      myGenerals: nextGenerals,
      mySquads: nextSquads,
      activeMarches: [...snapshot.activeMarches, march],
    },
  };
}

function buildDefenderPowerForTile(tile: HexTileEntity, city: CityEntity | null): number {
  // A-1 단일 출처: TileInspectorSheet 표시 · 승세/예상 손실 · 실제 전투 적 병력 100% 동일!
  return resolveEffectiveDefenderPower(tile, city);
}

function buildSyntheticDefenderGeneral(
  tile: HexTileEntity,
  city: CityEntity | null,
  allGenerals: ReadonlyArray<GeneralEntity>,
  garrisonInfo: ReturnType<typeof generateDeterministicGarrisonInfo>
): GeneralEntity {
  const found = allGenerals.find((g) => g.name === garrisonInfo.defenderName);
  if (found) return found;
  const lv = Math.max(1, tile.resourceLevel || 2);
  return {
    id: `guest-npc-gen-${tile.q}-${tile.r}`,
    code: `NPC_${tile.q}_${tile.r}`,
    name: city ? `${city.name} 수비장` : garrisonInfo.defenderName,
    faction: "QUN",
    rarity: lv >= 5 ? 5 : 4,
    might: 66 + lv * 4,
    intellect: 60 + lv * 3,
    leadership: 64 + lv * 4,
    speed: 62 + lv * 3,
    aptitudes: { CAVALRY: "A", SPEAR: "A", ARCHER: "A", SHIELD: "A", SIEGE: "B" },
    skillName: "방어 진격",
    skillType: "ACTIVE",
    skillDesc: "수비군 일제 반격",
    skillRate: 35,
    skillPower: 135,
    portraitUrl: null,
  };
}

/** B-4·5·7·8: 도착한 게스트 행군 정산 (실제 simulateBattle + 손실 상한 + 산개 귀환 + 공성 1틱 방어 + 연참 추적) */
export function guestResolveArrivedMarches(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly cityPatches: Record<string, GuestCityPatch>;
  readonly squadStreaks: Record<string, GuestSquadStreakState>;
  readonly loungeSelection?: SeasonLoungeSelection | null;
  readonly nowMs?: number;
}): {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly cityPatches: Record<string, GuestCityPatch>;
  readonly squadStreaks: Record<string, GuestSquadStreakState>;
  readonly events: GuestBattleResolvedEvent[];
  readonly changed: boolean;
} {
  const nowMs = params.nowMs ?? Date.now();
  const player = params.snapshot.myPlayer;
  if (!player) {
    return {
      snapshot: params.snapshot,
      tilePatches: params.tilePatches,
      cityPatches: params.cityPatches,
      squadStreaks: params.squadStreaks,
      events: [],
      changed: false,
    };
  }

  const dueMarches = params.snapshot.activeMarches.filter(
    (m) => m.playerId === player.id && m.status === "MARCHING" && new Date(m.arrivesAt).getTime() <= nowMs
  );
  if (dueMarches.length === 0) {
    return {
      snapshot: params.snapshot,
      tilePatches: params.tilePatches,
      cityPatches: params.cityPatches,
      squadStreaks: params.squadStreaks,
      events: [],
      changed: false,
    };
  }

  let nextPlayer: PlayerEntity = { ...player };
  let nextGenerals = [...params.snapshot.myGenerals];
  let nextSquads = [...params.snapshot.mySquads];
  let nextTiles = [...params.snapshot.tiles];
  let nextCities = [...params.snapshot.cities];
  let nextReports = [...params.snapshot.myBattleReports];
  const nextTilePatches: Record<string, GuestTilePatch> = { ...params.tilePatches };
  const nextCityPatches: Record<string, GuestCityPatch> = { ...params.cityPatches };
  const nextStreaks: Record<string, GuestSquadStreakState> = { ...params.squadStreaks };
  const remainingMarches = params.snapshot.activeMarches.filter(
    (m) => !dueMarches.some((d) => d.id === m.id)
  );
  const newlySpawnedMarches: MarchEntity[] = [];
  const events: GuestBattleResolvedEvent[] = [];

  for (const march of dueMarches) {
    const squadIdx = nextSquads.findIndex((s) => s.id === march.squadId);
    if (squadIdx < 0) continue;
    const squad = nextSquads[squadIdx]!;

    // 1) 귀환 완료 처리 (본성 또는 막사 도착 + 체력 소량 회복)
    if (march.actionType === "RETURN") {
      const landedAtHome = march.targetQ === nextPlayer.homeQ && march.targetR === nextPlayer.homeR;
      nextSquads[squadIdx] = {
        ...squad,
        status: landedAtHome ? "IDLE" : "GARRISONED",
        currentQ: march.targetQ,
        currentR: march.targetR,
      };
      const memberIds = new Set(
        [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId].filter((id): id is string => Boolean(id))
      );
      nextGenerals = nextGenerals.map((pg) =>
        memberIds.has(pg.id)
          ? { ...pg, stamina: Math.min(PLAYER_LOOP_NUMBERS.MAX_STAMINA, pg.stamina + 20) }
          : pg
      );
      continue;
    }

    // 2) 전투 정산
    const tileIdx = nextTiles.findIndex((t) => t.q === march.targetQ && t.r === march.targetR);
    if (tileIdx < 0) {
      nextSquads[squadIdx] = { ...squad, status: "IDLE", currentQ: nextPlayer.homeQ, currentR: nextPlayer.homeR };
      continue;
    }
    const tile = nextTiles[tileIdx]!;
    const cityIdx = tile.cityId ? nextCities.findIndex((c) => c.id === tile.cityId) : -1;
    const city = cityIdx >= 0 ? nextCities[cityIdx]! : null;

    const pgById = new Map(nextGenerals.map((pg) => [pg.id, pg]));
    const squadMembers = [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId]
      .map((id) => (id ? pgById.get(id) : undefined))
      .filter((pg): pg is PlayerGeneralEntity => Boolean(pg));

    const commanderPg = squadMembers[0] ?? nextGenerals[0];
    const commanderName = commanderPg?.general.name ?? squad.name;
    const commanderPortraitUrl = commanderPg ? resolveGeneralPortraitUrl(commanderPg.general) : null;

    const dist = Math.max(1, new HexCoord(march.originQ, march.originR).distanceTo(new HexCoord(tile.q, tile.r)));
    const hasNearbyFort = nextTiles.some(
      (t) =>
        t.ownerPlayerId === nextPlayer.id &&
        t.buildingType === "FORT" &&
        new HexCoord(t.q, t.r).distanceTo(new HexCoord(tile.q, tile.r)) <= 3
    );
    const morale = calculateMarchMorale(dist, hasNearbyFort);
    const garrisonInfo = generateDeterministicGarrisonInfo({
      seasonId: params.snapshot.season.id,
      tile,
    });
    const defenderPower = buildDefenderPowerForTile(tile, city);
    const defenderGeneral = buildSyntheticDefenderGeneral(tile, city, params.snapshot.allGenerals, garrisonInfo);

    const sim = simulateBattle({
      seed: nowMs + tile.q * 31 + tile.r * 17,
      isCitySiege: Boolean(city),
      isEarlySession: true,
      attacker: {
        name: squad.name,
        troopType: squad.troopType,
        formation: squad.formation,
        policyCode: nextPlayer.policyCode,
        morale,
        troops: Math.max(100, squad.troopsCount),
        generals: squadMembers.map((pg) => ({
          level: pg.level,
          bonusMight: pg.bonusMight ?? 0,
          bonusIntellect: pg.bonusIntellect ?? 0,
          bonusLeadership: pg.bonusLeadership ?? 0,
          bonusSpeed: pg.bonusSpeed ?? 0,
          isAwakened: pg.isAwakened,
          tacticLevel: pg.tacticLevel,
          equippedTactics: [pg.equippedTactic1, pg.equippedTactic2].filter((t): t is string => Boolean(t)),
          general: pg.general,
        })),
      },
      defender: {
        name: city ? `${city.name} 수비군` : `Lv.${tile.resourceLevel} ${garrisonInfo.defenderName}`,
        troopType: garrisonInfo.troopType,
        formation: "BALANCED",
        morale: 100,
        troops: defenderPower,
        generals: [
          {
            level: Math.max(10, (tile.resourceLevel || 1) * 5),
            general: defenderGeneral,
          },
        ],
      },
    });

    const isVictory = sim.outcome === "VICTORY";
    const remainingTroops = Math.max(100, sim.remainingAttackerTroops);
    // A-2 단일 출처: 토스트 · 전보 · 의관/막사 패널 모두 resolveBattleCasualtySummary(50% 회수) 동일 수치!
    const casualty = resolveBattleCasualtySummary(sim.attackerLosses);
    const woundedAdded = casualty.woundedRecovered;
    nextPlayer = {
      ...nextPlayer,
      woundedTroops: (nextPlayer.woundedTroops ?? 0) + woundedAdded,
      meritPoints: (nextPlayer.meritPoints ?? 0) + (sim.telemetry.meritEarned ?? (isVictory ? 280 : 80)),
    };

    const report: BattleReportEntity = {
      id: `guest-report-${nowMs}-${tile.q}-${tile.r}`,
      attackerPlayerId: nextPlayer.id,
      defenderPlayerId: tile.ownerPlayerId,
      targetQ: tile.q,
      targetR: tile.r,
      cityId: city?.id ?? null,
      outcome: sim.outcome,
      attackerLosses: sim.attackerLosses,
      defenderLosses: sim.defenderLosses,
      siegeDamage: sim.siegeDamage,
      rounds: sim.rounds,
      summary: sim.summary,
      telemetry: sim.telemetry,
      createdAt: new Date(nowMs).toISOString(),
    };
    nextReports = [report, ...nextReports].slice(0, 30);

    let streakCount = 0;
    let streakMerit = 0;
    let isMusou = false;
    let scatterOrigin: { q: number; r: number } | null = null;
    let scatterTarget: { q: number; r: number } | null = null;
    let scatterReturnSec = 0;
    let rangedFinalTickBlocked = false;
    let cityCapturedName: string | null = null;
    let donationNote: string | null = null;
    let summaryToast = "";

    if (isVictory) {
      // B-6: 자원 획득 + 시간당 생산량 증가 반영
      const logisticsMult = params.loungeSelection?.roleId === "LOGISTICS" ? 1.15 : 1.0;
      const lv = Math.max(1, tile.resourceLevel || 1);
      const gainBase = Math.round((450 + lv * 320) * logisticsMult);
      const resAdd = {
        food: tile.resourceType === "FOOD" ? gainBase : Math.round(gainBase * 0.45),
        wood: tile.resourceType === "WOOD" ? gainBase : Math.round(gainBase * 0.45),
        iron: tile.resourceType === "IRON" ? gainBase : Math.round(gainBase * 0.35),
        stone: tile.resourceType === "STONE" ? gainBase : Math.round(gainBase * 0.35),
      };
      nextPlayer = {
        ...nextPlayer,
        resources: {
          ...nextPlayer.resources,
          food: Math.min(nextPlayer.storageCap, nextPlayer.resources.food + resAdd.food),
          wood: Math.min(nextPlayer.storageCap, nextPlayer.resources.wood + resAdd.wood),
          iron: Math.min(nextPlayer.storageCap, nextPlayer.resources.iron + resAdd.iron),
          stone: Math.min(nextPlayer.storageCap, nextPlayer.resources.stone + resAdd.stone),
        },
        hourlyRates: {
          ...nextPlayer.hourlyRates,
          food: nextPlayer.hourlyRates.food + (tile.resourceType === "FOOD" ? lv * 60 : 20),
          wood: nextPlayer.hourlyRates.wood + (tile.resourceType === "WOOD" ? lv * 60 : 20),
          iron: nextPlayer.hourlyRates.iron + (tile.resourceType === "IRON" ? lv * 50 : 15),
          stone: nextPlayer.hourlyRates.stone + (tile.resourceType === "STONE" ? lv * 50 : 15),
        },
      };

      // 무장 경험치 지급
      const memberIds = new Set(squadMembers.map((m) => m.id));
      nextGenerals = nextGenerals.map((pg) => {
        if (!memberIds.has(pg.id)) return pg;
        const nextExp = pg.exp + 240 + lv * 90;
        const levelUp = nextExp >= 1000 ? 1 : 0;
        return {
          ...pg,
          level: Math.min(50, pg.level + levelUp),
          exp: nextExp % 1000,
        };
      });

      // B-8: 실제 전투 연쇄 연참 카운트 (자기 전력 40% 미만 파밍 방지 준수!)
      const minEligiblePower = Math.round(squad.troopsCount * 0.4);
      const prevStreak = nextStreaks[squad.id];
      const withinChainWindow = prevStreak && nowMs - prevStreak.lastBattleAtMs <= 10 * 60 * 1000;
      if (defenderPower >= minEligiblePower) {
        streakCount = (withinChainWindow ? prevStreak.count : 0) + 1;
        streakMerit = (withinChainWindow ? prevStreak.totalMerit : 0) + (sim.telemetry.meritEarned || 420);
        isMusou = streakCount >= 5 || streakMerit >= 3000;
        nextStreaks[squad.id] = {
          count: streakCount,
          totalMerit: streakMerit,
          lastBattleAtMs: nowMs,
        };
      }

      // B-7: 성채 공성(1틱 공방 임계선: 원거리 5% 이하 마무리 불가) vs 일반 영토 점령
      if (city && cityIdx >= 0) {
        const threshold = Math.max(1, Math.ceil(city.maxDurability * 0.05));
        const siegeDmg = Math.max(120, Math.round(sim.siegeDamage * 1.4));
        const rawNextDur = Math.max(0, city.currentDurability - siegeDmg);
        const isRanged = squad.troopType === "ARCHER";

        if (isRanged && rawNextDur <= threshold) {
          rangedFinalTickBlocked = true;
          const clampedDur = Math.min(city.currentDurability, threshold);
          nextCities[cityIdx] = {
            ...city,
            currentDurability: clampedDur,
            garrisonPower: Math.max(0, city.garrisonPower - sim.defenderLosses),
          };
          nextCityPatches[city.id] = {
            currentDurability: clampedDur,
            garrisonPower: nextCities[cityIdx]!.garrisonPower,
          };
          summaryToast = `🏹 성벽 5% 이하(${clampedDur}/${city.maxDurability})! 원거리로 마무리 불가 — 근접 부대를 투입하세요!`;
        } else if (rawNextDur <= 0) {
          const don = resolveCityDonationInfo(city);
          cityCapturedName = city.name;
          donationNote = `${don.recipientLabel} · ${don.itemLabel}`;
          nextCities[cityIdx] = {
            ...city,
            currentDurability: 0,
            garrisonPower: 0,
            ownerPlayerId: nextPlayer.id,
            occupiedAt: new Date(nowMs).toISOString(),
            status: "HOLDING",
          };
          nextCityPatches[city.id] = {
            currentDurability: 0,
            garrisonPower: 0,
            ownerPlayerId: nextPlayer.id,
            occupiedAt: new Date(nowMs).toISOString(),
            status: "HOLDING",
          };
          summaryToast = `👑 [${city.name}] 함락 완료! 기부 개시: ${donationNote}`;
        } else {
          nextCities[cityIdx] = {
            ...city,
            currentDurability: rawNextDur,
            garrisonPower: Math.max(0, city.garrisonPower - sim.defenderLosses),
          };
          nextCityPatches[city.id] = {
            currentDurability: rawNextDur,
            garrisonPower: nextCities[cityIdx]!.garrisonPower,
          };
          summaryToast = `⚔️ [${city.name}] 공성 승리! 성벽 내구도 -${siegeDmg} (${rawNextDur}/${city.maxDurability})`;
        }
      } else {
        // 일반 타일 점령
        nextTiles[tileIdx] = {
          ...tile,
          ownerPlayerId: nextPlayer.id,
          ownerAllianceId: nextPlayer.allianceId,
        };
        nextTilePatches[`${tile.q},${tile.r}`] = {
          ...(nextTilePatches[`${tile.q},${tile.r}`] ?? {}),
          ownerPlayerId: nextPlayer.id,
          ownerAllianceId: nextPlayer.allianceId,
        };
        const streakSuffix =
          streakCount >= 3 ? ` · 🔥 ${streakCount}연참 달성!` : "";
        summaryToast = `🏆 (${tile.q}, ${tile.r}) 점령 승리! 손실 -${sim.attackerLosses}명 · 식량+${resAdd.food}/목재+${resAdd.wood}${streakSuffix}`;
      }

      // 자동 귀환 vs 현지 주둔
      if (squad.autoReturn === false && !city) {
        nextSquads[squadIdx] = {
          ...squad,
          troopsCount: remainingTroops,
          status: "GARRISONED",
          currentQ: tile.q,
          currentR: tile.r,
        };
      } else {
        const retSec = Math.max(2, Math.min(10, Math.round(dist * 3)));
        nextSquads[squadIdx] = {
          ...squad,
          troopsCount: remainingTroops,
          status: "MARCHING",
        };
        newlySpawnedMarches.push({
          id: `guest-return-${squad.id}-${nowMs}`,
          seasonId: params.snapshot.season.id,
          playerId: nextPlayer.id,
          squadId: squad.id,
          actionType: "RETURN",
          originQ: tile.q,
          originR: tile.r,
          targetQ: nextPlayer.homeQ,
          targetR: nextPlayer.homeR,
          departedAt: new Date(nowMs).toISOString(),
          battleEndsAt: null,
          arrivesAt: new Date(nowMs + retSec * 1000).toISOString(),
          status: "MARCHING",
          battleOutcome: "VICTORY",
          commanderName,
          commanderPortraitUrl,
          commanderRarity: commanderPg?.general.rarity ?? 5,
        });
      }
    } else {
      // B-5: 패배 → 손실 상한 + 부상병 + 연참 리셋 + 6초/타일 산개 귀환!
      delete nextStreaks[squad.id];
      const returnDest = findNearestFriendlyFortOrHome(nextTiles, nextPlayer, tile.q, tile.r);
      const retDist = Math.max(1, new HexCoord(tile.q, tile.r).distanceTo(new HexCoord(returnDest.q, returnDest.r)));
      scatterReturnSec = Math.max(
        4,
        Math.min(
          18,
          calculateMarchDurationSeconds(
            new HexCoord(tile.q, tile.r),
            new HexCoord(returnDest.q, returnDest.r),
            squad.troopType,
            Math.max(1, params.snapshot.season.speedMultiplier ?? 1),
            { isDefeatReturn: true }
          )
        )
      );
      scatterOrigin = { q: tile.q, r: tile.r };
      scatterTarget = returnDest;

      nextSquads[squadIdx] = {
        ...squad,
        troopsCount: remainingTroops,
        status: "MARCHING",
      };
      newlySpawnedMarches.push({
        id: `guest-scatter-return-${squad.id}-${nowMs}`,
        seasonId: params.snapshot.season.id,
        playerId: nextPlayer.id,
        squadId: squad.id,
        actionType: "RETURN",
        originQ: tile.q,
        originR: tile.r,
        targetQ: returnDest.q,
        targetR: returnDest.r,
        departedAt: new Date(nowMs).toISOString(),
        battleEndsAt: null,
        arrivesAt: new Date(nowMs + scatterReturnSec * 1000).toISOString(),
        status: "MARCHING",
        battleOutcome: "DEFEAT",
        commanderName,
        commanderPortraitUrl,
        commanderRarity: commanderPg?.general.rarity ?? 5,
      });

      const lossPct = Math.round((sim.attackerLosses / Math.max(1, squad.troopsCount)) * 1000) / 10;
      if (city && squad.troopType === "ARCHER" && city.currentDurability <= Math.max(1, Math.ceil(city.maxDurability * 0.05))) {
        rangedFinalTickBlocked = true;
        summaryToast = `🏹 성벽 5% 이하(${city.currentDurability}/${city.maxDurability})! 원거리로 마무리 불가 — 근접 부대를 투입하세요! (손실 -${sim.attackerLosses}명)`;
      } else {
        summaryToast = `↩ (${tile.q}, ${tile.r}) 전투 패배! 손실 -${sim.attackerLosses}명(${lossPct}%) · 부상병 +${woundedAdded} · 산개 귀환(${scatterReturnSec}초, ${retDist}칸)`;
      }
    }

    events.push({
      report,
      targetQ: tile.q,
      targetR: tile.r,
      outcome: sim.outcome,
      squadId: squad.id,
      commanderName,
      commanderPortraitUrl,
      streakCount,
      streakMerit,
      isMusou,
      scatterReturnOrigin: scatterOrigin,
      scatterReturnTarget: scatterTarget,
      scatterReturnSec,
      summaryToast,
      rangedFinalTickBlocked,
      cityCapturedName,
      donationNote,
    });
  }

  return {
    snapshot: {
      ...params.snapshot,
      tiles: nextTiles,
      cities: nextCities,
      players: [...params.snapshot.players.filter((p) => p.id !== nextPlayer.id), nextPlayer],
      activeMarches: [...remainingMarches, ...newlySpawnedMarches],
      myPlayer: nextPlayer,
      myGenerals: nextGenerals,
      mySquads: nextSquads,
      myBattleReports: nextReports,
    },
    tilePatches: nextTilePatches,
    cityPatches: nextCityPatches,
    squadStreaks: nextStreaks,
    events,
    changed: true,
  };
}

function findNearestFriendlyFortOrHome(
  tiles: ReadonlyArray<HexTileEntity>,
  player: PlayerEntity,
  fromQ: number,
  fromR: number
): { readonly q: number; readonly r: number } {
  const from = new HexCoord(fromQ, fromR);
  let best = { q: player.homeQ, r: player.homeR };
  let bestDist = from.distanceTo(new HexCoord(best.q, best.r));
  for (const t of tiles) {
    if (t.ownerPlayerId === player.id && t.buildingType === "FORT") {
      const d = from.distanceTo(new HexCoord(t.q, t.r));
      if (d < bestDist) {
        bestDist = d;
        best = { q: t.q, r: t.r };
      }
    }
  }
  return best;
}

/** 게스트 행군 취소 / 2배속 귀환 */
export function guestRecallSquad(
  snapshot: WorldSnapshotDto,
  squadId: string,
  nowMs = Date.now()
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };

  const squad = snapshot.mySquads.find((s) => s.id === squadId);
  if (!squad) return { ok: false, error: "대상 부대를 찾을 수 없습니다." };

  const existingMarch = snapshot.activeMarches.find(
    (m) => m.squadId === squadId && m.playerId === player.id && m.status === "MARCHING"
  );

  if (!existingMarch && squad.status !== "GARRISONED") {
    return { ok: false, error: "이미 본성에 대기 중인 부대입니다." };
  }

  const originQ = existingMarch ? existingMarch.targetQ : squad.currentQ;
  const originR = existingMarch ? existingMarch.targetR : squad.currentR;
  const pg = snapshot.myGenerals.find((g) => g.id === squad.commanderPgId);
  const retSec = 3;

  const returnMarch: MarchEntity = {
    id: `guest-recall-${squad.id}-${nowMs}`,
    seasonId: snapshot.season.id,
    playerId: player.id,
    squadId: squad.id,
    actionType: "RETURN",
    originQ,
    originR,
    targetQ: player.homeQ,
    targetR: player.homeR,
    departedAt: new Date(nowMs).toISOString(),
    battleEndsAt: null,
    arrivesAt: new Date(nowMs + retSec * 1000).toISOString(),
    status: "MARCHING",
    commanderName: pg?.general.name ?? squad.name,
    commanderPortraitUrl: pg ? resolveGeneralPortraitUrl(pg.general) : null,
    commanderRarity: pg?.general.rarity ?? 5,
  };

  return {
    ok: true,
    snapshot: {
      ...snapshot,
      activeMarches: [
        ...snapshot.activeMarches.filter((m) => m.id !== existingMarch?.id),
        returnMarch,
      ],
      mySquads: snapshot.mySquads.map((s) =>
        s.id === squadId ? { ...s, status: "MARCHING" as const } : s
      ),
    },
    message: `${squad.name} 부대가 2배속으로 본성 귀환을 시작했습니다 (${retSec}초).`,
  };
}

/** B-6: 타일 전술 액션 (전진 막사 건설 · 망루 · 거마책 · 둔전 수확 · 소탕) */
export function guestTileAction(
  snapshot: WorldSnapshotDto,
  tilePatches: Record<string, GuestTilePatch>,
  params: {
    readonly q: number;
    readonly r: number;
    readonly action: "SWEEP" | "TUNTIAN" | "BUILD_FORT" | "BUILD_WATCHTOWER" | "BUILD_BARRICADE";
    readonly squadId?: string | null;
    readonly loungeSelection?: SeasonLoungeSelection | null;
  }
): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly summary: string;
} | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };

  const tileIdx = snapshot.tiles.findIndex((t) => t.q === params.q && t.r === params.r);
  if (tileIdx < 0) return { ok: false, error: "대상 타일을 찾을 수 없습니다." };
  const tile = snapshot.tiles[tileIdx]!;
  if (tile.ownerPlayerId !== player.id) {
    return { ok: false, error: "먼저 점령한 아군 영토에서만 수행할 수 있습니다." };
  }

  const discount = params.loungeSelection?.roleId === "ENGINEER" ? 0.75 : 1.0;
  const logisticsMult = params.loungeSelection?.roleId === "LOGISTICS" ? 1.15 : 1.0;
  const key = `${tile.q},${tile.r}`;
  let nextPlayer = { ...player };
  let nextGenerals = [...snapshot.myGenerals];
  const nextTiles = [...snapshot.tiles];
  const nextPatches = { ...tilePatches };
  let summary = "";

  if (params.action === "BUILD_FORT" || params.action === "BUILD_WATCHTOWER" || params.action === "BUILD_BARRICADE") {
    const buildingType: TileBuildingType =
      params.action === "BUILD_FORT"
        ? "FORT"
        : params.action === "BUILD_WATCHTOWER"
          ? "WATCHTOWER"
          : "BARRICADE";
    const woodCost = Math.round((params.action === "BUILD_FORT" ? 700 : 450) * discount);
    const stoneCost = Math.round((params.action === "BUILD_FORT" ? 500 : 350) * discount);
    if (nextPlayer.resources.wood < woodCost || nextPlayer.resources.stone < stoneCost) {
      return { ok: false, error: `자원이 부족합니다 (필요: 목재 ${woodCost}, 석재 ${stoneCost}).` };
    }
    nextPlayer = {
      ...nextPlayer,
      resources: {
        ...nextPlayer.resources,
        wood: nextPlayer.resources.wood - woodCost,
        stone: nextPlayer.resources.stone - stoneCost,
      },
    };
    nextTiles[tileIdx] = { ...tile, buildingType };
    nextPatches[key] = { ...(nextPatches[key] ?? {}), buildingType };
    const label =
      buildingType === "FORT" ? "전진 막사" : buildingType === "WATCHTOWER" ? "망루" : "거마책";
    summary = `⛺ (${tile.q}, ${tile.r})에 [${label}] 건설 완료! (목재 -${woodCost} · 석재 -${stoneCost})`;
  } else if (params.action === "TUNTIAN") {
    const goldCost = 40;
    if (nextPlayer.resources.gold < goldCost) {
      return { ok: false, error: "금화가 부족합니다 (필요: 40)." };
    }
    const lv = Math.max(1, tile.resourceLevel || 2);
    const gain = Math.round((1200 + lv * 500) * logisticsMult);
    const resKey: "food" | "wood" | "iron" | "stone" =
      tile.resourceType === "WOOD"
        ? "wood"
        : tile.resourceType === "IRON"
          ? "iron"
          : tile.resourceType === "STONE"
            ? "stone"
            : "food";
    nextPlayer = {
      ...nextPlayer,
      resources: {
        ...nextPlayer.resources,
        gold: nextPlayer.resources.gold - goldCost,
        [resKey]: Math.min(nextPlayer.storageCap, nextPlayer.resources[resKey] + gain),
      },
    };
    const krMap = { food: "식량", wood: "목재", iron: "철광", stone: "석재" };
    summary = `🌾 둔전 수확 완료! ${krMap[resKey]} +${gain.toLocaleString()} (금화 -40)`;
  } else {
    // SWEEP
    const squad = snapshot.mySquads.find((s) => s.id === params.squadId) ?? snapshot.mySquads[0];
    const lv = Math.max(1, tile.resourceLevel || 2);
    const tpGain = lv * 15;
    const foodGain = Math.round(600 * logisticsMult);
    nextPlayer = {
      ...nextPlayer,
      tacticPoints: nextPlayer.tacticPoints + tpGain,
      resources: {
        ...nextPlayer.resources,
        food: Math.min(nextPlayer.storageCap, nextPlayer.resources.food + foodGain),
      },
    };
    if (squad) {
      const mIds = new Set(
        [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId].filter((id): id is string => Boolean(id))
      );
      nextGenerals = nextGenerals.map((pg) =>
        mIds.has(pg.id)
          ? {
              ...pg,
              stamina: Math.max(0, pg.stamina - 15),
              exp: (pg.exp + 280) % 1000,
              level: Math.min(50, pg.level + (pg.exp + 280 >= 1000 ? 1 : 0)),
            }
          : pg
      );
    }
    summary = `⚔️ (${tile.q}, ${tile.r}) 소탕 완료! 전법점 +${tpGain} · 식량 +${foodGain} · 장수 EXP 획득`;
  }

  return {
    ok: true,
    snapshot: {
      ...snapshot,
      tiles: nextTiles,
      players: [...snapshot.players.filter((p) => p.id !== nextPlayer.id), nextPlayer],
      myPlayer: nextPlayer,
      myGenerals: nextGenerals,
    },
    tilePatches: nextPatches,
    summary,
  };
}

/** 영토 포기 */
export function guestAbandonTile(
  snapshot: WorldSnapshotDto,
  tilePatches: Record<string, GuestTilePatch>,
  q: number,
  r: number
): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
} | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  const idx = snapshot.tiles.findIndex((t) => t.q === q && t.r === r);
  if (idx < 0) return { ok: false, error: "타일을 찾을 수 없습니다." };
  const tile = snapshot.tiles[idx]!;
  if (tile.ownerPlayerId !== player.id) {
    return { ok: false, error: "아군 영토만 포기할 수 있습니다." };
  }
  const nextTiles = [...snapshot.tiles];
  nextTiles[idx] = { ...tile, ownerPlayerId: null, ownerAllianceId: null, buildingType: undefined };
  const nextPatches = {
    ...tilePatches,
    [`${q},${r}`]: { ownerPlayerId: null, ownerAllianceId: null, buildingType: undefined },
  };
  return {
    ok: true,
    snapshot: { ...snapshot, tiles: nextTiles },
    tilePatches: nextPatches,
  };
}

/** 징병 */
export function guestRecruitTroops(
  snapshot: WorldSnapshotDto,
  amount: number
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  const room = Math.max(0, player.maxReserveTroops - player.reserveTroops);
  const actual = Math.max(0, Math.min(room, Math.round(amount)));
  if (actual <= 0) return { ok: false, error: "예비병 상한에 도달했습니다." };
  const foodCost = actual * 2;
  const woodCost = Math.round(actual * 1.2);
  const ironCost = Math.round(actual * 1.2);
  if (
    player.resources.food < foodCost ||
    player.resources.wood < woodCost ||
    player.resources.iron < ironCost
  ) {
    return { ok: false, error: "징병 자원이 부족합니다." };
  }
  const nextPlayer: PlayerEntity = {
    ...player,
    reserveTroops: player.reserveTroops + actual,
    resources: {
      ...player.resources,
      food: player.resources.food - foodCost,
      wood: player.resources.wood - woodCost,
      iron: player.resources.iron - ironCost,
    },
  };
  return {
    ok: true,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
    },
    message: `예비병 +${actual.toLocaleString()}명 징병 완료! (식량 -${foodCost} · 목재 -${woodCost} · 철광 -${ironCost})`,
  };
}

/** 부상병 치료 */
export function guestHealWounded(
  snapshot: WorldSnapshotDto,
  amount: number
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  const wounded = player.woundedTroops ?? 0;
  const healed = Math.max(0, Math.min(wounded, Math.round(amount)));
  if (healed <= 0) return { ok: false, error: "치료할 부상병이 없습니다." };
  const foodSpent = getHealWoundedFoodCost(healed);
  if (player.resources.food < foodSpent) {
    return { ok: false, error: "치료에 필요한 식량이 부족합니다." };
  }
  const nextPlayer: PlayerEntity = {
    ...player,
    woundedTroops: wounded - healed,
    reserveTroops: Math.min(player.maxReserveTroops, player.reserveTroops + healed),
    resources: { ...player.resources, food: player.resources.food - foodSpent },
  };
  return {
    ok: true,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
    },
    message: `의관 치료 완료! 부상병 ${healed.toLocaleString()}명 복귀 (식량 -${foodSpent.toLocaleString()})`,
  };
}

/** 본성 건물 증축 */
export function guestUpgradeBuilding(
  snapshot: WorldSnapshotDto,
  buildingKey: BuildingKey
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  const curLv = player.buildings[buildingKey] ?? 1;
  const woodCost = curLv * 450;
  const stoneCost = curLv * 400;
  const ironCost = curLv * 250;
  if (
    player.resources.wood < woodCost ||
    player.resources.stone < stoneCost ||
    player.resources.iron < ironCost
  ) {
    return { ok: false, error: `자원이 부족합니다 (목재 ${woodCost} · 석재 ${stoneCost} · 철광 ${ironCost}).` };
  }
  const nextLv = curLv + 1;
  const nextPlayer: PlayerEntity = {
    ...player,
    buildings: { ...player.buildings, [buildingKey]: nextLv },
    fameMaxTiles: buildingKey === "hall" ? player.fameMaxTiles + 3 : player.fameMaxTiles,
    maxReserveTroops: buildingKey === "barracks" ? player.maxReserveTroops + 400 : player.maxReserveTroops,
    storageCap: buildingKey === "warehouse" ? player.storageCap + 20000 : player.storageCap,
    resources: {
      ...player.resources,
      wood: player.resources.wood - woodCost,
      stone: player.resources.stone - stoneCost,
      iron: player.resources.iron - ironCost,
    },
  };
  return {
    ok: true,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
    },
    message: `건물 [${buildingKey}] Lv.${nextLv} 증축 완료!`,
  };
}

/** 시장 교역 (B-7: 시장 레벨 교환율 실제 반영) */
export function guestMarketTrade(
  snapshot: WorldSnapshotDto,
  params: {
    readonly sellType: "FOOD" | "WOOD" | "IRON" | "STONE";
    readonly buyType: "FOOD" | "WOOD" | "IRON" | "STONE";
    readonly sellAmount: number;
    readonly castleExtraLevels?: Partial<CastleExtraLevels> | null;
  }
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  if (params.sellType === params.buyType) return { ok: false, error: "서로 다른 자원을 선택하세요." };
  const keyMap = { FOOD: "food", WOOD: "wood", IRON: "iron", STONE: "stone" } as const;
  const sKey = keyMap[params.sellType];
  const bKey = keyMap[params.buyType];
  const sellAmt = Math.max(100, Math.round(params.sellAmount));
  if (player.resources[sKey] < sellAmt) return { ok: false, error: "판매할 자원이 부족합니다." };
  const marketLv = getCastleBuildingLevel(player, "market", params.castleExtraLevels);
  const ratio = getMarketExchangeRatio(marketLv);
  const bought = Math.round(sellAmt * ratio);
  const nextPlayer: PlayerEntity = {
    ...player,
    resources: {
      ...player.resources,
      [sKey]: player.resources[sKey] - sellAmt,
      [bKey]: Math.min(player.storageCap, player.resources[bKey] + bought),
    },
  };
  return {
    ok: true,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
    },
    message: `시장(Lv.${marketLv} · ${Math.round(ratio * 100)}%) 교역 완료! (${sellAmt.toLocaleString()} → ${bought.toLocaleString()})`,
  };
}

/** 장수 강화/전법 장착 */
export function guestUpgradeGeneral(
  snapshot: WorldSnapshotDto,
  params: {
    readonly pgId: string;
    readonly tactic1: string | null;
    readonly tactic2: string | null;
    readonly addMight: number;
    readonly addIntellect: number;
    readonly addLeadership: number;
    readonly addSpeed: number;
  }
): { readonly ok: true; readonly snapshot: WorldSnapshotDto } {
  const nextGenerals = snapshot.myGenerals.map((pg) =>
    pg.id === params.pgId
      ? {
          ...pg,
          equippedTactic1: params.tactic1,
          equippedTactic2: params.tactic2,
          bonusMight: (pg.bonusMight ?? 0) + params.addMight,
          bonusIntellect: (pg.bonusIntellect ?? 0) + params.addIntellect,
          bonusLeadership: (pg.bonusLeadership ?? 0) + params.addLeadership,
          bonusSpeed: (pg.bonusSpeed ?? 0) + params.addSpeed,
        }
      : pg
  );
  return { ok: true, snapshot: { ...snapshot, myGenerals: nextGenerals } };
}

/** 치세 정책 변경 */
export function guestSetPolicy(snapshot: WorldSnapshotDto, policyCode: PolicyCode): WorldSnapshotDto {
  const player = snapshot.myPlayer;
  if (!player) return snapshot;
  const nextPlayer: PlayerEntity = { ...player, policyCode };
  return {
    ...snapshot,
    myPlayer: nextPlayer,
    players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
  };
}

/** 북마크 저장 · 징세 · 정찰 · 야전 보급 · 채팅 · 배속 */
export function guestSimplePlayerMutation(
  snapshot: WorldSnapshotDto,
  updater: (player: PlayerEntity) => PlayerEntity
): WorldSnapshotDto {
  const player = snapshot.myPlayer;
  if (!player) return snapshot;
  const nextPlayer = updater(player);
  return {
    ...snapshot,
    myPlayer: nextPlayer,
    players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
  };
}

export function guestSaveBookmarks(
  snapshot: WorldSnapshotDto,
  bookmarks: ReadonlyArray<MapBookmark>
): WorldSnapshotDto {
  return guestSimplePlayerMutation(snapshot, (p) => ({ ...p, bookmarks }));
}

export function guestFieldSupply(
  snapshot: WorldSnapshotDto,
  squadId: string
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  const squad = snapshot.mySquads.find((s) => s.id === squadId);
  if (!squad) return { ok: false, error: "대상 부대를 찾을 수 없습니다." };
  const need = Math.max(0, squad.maxTroops - squad.troopsCount);
  const fill = Math.min(need, player.reserveTroops);
  const nextSquads = snapshot.mySquads.map((s) =>
    s.id === squadId ? { ...s, troopsCount: s.troopsCount + fill } : s
  );
  const memberIds = new Set(
    [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId].filter((id): id is string => Boolean(id))
  );
  const nextGenerals = snapshot.myGenerals.map((pg) =>
    memberIds.has(pg.id) ? { ...pg, stamina: PLAYER_LOOP_NUMBERS.MAX_STAMINA } : pg
  );
  const nextPlayer: PlayerEntity = {
    ...player,
    reserveTroops: player.reserveTroops - fill,
  };
  return {
    ok: true,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
      myGenerals: nextGenerals,
      mySquads: nextSquads,
    },
    message: `⛺ 야전 막사 보급 완료! 병력 +${fill}명 · 체력 100 회복`,
  };
}

/** 루프 자원 소비/획득을 게스트 실제 PlayerEntity 자원에 직접 반영 */
export function guestApplyResourceDelta(
  snapshot: WorldSnapshotDto,
  delta: Partial<{ readonly food: number; readonly wood: number; readonly iron: number; readonly stone: number; readonly gold: number }>
): WorldSnapshotDto {
  return guestSimplePlayerMutation(snapshot, (p) => ({
    ...p,
    resources: {
      food: Math.max(0, Math.min(p.storageCap, p.resources.food + (delta.food ?? 0))),
      wood: Math.max(0, Math.min(p.storageCap, p.resources.wood + (delta.wood ?? 0))),
      iron: Math.max(0, Math.min(p.storageCap, p.resources.iron + (delta.iron ?? 0))),
      stone: Math.max(0, Math.min(p.storageCap, p.resources.stone + (delta.stone ?? 0))),
      gold: Math.max(0, p.resources.gold + (delta.gold ?? 0)),
    },
  }));
}

/** 루프 도로 건설 시 실제 타일에도 도로(`isRoad: true`) 반영 */
export function guestMarkRoadTilesNearHome(
  snapshot: WorldSnapshotDto,
  tilePatches: Record<string, GuestTilePatch>,
  roadTileCount: number
): { readonly snapshot: WorldSnapshotDto; readonly tilePatches: Record<string, GuestTilePatch> } {
  const player = snapshot.myPlayer;
  if (!player || roadTileCount <= 0) return { snapshot, tilePatches };

  const home = new HexCoord(player.homeQ, player.homeR);
  const candidates = snapshot.tiles
    .filter(
      (t) =>
        !t.isRoad &&
        !t.cityId &&
        isPassableTerrain(t.terrain) &&
        home.distanceTo(new HexCoord(t.q, t.r)) >= 2 &&
        home.distanceTo(new HexCoord(t.q, t.r)) <= 6
    )
    .sort((a, b) => home.distanceTo(new HexCoord(a.q, a.r)) - home.distanceTo(new HexCoord(b.q, b.r)))
    .slice(0, roadTileCount);

  const pickedKeys = new Set(candidates.map((t) => `${t.q},${t.r}`));
  const nextPatches = { ...tilePatches };
  const nextTiles = snapshot.tiles.map((t) => {
    const key = `${t.q},${t.r}`;
    if (!pickedKeys.has(key)) return t;
    nextPatches[key] = { ...(nextPatches[key] ?? {}), ownerPlayerId: player.id, isRoad: true };
    return { ...t, ownerPlayerId: player.id, isRoad: true };
  });

  return {
    snapshot: { ...snapshot, tiles: nextTiles },
    tilePatches: nextPatches,
  };
}

/** B-6~8: 내성 6종 건물 업그레이드 개시 (90초 이하 대기 · 대기 중 다른 결정 가능) */
export function guestStartCastleUpgrade(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly extraLevels: CastleExtraLevels;
  readonly activeUpgrade: ActiveCastleUpgrade | null;
  readonly buildingKey: CastleSixBuildingKey;
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly activeUpgrade: ActiveCastleUpgrade;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const { snapshot, extraLevels, activeUpgrade, buildingKey } = params;
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  if (activeUpgrade) {
    return {
      ok: false,
      error: "이미 증축 중인 건물이 있습니다. 완료 대기하거나 자원으로 즉시완료 후 진행하세요.",
    };
  }
  const curLv = getCastleBuildingLevel(player, buildingKey, extraLevels);
  if (curLv >= 10) return { ok: false, error: "이미 최대 레벨(Lv.10)입니다." };
  const plan = getCastleBuildingUpgradePlan(buildingKey, curLv);
  if (
    player.resources.food < plan.food ||
    player.resources.wood < plan.wood ||
    player.resources.iron < plan.iron ||
    player.resources.stone < plan.stone
  ) {
    return {
      ok: false,
      error: `증축 자원이 부족합니다 (식 ${plan.food} · 목 ${plan.wood} · 철 ${plan.iron} · 석 ${plan.stone}).`,
    };
  }
  const nowMs = params.nowMs ?? Date.now();
  const speedMult = Math.max(1, snapshot.season.speedMultiplier ?? 1);
  const actualDurationSec = Math.max(4, Math.min(90, Math.round(plan.durationSec / Math.min(speedMult, 5))));
  const nextUpgrade: ActiveCastleUpgrade = {
    buildingKey,
    fromLevel: curLv,
    targetLevel: curLv + 1,
    startedAtMs: nowMs,
    endsAtMs: nowMs + actualDurationSec * 1000,
  };
  const nextPlayer: PlayerEntity = {
    ...player,
    resources: {
      ...player.resources,
      food: player.resources.food - plan.food,
      wood: player.resources.wood - plan.wood,
      iron: player.resources.iron - plan.iron,
      stone: player.resources.stone - plan.stone,
    },
  };
  return {
    ok: true,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
    },
    activeUpgrade: nextUpgrade,
    message: `내성 증축 개시! Lv.${curLv + 1} 완료까지 ${actualDurationSec}초 (대기 중 출진·직업·동맹 결정 가능)`,
  };
}

/** B-7: 내성 6종 건물 업그레이드 완료 및 효과 실제 반영 */
export function guestCompleteCastleUpgrade(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly extraLevels: CastleExtraLevels;
  readonly upgrade: ActiveCastleUpgrade;
}): {
  readonly snapshot: WorldSnapshotDto;
  readonly extraLevels: CastleExtraLevels;
  readonly message: string;
} {
  const { snapshot, extraLevels, upgrade } = params;
  const player = snapshot.myPlayer;
  if (!player) return { snapshot, extraLevels, message: "플레이어 없음" };

  const key = upgrade.buildingKey;
  const nextLv = upgrade.targetLevel;
  let nextExtra = { ...extraLevels };
  let nextPlayer: PlayerEntity = { ...player };

  if (key === "academy") {
    nextExtra = { ...nextExtra, academy: nextLv };
    nextPlayer = {
      ...nextPlayer,
      buildings: { ...nextPlayer.buildings, lumber: nextLv },
      academyTech: {
        farming: nextPlayer.academyTech?.farming ?? 1,
        warehouse: nextPlayer.academyTech?.warehouse ?? 1,
        command: nextPlayer.academyTech?.command ?? 1,
        offense: nextPlayer.academyTech?.offense ?? 1,
        defense: nextPlayer.academyTech?.defense ?? 1,
        medicine: nextPlayer.academyTech?.medicine ?? 1,
      },
    };
  } else if (key === "market") {
    nextExtra = { ...nextExtra, market: nextLv };
    nextPlayer = {
      ...nextPlayer,
      buildings: { ...nextPlayer.buildings, quarry: nextLv },
    };
  } else {
    nextPlayer = {
      ...nextPlayer,
      buildings: { ...nextPlayer.buildings, [key]: nextLv },
      fameMaxTiles: key === "hall" ? nextPlayer.fameMaxTiles + 3 : nextPlayer.fameMaxTiles,
      maxReserveTroops:
        key === "barracks" ? nextPlayer.maxReserveTroops + 400 : nextPlayer.maxReserveTroops,
      storageCap: key === "warehouse" ? nextPlayer.storageCap + 20000 : nextPlayer.storageCap,
    };
  }

  const labelMap: Record<CastleSixBuildingKey, string> = {
    hall: "군왕전 (영지 상한 +3 · 번영 상승)",
    barracks: "병영 (예비병 상한 +400)",
    academy: "연구소 (행군·도로 속도 상승)",
    wall: "성벽 (본성 수비력 +120)",
    warehouse: "창고 (자원 보관 상한 +20,000)",
    market: `시장 (교환율 ${Math.round(getMarketExchangeRatio(nextLv) * 100)}%)`,
  };

  return {
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
    },
    extraLevels: nextExtra,
    message: `🏛️ ${labelMap[key]} Lv.${nextLv} 증축 완료! 효과가 즉시 반영되었습니다.`,
  };
}

/** B-8: 자원 소비로만 업그레이드 즉시완료 (유료 재화 0원) */
export function guestInstantFinishCastleUpgrade(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly extraLevels: CastleExtraLevels;
  readonly activeUpgrade: ActiveCastleUpgrade | null;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly extraLevels: CastleExtraLevels;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const { snapshot, extraLevels, activeUpgrade } = params;
  const player = snapshot.myPlayer;
  if (!player || !activeUpgrade) return { ok: false, error: "진행 중인 증축이 없습니다." };

  const plan = getCastleBuildingUpgradePlan(activeUpgrade.buildingKey, activeUpgrade.fromLevel);
  if (
    player.resources.wood < plan.instantFinishWood ||
    player.resources.stone < plan.instantFinishStone
  ) {
    return {
      ok: false,
      error: `즉시완료 자원이 부족합니다 (목재 ${plan.instantFinishWood} · 석재 ${plan.instantFinishStone}).`,
    };
  }
  const spentPlayer: PlayerEntity = {
    ...player,
    resources: {
      ...player.resources,
      wood: player.resources.wood - plan.instantFinishWood,
      stone: player.resources.stone - plan.instantFinishStone,
    },
  };
  const completed = guestCompleteCastleUpgrade({
    snapshot: {
      ...snapshot,
      myPlayer: spentPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), spentPlayer],
    },
    extraLevels,
    upgrade: activeUpgrade,
  });
  return {
    ok: true,
    snapshot: completed.snapshot,
    extraLevels: completed.extraLevels,
    message: `⚡ 자원 소비 즉시완료(목 -${plan.instantFinishWood} · 석 -${plan.instantFinishStone})! ${completed.message}`,
  };
}

/** C-11: 역할 변경 (쿨다운 적용 · 라운지·랭킹·직업 화면 단일 출처 동기화) */
export function guestChangeProfessionRole(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly currentLounge: SeasonLoungeSelection | null;
  readonly nextRoleId: SeasonRoleId;
  readonly lastChangedAtMs: number | null;
  readonly professionTiers: ProfessionTierLevels;
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly loungeSelection: SeasonLoungeSelection;
  readonly changedAtMs: number;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const nowMs = params.nowMs ?? Date.now();
  const player = params.snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };

  const currentRole = params.currentLounge?.roleId ?? "VANGUARD";
  if (currentRole === params.nextRoleId && params.currentLounge) {
    return { ok: false, error: "이미 선택된 역할입니다." };
  }
  const remSec = getRoleChangeRemainingSeconds(params.lastChangedAtMs, nowMs);
  if (remSec > 0) {
    return { ok: false, error: `역할 변경 쿨다운이 ${remSec}초 남았습니다.` };
  }

  const factionId = params.currentLounge?.factionId ?? "SHU";
  const factionSpec = getSeasonFactionSpec(factionId);
  const roleSpec = getSeasonRoleSpec(params.nextRoleId);
  const nextLounge: SeasonLoungeSelection = {
    factionId,
    roleId: params.nextRoleId,
    starterGeneralCode: params.currentLounge?.starterGeneralCode ?? "ZHAO_YUN",
    selectedAtIso: new Date(nowMs).toISOString(),
  };

  const mods = resolveActiveProfessionModifiers(params.nextRoleId, params.professionTiers);
  const nextPlayer: PlayerEntity = {
    ...player,
    nickname: `[${factionSpec.shortName}·${roleSpec.name}] 게스트 군주`,
    reserveTroops: Math.min(
      player.maxReserveTroops,
      player.reserveTroops + (params.nextRoleId === "DEFENDER" ? mods.defenderReserveBonus : 0)
    ),
  };

  const nextSquads = params.snapshot.mySquads.map((sq, idx) => {
    if (idx !== 0) return sq;
    const baseMax = PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER + mods.vanguardExtraTroops;
    return {
      ...sq,
      maxTroops: Math.max(PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER, baseMax),
    };
  });

  return {
    ok: true,
    snapshot: {
      ...params.snapshot,
      myPlayer: nextPlayer,
      players: [...params.snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
      mySquads: nextSquads,
    },
    loungeSelection: nextLounge,
    changedAtMs: nowMs,
    message: `🎖️ 역할을 [${roleSpec.name}] (${roleSpec.badgeLabel})으로 변경했습니다! 라운지·랭킹·직업 화면이 동기화되었습니다.`,
  };
}

/** C-10: 직업 전문화 단계 승급 (1→2→3단계) */
export function guestUpgradeProfessionTier(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly roleId: SeasonRoleId;
  readonly professionTiers: ProfessionTierLevels;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly professionTiers: ProfessionTierLevels;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const player = params.snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };

  const curTier = params.professionTiers[params.roleId] ?? 1;
  if (curTier >= MAX_PROFESSION_TIER) {
    return { ok: false, error: "이미 최고 전문화 단계(3단계)입니다." };
  }
  const tree = PROFESSION_ROLE_TREES.find((t) => t.roleId === params.roleId);
  const nextNode = tree?.nodes.find((n) => n.tier === curTier + 1);
  if (!tree || !nextNode) return { ok: false, error: "전문화 정보를 찾을 수 없습니다." };

  if (
    player.resources.wood < nextNode.upgradeWoodCost ||
    player.resources.iron < nextNode.upgradeIronCost
  ) {
    return {
      ok: false,
      error: `전문화 승급 자원이 부족합니다 (목재 ${nextNode.upgradeWoodCost} · 철광 ${nextNode.upgradeIronCost}).`,
    };
  }

  const nextTier = (curTier + 1) as 1 | 2 | 3;
  const nextTiers: ProfessionTierLevels = { ...params.professionTiers, [params.roleId]: nextTier };
  const nextPlayer: PlayerEntity = {
    ...player,
    resources: {
      ...player.resources,
      wood: player.resources.wood - nextNode.upgradeWoodCost,
      iron: player.resources.iron - nextNode.upgradeIronCost,
    },
  };

  return {
    ok: true,
    snapshot: {
      ...params.snapshot,
      myPlayer: nextPlayer,
      players: [...params.snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
    },
    professionTiers: nextTiers,
    message: `✨ [${tree.name}] ${nextNode.title} 승급 완료! (${nextNode.effectLabel})`,
  };
}

/** D-12: 게스트 로컬 동맹 창설 */
export function guestCreateAlliance(
  snapshot: WorldSnapshotDto,
  params: { readonly name: string; readonly tag: string; readonly bannerColor: string }
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  if (player.allianceId) return { ok: false, error: "이미 동맹에 가입되어 있습니다. 먼저 탈퇴하세요." };

  const allianceId = `guest-ally-custom-${Date.now()}`;
  const created: AllianceEntity = {
    id: allianceId,
    seasonId: snapshot.season.id,
    name: params.name.trim(),
    tag: params.tag.trim().slice(0, 4),
    bannerColor: params.bannerColor,
    leaderPlayerId: player.id,
    totalDonatedKrw: 0,
    memberCount: 1,
    notice: `[${params.tag}] ${params.name} 동맹이 창설되었습니다!`,
  };
  const nextPlayer: PlayerEntity = { ...player, allianceId };
  return {
    ok: true,
    snapshot: {
      ...snapshot,
      alliances: [created, ...snapshot.alliances],
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
    },
    message: `[${created.tag}] ${created.name} 동맹을 창설했습니다! (로컬 저장)`,
  };
}

/** D-12: 게스트 로컬 동맹 가입 */
export function guestJoinAlliance(
  snapshot: WorldSnapshotDto,
  allianceId: string
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  const target = snapshot.alliances.find((a) => a.id === allianceId);
  if (!target) return { ok: false, error: "동맹을 찾을 수 없습니다." };

  const nextAlliances = snapshot.alliances.map((a) => {
    if (a.id === player.allianceId && a.id !== allianceId) {
      return { ...a, memberCount: Math.max(1, a.memberCount - 1) };
    }
    if (a.id === allianceId && player.allianceId !== allianceId) {
      return { ...a, memberCount: a.memberCount + 1 };
    }
    return a;
  });
  const nextPlayer: PlayerEntity = { ...player, allianceId };
  const joinNotice: ChatMessageEntity = {
    id: `guest-ally-join-${Date.now()}`,
    seasonId: snapshot.season.id,
    channel: "ALLIANCE",
    allianceId,
    senderPlayerId: player.id,
    senderNickname: player.nickname,
    senderTag: target.tag,
    message: `[${target.name}] 동맹에 합류했습니다! 집결 좌표 (20, 20) 확인 바랍니다.`,
    createdAt: new Date().toISOString(),
  };

  return {
    ok: true,
    snapshot: {
      ...snapshot,
      alliances: nextAlliances,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
      chatMessages: [...snapshot.chatMessages, joinNotice],
    },
    message: `[${target.tag}] ${target.name} 동맹에 가입했습니다!`,
  };
}

/** D-12: 게스트 로컬 동맹 탈퇴 */
export function guestLeaveAlliance(
  snapshot: WorldSnapshotDto
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player || !player.allianceId) return { ok: false, error: "가입된 동맹이 없습니다." };
  const oldId = player.allianceId;
  const nextAlliances = snapshot.alliances.map((a) =>
    a.id === oldId ? { ...a, memberCount: Math.max(1, a.memberCount - 1) } : a
  );
  const nextPlayer: PlayerEntity = { ...player, allianceId: null };
  return {
    ok: true,
    snapshot: {
      ...snapshot,
      alliances: nextAlliances,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
    },
    message: "동맹에서 탈퇴했습니다.",
  };
}

/** D-13 · D-14: 게스트 동맹 집결 생성 (실제 부대 출진 이동 + 동맹 채팅 집결 공지 게시!) */
export function guestCreateRally(
  snapshot: WorldSnapshotDto,
  params: {
    readonly squadId: string;
    readonly targetQ: number;
    readonly targetR: number;
    readonly targetName: string;
    readonly targetCityId?: string | null;
    readonly loungeSelection?: SeasonLoungeSelection | null;
    readonly castleExtraLevels?: Partial<CastleExtraLevels> | null;
    readonly professionTiers?: Partial<ProfessionTierLevels> | null;
    readonly nowMs?: number;
  }
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  if (!player.allianceId) return { ok: false, error: "먼저 동맹에 가입해야 집결을 소집할 수 있습니다." };
  const myAlliance = snapshot.alliances.find((a) => a.id === player.allianceId);
  const squad = snapshot.mySquads.find((s) => s.id === params.squadId);
  if (!squad) return { ok: false, error: "집결에 투입할 부대를 찾을 수 없습니다." };

  const nowMs = params.nowMs ?? Date.now();
  const dispatched = guestDispatchMarch(snapshot, {
    squadId: squad.id,
    targetQ: params.targetQ,
    targetR: params.targetR,
    autoReturn: true,
    loungeSelection: params.loungeSelection,
    castleExtraLevels: params.castleExtraLevels,
    professionTiers: params.professionTiers,
    nowMs,
  });
  if (!dispatched.ok) return dispatched;

  const rally: AllianceRallyEntity = {
    id: `guest-rally-${nowMs}`,
    seasonId: snapshot.season.id,
    allianceId: player.allianceId,
    allianceTag: myAlliance?.tag ?? "동맹",
    leaderPlayerId: player.id,
    leaderNickname: player.nickname,
    targetQ: params.targetQ,
    targetR: params.targetR,
    targetName: params.targetName,
    targetBossId: null,
    targetCityId: params.targetCityId ?? null,
    launchesAt: new Date(nowMs + 120_000).toISOString(),
    status: "GATHERING",
    totalTroops: squad.troopsCount,
    memberCount: 1,
    memberPlayerIds: [player.id],
  };

  const noticeMsg: ChatMessageEntity = {
    id: `guest-rally-notice-${nowMs}`,
    seasonId: snapshot.season.id,
    channel: "ALLIANCE",
    allianceId: player.allianceId,
    senderPlayerId: player.id,
    senderNickname: player.nickname,
    senderTag: myAlliance?.tag ?? "동맹",
    message: `[집결 공지] ${params.targetName} (${params.targetQ}, ${params.targetR}) 합동 집결 개시! 부대 ${squad.name} 출진 완료.`,
    createdAt: new Date(nowMs).toISOString(),
  };

  return {
    ok: true,
    snapshot: {
      ...dispatched.snapshot,
      activeRallies: [rally, ...dispatched.snapshot.activeRallies],
      chatMessages: [...dispatched.snapshot.chatMessages, noticeMsg],
    },
    message: `🚩 [${params.targetName}] 동맹 집결 개시! 부대 출진 및 동맹 채팅 공지가 등록되었습니다.`,
  };
}

/** D-13 · D-14: 게스트 동맹 집결 참가 (실제 부대 목표 이동 + 동맹 채팅 공지 게시!) */
export function guestJoinRally(
  snapshot: WorldSnapshotDto,
  params: {
    readonly rallyId: string;
    readonly squadId: string;
    readonly loungeSelection?: SeasonLoungeSelection | null;
    readonly castleExtraLevels?: Partial<CastleExtraLevels> | null;
    readonly professionTiers?: Partial<ProfessionTierLevels> | null;
    readonly nowMs?: number;
  }
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  const rally = snapshot.activeRallies.find((r) => r.id === params.rallyId);
  if (!rally) return { ok: false, error: "참가할 집결을 찾을 수 없습니다." };
  const squad = snapshot.mySquads.find((s) => s.id === params.squadId);
  if (!squad) return { ok: false, error: "참가할 부대를 찾을 수 없습니다." };

  const nowMs = params.nowMs ?? Date.now();
  const dispatched = guestDispatchMarch(snapshot, {
    squadId: squad.id,
    targetQ: rally.targetQ,
    targetR: rally.targetR,
    autoReturn: true,
    loungeSelection: params.loungeSelection,
    castleExtraLevels: params.castleExtraLevels,
    professionTiers: params.professionTiers,
    nowMs,
  });
  if (!dispatched.ok) return dispatched;

  const alreadyJoined = rally.memberPlayerIds.includes(player.id);
  const nextRallies = dispatched.snapshot.activeRallies.map((r) =>
    r.id === rally.id
      ? {
          ...r,
          totalTroops: r.totalTroops + squad.troopsCount,
          memberCount: alreadyJoined ? r.memberCount : r.memberCount + 1,
          memberPlayerIds: alreadyJoined ? r.memberPlayerIds : [...r.memberPlayerIds, player.id],
        }
      : r
  );

  const myAlliance = snapshot.alliances.find((a) => a.id === (player.allianceId ?? rally.allianceId));
  const joinNotice: ChatMessageEntity = {
    id: `guest-rally-join-${nowMs}`,
    seasonId: snapshot.season.id,
    channel: "ALLIANCE",
    allianceId: player.allianceId ?? rally.allianceId,
    senderPlayerId: player.id,
    senderNickname: player.nickname,
    senderTag: myAlliance?.tag ?? rally.allianceTag,
    message: `[집결 공지] ${squad.name}(${squad.troopsCount.toLocaleString()}명)이 ${rally.targetName} (${rally.targetQ}, ${rally.targetR}) 집결에 참가 출진했습니다!`,
    createdAt: new Date(nowMs).toISOString(),
  };

  return {
    ok: true,
    snapshot: {
      ...dispatched.snapshot,
      activeRallies: nextRallies,
      chatMessages: [...dispatched.snapshot.chatMessages, joinNotice],
    },
    message: `🚩 [${rally.targetName}] 집결 참가 완료! ${squad.name}이 (${rally.targetQ}, ${rally.targetR})로 실제 이동합니다 (${dispatched.durationSec}초).`,
  };
}
