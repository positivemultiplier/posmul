/**
 * @deprecated FREEZE (2026-12-29 SLG 사업부 단일 엔진 헌법)
 * - 신규 기능 및 밸런스 규칙은 이 파일에 추가하지 않고 `domain/services` (SSOT) + 실서버 `application/use-cases` 단일 엔진에만 구현합니다.
 * - 이 파일은 기존 단위 테스트 및 완전 오프라인/비로그인 데모 폴백 용도로만 동결 유지합니다.
 */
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
  TileCaptureProgressEntity,
  WorldFloatingTextEvent,
} from "@/domain/entities/game-models";
import { simulateBattleWithV3 } from "@/domain/services/combat-v3-battle-adapter";
import { calculateHoldConfirmedAtWithNightFreeze } from "@/domain/services/season-clock.service";
import {
  buildEnemyCastleDefenseOrder,
  buildServerCastleFallMutationPlan,
  calculateEnemyCastleMaxDurability,
  estimateEnemyCastleSiegeDamage,
  executeEnemyCastleAssaultSequence,
  findEnemyHomeCastleAtCoord,
  validateEnemyCastleAssaultAdjacency,
} from "@/domain/services/castle-assault-policy";
import {
  BARRACKS_RESERVE_TROOPS_PER_LEVEL,
  calculateSquadMaxTroopsBreakdown,
  recalculateSquadsMaxTroops,
  TROOPS_PER_BARRACKS_LEVEL,
} from "@/domain/services/troop-capacity-policy";
import {
  getCastleBuildingLevel,
  getCastleBuildingUpgradePlan,
  getEffectiveCastleUpgradeDurationSeconds,
  getMarketExchangeRatio,
  resolveStorageCapBreakdown,
  type ActiveCastleUpgrade,
  type CastleExtraLevels,
  type CastleSixBuildingKey,
} from "@/domain/services/castle-buildings-policy";
import {
  ALLIANCE_STRATAGEMS,
  ALLIANCE_STRATAGEM_CONTRIBUTION_COST,
  EMPTY_EVENT_LEDGER,
  EXPEDITION_SITES,
  evaluateSeasonEvents,
  getExpeditionRemainingCount,
  getMarchCancelRefundInfo,
  getStratagemSharedCooldownSec,
  previewExpeditionChoiceOutcomes,
  SEASON_DAY_EVENTS,
  type ActiveExpeditionRun,
  type ActiveStratagemEffect,
  type AllianceStratagemId,
  type EnemyResponseMode,
  type EventActionLedger,
  type EventActionLedgerByDay,
  type ExpeditionChoiceMode,
  type ExpeditionDayUsageState,
  type ExpeditionSiteId,
  type IncomingEnemyMarch,
  type SeasonEventId,
} from "@/domain/services/operations-and-events-policy";
import {
  addResourceRespectingCap,
  computeSyncedResources,
} from "@/domain/services/resource-sync.service";
import { resolveCityDonationInfo } from "@/domain/services/city-siege-policy";
import {
  calculateQueueStepStaminaCost,
  isFinalQueueStep,
  shouldAutoRecruitOnQueueArrival,
  SQUAD_QUEUE_COMMAND_SPECS,
  validateCommandQueueSequence,
  type SquadActiveCommandQueue,
  type SquadQueueCommandItem,
  type SquadQueueCommandType,
} from "@/domain/services/command-queue-policy";
import {
  calculateMarchMorale,
  getHealWoundedFoodCost,
  resolveBattleCasualtySummary,
} from "@/domain/services/morale-and-wounded";
import {
  calculateUnifiedMarchDurationSeconds,
  formatMarchSecondsLabel,
  PLAYER_LOOP_NUMBERS,
  predictMarchRoutePlans,
  resolveEffectiveDefenderPower,
  resolveTileGarrisonWaveCount,
  SIEGE_DAY2_SINK_COSTS,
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
  getSeasonRoleCombatBonuses,
  getSeasonRoleSpec,
  type SeasonLoungeSelection,
  type SeasonRoleId,
} from "@/domain/services/season-macro-policy";
import {
  evaluateFieldStructureCombatModifiers,
  generateDeterministicGarrisonInfo,
  isScoutReportValid,
} from "@/domain/services/slg-depth-systems";
import {
  getMainCastleFootprintCoords,
  isFriendlyAdjacentToCityFootprint,
} from "@/domain/services/map-footprint-policy";
import {
  countOwnedTilesAndRoads,
  findAutoRoadPath,
  findLowestAbandonableTile,
} from "@/domain/services/road-and-region-policy";
import {
  estimateBattleOdds,
  type FormationType,
} from "@/domain/services/synergy-and-formation";
import { isPassableTerrain } from "@/domain/services/territory-policy";
import { buildScopedStorageKey } from "@/domain/services/user-persistence-policy";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import type { BuildingKey } from "@/domain/value-objects/resource-bundle";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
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
  readonly protectedUntil?: string | null;
}

export interface GuestCityPatch {
  readonly currentDurability?: number;
  readonly garrisonPower?: number;
  readonly ownerPlayerId?: string | null;
  readonly ownerAllianceId?: string | null;
  readonly occupiedAt?: string | null;
  readonly holdConfirmedAt?: string | null;
  readonly status?: CityEntity["status"];
  readonly convoyProgress?: number;
  readonly convoyTarget?: number;
  readonly oneTickReady?: boolean;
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

export interface GuestAiWarlordTrustState {
  readonly trustByFactionId: Record<string, number>;
  readonly pactByFactionId: Record<string, string | null>;
}

/**
 * C-8 · C-9 · C-10 단일 출처 자원 동기화:
 * - 상단바·실제 정산 모두 동일한 speedMultiplier로 계산합니다.
 * - 기존 보유량이 상한을 초과(예: 목재 56,330 / 상한 50,000)해도 기존 초과분은 깎지 않되 추가 생산만 중단합니다.
 */
export function syncGuestPlayerResources(
  player: PlayerEntity,
  nowMs: number = Date.now(),
  speedMultiplier = 1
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

export interface GuestMarchQueueMeta {
  readonly commandType: SquadQueueCommandType;
  readonly targetLabel: string;
}

export interface GuestLocalPlayState {
  readonly version: number;
  readonly seasonId: string;
  readonly savedAtIso: string;
  readonly startPresetId?: GuestStartPresetId;
  readonly seasonAccumulatedGameSeconds?: number;
  readonly seasonSpeedChangedAtIso?: string;
  readonly speedMultiplier: number;
  /** 19차 #1 · #19: 사용자가 게스트 체험 배속 버튼으로 명시 선택한 경우에만 새로고침 시 유지, 레거시 30x 저장값은 첫 진입 1x로 정규화 */
  readonly speedExplicitlySetByUser?: boolean;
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
  readonly expeditionUsage?: ExpeditionDayUsageState;
  readonly activeExpedition?: ActiveExpeditionRun | null;
  readonly eventLedger?: EventActionLedger;
  readonly eventLedgerByDay?: EventActionLedgerByDay;
  readonly claimedEventIds?: SeasonEventId[];
  readonly unlockedCosmetics?: string[];
  readonly incomingEnemyMarches?: IncomingEnemyMarch[];
  readonly allianceContributionPoints?: number;
  readonly stratagemLastUsedAtMs?: number | null;
  readonly activeStratagems?: ActiveStratagemEffect[];
  readonly aiDiplomacyState?: GuestAiWarlordTrustState;
  readonly commandQueues?: Record<string, SquadActiveCommandQueue>;
  readonly commandQueueDrafts?: Record<string, SquadQueueCommandItem[]>;
  readonly marchQueueMeta?: Record<string, GuestMarchQueueMeta>;
  /** 토지 점령 진행 중(3분 카운트다운 + 적 AI 난입 방해) 영속 상태 */
  readonly capturingTiles?: Record<string, TileCaptureProgressEntity>;
}

/** 전장 손맛 상수: 1x 기준 교전 모션 10초, 일반 토지 점령 3분(180초), 적 난입 방어 교전 6초, 토지 점령 보호(면전) 10분(600초) */
export const BATTLE_CLASH_BASE_SECONDS = 10;
export const TILE_CAPTURE_BASE_SECONDS = 180;
export const INTERCEPT_CLASH_BASE_SECONDS = 6;
export const TILE_CAPTURE_PROTECTION_BASE_SECONDS = 600;

export function calculateEffectiveClashDurationMs(speedMultiplier: number): number {
  const spd = Math.max(1, speedMultiplier || 1);
  return Math.max(2500, Math.round((BATTLE_CLASH_BASE_SECONDS * 1000) / spd));
}

export function calculateEffectiveTileCaptureDurationMs(speedMultiplier: number): number {
  const spd = Math.max(1, speedMultiplier || 1);
  return Math.max(4000, Math.round((TILE_CAPTURE_BASE_SECONDS * 1000) / spd));
}

export function calculateEffectiveTileProtectionMs(speedMultiplier: number): number {
  const spd = Math.max(1, speedMultiplier || 1);
  return Math.max(30_000, Math.round((TILE_CAPTURE_PROTECTION_BASE_SECONDS * 1000) / spd));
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
  /** 23차 #10: 연참·천하무쌍 저지 역전 정보 */
  readonly shutdownByName?: string | null;
  readonly shutdownStreakCount?: number;
}

const FACTION_COLOR_MAP: Record<string, string> = {
  WEI: "#2563EB",
  SHU: "#16A34A",
  WU: "#DC2626",
};

export type GuestStartPresetId = "DAY1_START" | "DAY2_SIEGE_PREP" | "DAY3_FINAL_SIEGE";

export interface GuestStartPresetSpec {
  readonly id: GuestStartPresetId;
  readonly day: 1 | 2 | 3;
  readonly title: string;
  readonly shortLabel: string;
  readonly summary: string;
  readonly elapsedSeconds: number;
}

export const GUEST_START_PRESETS: ReadonlyArray<GuestStartPresetSpec> = [
  {
    id: "DAY1_START",
    day: 1,
    title: "처음부터 · Day 1",
    shortLabel: "Day 1",
    summary: "남은 72h · 자원 1.2만 · 도로 0 · 개척 시작",
    elapsedSeconds: 0,
  },
  {
    id: "DAY2_SIEGE_PREP",
    day: 2,
    title: "중간부터 · Day 2 공성 준비",
    shortLabel: "Day 2",
    summary: "남은 46h · 자원 3.8만 · 건물 Lv.4 · 도로 4 · 충차·호위 준비",
    elapsedSeconds: 26 * 3600,
  },
  {
    id: "DAY3_FINAL_SIEGE",
    day: 3,
    title: "마지막날 · Day 3 최종 공성",
    shortLabel: "Day 3",
    summary: "남은 18h · 자원 4.2만 · 건물 Lv.5 · 도로 8 · 호위 100%·1틱 직전",
    elapsedSeconds: 54 * 3600,
  },
];

export function createInitialGuestPlayState(
  snapshot: WorldSnapshotDto
): GuestLocalPlayState {
  const player = snapshot.myPlayer;
  if (!player) {
    throw new Error("게스트 플레이 초기 스냅샷에 플레이어 정보가 없습니다.");
  }
  const nowIso = new Date().toISOString();
  return {
    version: GUEST_PLAY_STORAGE_VERSION,
    seasonId: snapshot.season.id,
    savedAtIso: nowIso,
    startPresetId: "DAY1_START",
    seasonAccumulatedGameSeconds: snapshot.season.accumulatedGameSeconds ?? 0,
    seasonSpeedChangedAtIso: nowIso,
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

/**
 * 게스트 DEMO 전용 테스트 시작 지점(Day 1 / Day 2 공성 준비 / Day 3 최종 공성 직전) 생성기
 * - 로그인 실시즌에는 전혀 영향을 주지 않으며, 언제든 리셋·전환 가능
 */
export function createGuestPlayStateFromPreset(
  baseSnapshot: WorldSnapshotDto,
  presetId: GuestStartPresetId,
  nowMs: number = Date.now()
): GuestLocalPlayState {
  const init = createInitialGuestPlayState(baseSnapshot);
  if (presetId === "DAY1_START") return init;

  const isDay3 = presetId === "DAY3_FINAL_SIEGE";
  const nowIso = new Date(nowMs).toISOString();
  const whLv = isDay3 ? 5 : 4;
  const storageCap = resolveStorageCapBreakdown(whLv).totalCap;

  const myPlayer: PlayerEntity = {
    ...init.myPlayer,
    storageCap,
    reserveTroops: isDay3 ? 4000 : 2500,
    maxReserveTroops: isDay3 ? 6000 : 4500,
    resources: isDay3
      ? { food: 42000, wood: 42000, iron: 32000, stone: 30000, gold: 3500 }
      : { food: 36000, wood: 38000, iron: 26000, stone: 26000, gold: 2400 },
    buildings: {
      ...init.myPlayer.buildings,
      hall: isDay3 ? 5 : 4,
      barracks: isDay3 ? 5 : 3,
      wall: isDay3 ? 5 : 3,
      warehouse: whLv,
    },
    lastSyncedAt: nowIso,
  };

  // 무장 체력 100 · 레벨 상승
  const myGenerals = init.myGenerals.map((pg, idx) => ({
    ...pg,
    level: Math.min(30, isDay3 ? Math.max(pg.level, 22 - idx) : Math.max(pg.level, 14 - idx)),
    stamina: PLAYER_LOOP_NUMBERS.MAX_STAMINA,
  }));

  // 부대 풀 병력 (1,000명 상한)
  const squadLimit = isDay3 ? 3 : 2;
  const mySquads = init.mySquads.map((sq, idx) => {
    const cmd = myGenerals[idx] ?? myGenerals[0] ?? null;
    if (idx < squadLimit && cmd) {
      return {
        ...sq,
        commanderPgId: sq.commanderPgId ?? cmd.id,
        troopsCount: Math.min(sq.maxTroops || 1000, PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER),
        status: "IDLE" as const,
        currentQ: myPlayer.homeQ,
        currentR: myPlayer.homeR,
      };
    }
    return sq;
  });

  // 본성 주변 영지 점령 + 공성 도로 + 전방 막사 세팅
  const home = new HexCoord(myPlayer.homeQ, myPlayer.homeR);
  const candidates = baseSnapshot.tiles
    .filter(
      (t) =>
        !t.cityId &&
        isPassableTerrain(t.terrain) &&
        home.distanceTo(new HexCoord(t.q, t.r)) >= 2 &&
        home.distanceTo(new HexCoord(t.q, t.r)) <= 9
    )
    .sort((a, b) => home.distanceTo(new HexCoord(a.q, a.r)) - home.distanceTo(new HexCoord(b.q, b.r)));

  const territoryCount = isDay3 ? 10 : 6;
  const roadCount = isDay3 ? 8 : 4;
  const fortCount = isDay3 ? 2 : 1;
  const tilePatches: Record<string, GuestTilePatch> = {};
  candidates.slice(0, territoryCount).forEach((t, idx) => {
    const k = `${t.q},${t.r}`;
    tilePatches[k] = {
      ownerPlayerId: myPlayer.id,
      isRoad: idx < roadCount,
      buildingType: idx < fortCount ? "FORT" : t.buildingType,
    };
  });

  // 주 성채(낙양) 충차 호위 · 성벽 세팅
  const primaryCity = baseSnapshot.cities.find((c) => c.tier === 1) ?? baseSnapshot.cities[0] ?? null;
  const cityPatches: Record<string, GuestCityPatch> = {};
  if (primaryCity) {
    if (isDay3) {
      cityPatches[primaryCity.id] = {
        convoyProgress: primaryCity.convoyTarget ?? 100,
        convoyTarget: primaryCity.convoyTarget ?? 100,
        oneTickReady: true,
        currentDurability: Math.max(1, Math.round(primaryCity.maxDurability * 0.15)),
        garrisonPower: Math.max(600, Math.round((primaryCity.garrisonPower || 1200) * 0.45)),
      };
    } else {
      cityPatches[primaryCity.id] = {
        convoyProgress: 35,
        convoyTarget: primaryCity.convoyTarget ?? 100,
        oneTickReady: false,
      };
    }
  }

  return {
    ...init,
    savedAtIso: nowIso,
    startPresetId: presetId,
    seasonAccumulatedGameSeconds: isDay3 ? 54 * 3600 : 26 * 3600,
    seasonSpeedChangedAtIso: nowIso,
    myPlayer,
    myGenerals,
    mySquads,
    tilePatches,
    cityPatches,
    castleExtraLevels: isDay3 ? { academy: 5, market: 5 } : { academy: 3, market: 3 },
    allianceContributionPoints: isDay3 ? 900 : 500,
    loopState: {
      loopStep: isDay3 ? "SECOND_CHAIN_ONE_TICK" : "SECOND_CHAIN_ROAD",
      starterGeneralCode: myGenerals[0]?.general.code ?? "ZHAO_YUN",
      loopStamina: PLAYER_LOOP_NUMBERS.MAX_STAMINA,
      loopTroops: PLAYER_LOOP_NUMBERS.MAIN_SQUAD_POWER,
      loopTotalBattles: isDay3 ? 5 : 3,
      loopTotalLosses: isDay3 ? 420 : 180,
      loopBuiltRoadCount: roadCount,
      loopDetourRoadSecured: true,
      loopInvestment: "FORWARD_BARRACKS",
      loopSeenSiege: false,
      loopSeenStreak: false,
      loopAmbushCleared: isDay3,
      loopLastResourceReceipt: isDay3
        ? "Day 3 최종 공성 직전 프리셋 로드 (도로 8칸 · 호위 100% · 성벽 15%)"
        : "Day 2 공성 준비 프리셋 로드 (도로 4칸 · 호위 35/100 · 충차 제작 가능)",
    },
  };
}

/** 저장된 게스트 로컬 상태를 초기 월드 스냅샷 위에 비파괴 병합 */
export function applyGuestPlayStateToSnapshot(
  baseSnapshot: WorldSnapshotDto,
  state: GuestLocalPlayState
): WorldSnapshotDto {
  const baseTileKeys = new Set<string>();
  const tiles = baseSnapshot.tiles.map((t) => {
    const k = `${t.q},${t.r}`;
    baseTileKeys.add(k);
    const patch = state.tilePatches[k];
    if (!patch) return t;
    return {
      ...t,
      ...patch,
    };
  });

  // 120×120 3라인 확장 맵에서 점령·개척한 타일 패치도 새로고침 후 그대로 복원
  for (const [key, patch] of Object.entries(state.tilePatches)) {
    if (baseTileKeys.has(key)) continue;
    const [qStr, rStr] = key.split(",");
    const q = Number(qStr);
    const r = Number(rStr);
    if (!Number.isFinite(q) || !Number.isFinite(r)) continue;
    tiles.push({
      seasonId: baseSnapshot.season.id,
      q,
      r,
      terrain: "PLAIN",
      resourceType: null,
      resourceLevel: 1,
      ownerPlayerId: patch.ownerPlayerId ?? null,
      ownerAllianceId: patch.ownerAllianceId ?? null,
      cityId: null,
      garrisonPower: 0,
      isRoad: Boolean(patch.isRoad),
      buildingType: patch.buildingType,
    });
  }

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
      accumulatedGameSeconds:
        state.seasonAccumulatedGameSeconds ?? baseSnapshot.season.accumulatedGameSeconds ?? 0,
      speedChangedAt: state.seasonSpeedChangedAtIso ?? baseSnapshot.season.speedChangedAt,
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
    // 19차 #1: 레거시 저장값이 30x여도 사용자가 명시 전환한 게 아니면 기본 1x로 시작!
    const restoredSpeed =
      parsed.speedExplicitlySetByUser === true &&
      (parsed.speedMultiplier === 1 || parsed.speedMultiplier === 5 || parsed.speedMultiplier === 30)
        ? parsed.speedMultiplier
        : 1;
    // 19차 #12: 레거시 저장분 storageCap(120,000 등)을 창고 레벨 단일 공식(기본 3만 + 창고Lv×1만)으로 정규화!
    const whLv = parsed.myPlayer.buildings?.warehouse ?? 2;
    const normalizedStorageCap = resolveStorageCapBreakdown(whLv).totalCap;
    const normalizedPlayer: PlayerEntity = {
      ...parsed.myPlayer,
      storageCap: normalizedStorageCap,
    };

    return {
      version: GUEST_PLAY_STORAGE_VERSION,
      seasonId: parsed.seasonId,
      savedAtIso: parsed.savedAtIso ?? new Date().toISOString(),
      startPresetId: parsed.startPresetId ?? "DAY1_START",
      seasonAccumulatedGameSeconds:
        typeof parsed.seasonAccumulatedGameSeconds === "number"
          ? parsed.seasonAccumulatedGameSeconds
          : undefined,
      seasonSpeedChangedAtIso: parsed.seasonSpeedChangedAtIso,
      speedMultiplier: restoredSpeed,
      speedExplicitlySetByUser: parsed.speedExplicitlySetByUser === true,
      myPlayer: normalizedPlayer,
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
      expeditionUsage: parsed.expeditionUsage ?? {
        day: 1,
        usedCount: 0,
        totalCompleted: 0,
        enemyReconUntilMs: 0,
      },
      activeExpedition: parsed.activeExpedition ?? null,
      eventLedger: parsed.eventLedger ?? { ...EMPTY_EVENT_LEDGER },
      eventLedgerByDay: parsed.eventLedgerByDay ?? {
        1: { ...EMPTY_EVENT_LEDGER },
        2: { ...EMPTY_EVENT_LEDGER },
        3: { ...EMPTY_EVENT_LEDGER },
      },
      claimedEventIds: Array.isArray(parsed.claimedEventIds) ? parsed.claimedEventIds : [],
      unlockedCosmetics: Array.isArray(parsed.unlockedCosmetics) ? parsed.unlockedCosmetics : [],
      incomingEnemyMarches: Array.isArray(parsed.incomingEnemyMarches)
        ? parsed.incomingEnemyMarches
        : [],
      allianceContributionPoints:
        typeof parsed.allianceContributionPoints === "number"
          ? parsed.allianceContributionPoints
          : 600,
      stratagemLastUsedAtMs: parsed.stratagemLastUsedAtMs ?? null,
      activeStratagems: Array.isArray(parsed.activeStratagems) ? parsed.activeStratagems : [],
      aiDiplomacyState: parsed.aiDiplomacyState ?? {
        trustByFactionId: {},
        pactByFactionId: {},
      },
      commandQueues: parsed.commandQueues ?? {},
      commandQueueDrafts: parsed.commandQueueDrafts ?? {},
      marchQueueMeta: parsed.marchQueueMeta ?? {},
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

  const generalsById = new Map(snapshot.myGenerals.map((g) => [g.id, g]));
  const barracksLv = player.buildings.barracks ?? 1;
  const capBreakdown = calculateSquadMaxTroopsBreakdown({
    commanderPgId: params.commanderPgId,
    vice1PgId: params.vice1PgId,
    vice2PgId: params.vice2PgId,
    generalsById,
    barracksLevel: barracksLv,
  });
  const computedMaxTroops = capBreakdown.assignedCount > 0 ? capBreakdown.totalMaxTroops : 0;
  const maxAllowed = Math.min(computedMaxTroops, target.troopsCount + player.reserveTroops);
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
          maxTroops: computedMaxTroops,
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

/** Cycle 1-1: 아군 연지(連地) 기준 좌표 집합 (소유 타일 + 동맹 타일 + 본성 2×2 + 점령 진행 중 + 아군 주둔지) */
export function buildFriendlyFrontierKeySet(
  snapshot: WorldSnapshotDto,
  capturingTiles?: Record<string, TileCaptureProgressEntity>,
  overrideHomeCoord?: { readonly q: number; readonly r: number } | null
): Set<string> {
  const keys = new Set<string>();
  const player = snapshot.myPlayer;
  if (!player) return keys;
  const homeQ = overrideHomeCoord?.q ?? player.homeQ;
  const homeR = overrideHomeCoord?.r ?? player.homeR;
  for (const pt of getMainCastleFootprintCoords(homeQ, homeR)) {
    keys.add(`${pt.q},${pt.r}`);
  }
  if (overrideHomeCoord && (overrideHomeCoord.q !== player.homeQ || overrideHomeCoord.r !== player.homeR)) {
    for (const pt of getMainCastleFootprintCoords(player.homeQ, player.homeR)) {
      keys.add(`${pt.q},${pt.r}`);
    }
  }
  for (const t of snapshot.tiles) {
    if (
      t.ownerPlayerId === player.id ||
      (player.allianceId && t.ownerAllianceId === player.allianceId)
    ) {
      keys.add(`${t.q},${t.r}`);
    }
  }
  if (capturingTiles) {
    for (const ck of Object.keys(capturingTiles)) {
      keys.add(ck);
    }
  }
  for (const sq of snapshot.mySquads) {
    if (sq.status === "GARRISONED") {
      keys.add(`${sq.currentQ},${sq.currentR}`);
    }
  }
  return keys;
}

/** Cycle 2-2: 본성 대기 또는 내 전진 막사(FORT) 주둔 부대 여부 판정 (원클릭 병종 전환·무료 충원 가능 거점) */
export function canSquadRefitAtCurrentPosition(
  snapshot: WorldSnapshotDto,
  squad: SquadEntity
): boolean {
  const player = snapshot.myPlayer;
  if (!player || squad.status === "MARCHING") return false;
  if (squad.status === "IDLE") return true;
  const homeKeys = new Set(
    getMainCastleFootprintCoords(player.homeQ, player.homeR).map((pt) => `${pt.q},${pt.r}`)
  );
  if (homeKeys.has(`${squad.currentQ},${squad.currentR}`)) return true;
  const tile = snapshot.tiles.find((t) => t.q === squad.currentQ && t.r === squad.currentR);
  return Boolean(tile && tile.ownerPlayerId === player.id && tile.buildingType === "FORT");
}

/** Cycle 2-2: 출진 창 원클릭 병종 전환 (본성 또는 내 전진 막사 주둔 시에만 허용) */
export function guestQuickChangeSquadTroop(
  snapshot: WorldSnapshotDto,
  squadId: string,
  troopType: TroopType
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const squad = snapshot.mySquads.find((s) => s.id === squadId);
  if (!squad) return { ok: false, error: "부대를 찾을 수 없습니다." };
  if (!canSquadRefitAtCurrentPosition(snapshot, squad)) {
    return { ok: false, error: "야전 주둔 중에는 병종을 바꿀 수 없습니다. 본성이나 [전진 막사]에서 전환하세요." };
  }
  if (squad.troopType === troopType) {
    return { ok: true, snapshot, message: `${squad.name}은(는) 이미 ${TROOP_LABELS[troopType]}입니다.` };
  }
  const nextSquads = snapshot.mySquads.map((s) =>
    s.id === squadId ? { ...s, troopType } : s
  );
  return {
    ok: true,
    snapshot: { ...snapshot, mySquads: nextSquads },
    message: `🔄 ${squad.name} 병종을 [${TROOP_LABELS[troopType]}]으로 즉시 전환했습니다!`,
  };
}

/** Cycle 2-2: 출진 창 원클릭 병력 만충 (본성 또는 내 전진 막사 주둔 시 예비병 투입) */
export function guestQuickRefillSquad(
  snapshot: WorldSnapshotDto,
  squadId: string
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly added: number; readonly message: string } | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  const squad = snapshot.mySquads.find((s) => s.id === squadId);
  if (!squad) return { ok: false, error: "부대를 찾을 수 없습니다." };
  if (!canSquadRefitAtCurrentPosition(snapshot, squad)) {
    return { ok: false, error: "무료 병력 보충은 본성 또는 [전진 막사]에서만 가능합니다." };
  }
  const need = Math.max(0, squad.maxTroops - squad.troopsCount);
  if (need <= 0) {
    return { ok: false, error: `${squad.name}은(는) 이미 만충(${squad.troopsCount}/${squad.maxTroops}) 상태입니다.` };
  }
  if (player.reserveTroops <= 0) {
    return { ok: false, error: "예비병이 부족합니다. [즉시 징병]으로 예비병을 먼저 확보하세요." };
  }
  const added = Math.min(need, player.reserveTroops);
  const nextPlayer: PlayerEntity = { ...player, reserveTroops: player.reserveTroops - added };
  const nextSquads = snapshot.mySquads.map((s) =>
    s.id === squadId ? { ...s, troopsCount: s.troopsCount + added } : s
  );
  return {
    ok: true,
    added,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
      mySquads: nextSquads,
    },
    message: `🛡️ ${squad.name} 병력 +${added.toLocaleString()}명 보충 완료 (${(squad.troopsCount + added).toLocaleString()}/${squad.maxTroops.toLocaleString()})`,
  };
}

export interface SmartRefillPreview {
  readonly canRefit: boolean;
  readonly need: number;
  readonly fromWounded: number;
  readonly fromReserve: number;
  readonly fromRecruit: number;
  readonly totalAdded: number;
  readonly afterTroops: number;
  readonly foodCost: number;
  readonly woodCost: number;
  readonly ironCost: number;
}

/** 《삼국지: 천하결전》 원클릭 스마트 만충 사전 계산 (부상병 우선 치료 → 예비병 투입 → 부족분 즉시 징병) */
export function previewSmartRefillSquad(
  snapshot: WorldSnapshotDto,
  squadId: string,
  options?: { readonly allowAutoRecruit?: boolean; readonly allowHealWounded?: boolean }
): SmartRefillPreview {
  const allowAutoRecruit = options?.allowAutoRecruit ?? true;
  const allowHealWounded = options?.allowHealWounded ?? true;
  const rawPlayer = snapshot.myPlayer;
  const squad = snapshot.mySquads.find((s) => s.id === squadId);
  if (!rawPlayer || !squad) {
    return {
      canRefit: false,
      need: 0,
      fromWounded: 0,
      fromReserve: 0,
      fromRecruit: 0,
      totalAdded: 0,
      afterTroops: squad?.troopsCount ?? 0,
      foodCost: 0,
      woodCost: 0,
      ironCost: 0,
    };
  }
  const canRefit = canSquadRefitAtCurrentPosition(snapshot, squad);
  const need = Math.max(0, squad.maxTroops - squad.troopsCount);
  if (!canRefit || need <= 0) {
    return {
      canRefit,
      need,
      fromWounded: 0,
      fromReserve: 0,
      fromRecruit: 0,
      totalAdded: 0,
      afterTroops: squad.troopsCount,
      foodCost: 0,
      woodCost: 0,
      ironCost: 0,
    };
  }

  const player = syncGuestPlayerResources(rawPlayer);
  let remaining = need;
  let foodAvail = player.resources.food;
  let woodAvail = player.resources.wood;
  let ironAvail = player.resources.iron;
  let foodCost = 0;
  let woodCost = 0;
  let ironCost = 0;

  // 1) 예비병 무료 즉시 투입 우선
  const fromReserve = Math.min(remaining, Math.max(0, player.reserveTroops));
  remaining -= fromReserve;

  // 2) 부상병 저비용 치료 후 즉시 투입 (식량만 소모)
  let fromWounded = 0;
  if (remaining > 0 && allowHealWounded && (player.woundedTroops ?? 0) > 0) {
    const maxWoundedCandidates = Math.min(remaining, player.woundedTroops);
    // getHealWoundedFoodCost(n)은 단조증가 → 이분 탐색으로 감당 가능한 최대 치료 인원 계산
    let lo = 0;
    let hi = maxWoundedCandidates;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (getHealWoundedFoodCost(mid) <= foodAvail) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    fromWounded = lo;
    if (fromWounded > 0) {
      const healFood = getHealWoundedFoodCost(fromWounded);
      foodAvail -= healFood;
      foodCost += healFood;
      remaining -= fromWounded;
    }
  }

  // 3) 남은 부족분 즉시 징병 후 부대에 바로 편입 (식량 2 · 목재 1.2 · 철광 1.2 / 1명)
  let fromRecruit = 0;
  if (remaining > 0 && allowAutoRecruit) {
    const maxByFood = Math.floor(foodAvail / 2);
    const maxByWood = Math.floor(woodAvail / 1.2);
    const maxByIron = Math.floor(ironAvail / 1.2);
    const maxAffordable = Math.max(0, Math.min(remaining, maxByFood, maxByWood, maxByIron));
    // 반올림 오차 방지 검증
    let recruitAmt = maxAffordable;
    while (
      recruitAmt > 0 &&
      (recruitAmt * 2 > foodAvail ||
        Math.round(recruitAmt * 1.2) > woodAvail ||
        Math.round(recruitAmt * 1.2) > ironAvail)
    ) {
      recruitAmt -= 1;
    }
    fromRecruit = recruitAmt;
    if (fromRecruit > 0) {
      const rFood = fromRecruit * 2;
      const rWood = Math.round(fromRecruit * 1.2);
      const rIron = Math.round(fromRecruit * 1.2);
      foodCost += rFood;
      woodCost += rWood;
      ironCost += rIron;
    }
  }

  const totalAdded = fromReserve + fromWounded + fromRecruit;
  return {
    canRefit: true,
    need,
    fromWounded,
    fromReserve,
    fromRecruit,
    totalAdded,
    afterTroops: squad.troopsCount + totalAdded,
    foodCost,
    woodCost,
    ironCost,
  };
}

/** 《삼국지: 천하결전》 원클릭 스마트 만충 실행 (예비병 → 부상병 치료 → 부족분 즉시 징병을 1회 클릭으로 일괄 처리) */
export function guestSmartRefillSquad(
  snapshot: WorldSnapshotDto,
  squadId: string,
  options?: { readonly allowAutoRecruit?: boolean; readonly allowHealWounded?: boolean }
):
  | {
      readonly ok: true;
      readonly snapshot: WorldSnapshotDto;
      readonly preview: SmartRefillPreview;
      readonly message: string;
    }
  | { readonly ok: false; readonly error: string } {
  const rawPlayer = snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  const squad = snapshot.mySquads.find((s) => s.id === squadId);
  if (!squad) return { ok: false, error: "부대를 찾을 수 없습니다." };
  if (!canSquadRefitAtCurrentPosition(snapshot, squad)) {
    return { ok: false, error: "병력 보충은 본성 또는 [전진 막사]에서만 가능합니다." };
  }
  const preview = previewSmartRefillSquad(snapshot, squadId, options);
  if (preview.need <= 0) {
    return { ok: false, error: `${squad.name}은(는) 이미 만충(${squad.troopsCount}/${squad.maxTroops}) 상태입니다.` };
  }
  if (preview.totalAdded <= 0) {
    return { ok: false, error: "예비병과 징병 자원이 모두 부족합니다." };
  }

  const player = syncGuestPlayerResources(rawPlayer);
  const nextPlayer: PlayerEntity = {
    ...player,
    reserveTroops: Math.max(0, player.reserveTroops - preview.fromReserve),
    woundedTroops: Math.max(0, (player.woundedTroops ?? 0) - preview.fromWounded),
    resources: {
      ...player.resources,
      food: Math.max(0, player.resources.food - preview.foodCost),
      wood: Math.max(0, player.resources.wood - preview.woodCost),
      iron: Math.max(0, player.resources.iron - preview.ironCost),
    },
  };
  const nextSquads = snapshot.mySquads.map((s) =>
    s.id === squadId ? { ...s, troopsCount: preview.afterTroops } : s
  );
  const parts: string[] = [];
  if (preview.fromReserve > 0) parts.push(`예비병 ${preview.fromReserve.toLocaleString()}`);
  if (preview.fromWounded > 0) parts.push(`치료 ${preview.fromWounded.toLocaleString()}`);
  if (preview.fromRecruit > 0) parts.push(`즉시징병 ${preview.fromRecruit.toLocaleString()}`);

  return {
    ok: true,
    preview,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
      mySquads: nextSquads,
    },
    message: `⚡ ${squad.name} 원클릭 만충 +${preview.totalAdded.toLocaleString()}명 (${parts.join(" · ")}) → ${preview.afterTroops.toLocaleString()}/${squad.maxTroops.toLocaleString()}`,
  };
}

/** 《삼국지: 천하결전》 본성·막사 대기 전 부대 일괄 만충 (1클릭) */
export function guestRefillAllIdleSquads(
  snapshot: WorldSnapshotDto,
  options?: { readonly allowAutoRecruit?: boolean; readonly allowHealWounded?: boolean }
):
  | {
      readonly ok: true;
      readonly snapshot: WorldSnapshotDto;
      readonly totalAdded: number;
      readonly refilledCount: number;
      readonly message: string;
    }
  | { readonly ok: false; readonly error: string } {
  const ordered = [...snapshot.mySquads].sort((a, b) => a.slotIndex - b.slotIndex);
  let current = snapshot;
  let totalAdded = 0;
  let refilledCount = 0;

  for (const sq of ordered) {
    if (sq.troopsCount >= sq.maxTroops) continue;
    if (!canSquadRefitAtCurrentPosition(current, sq)) continue;
    const res = guestSmartRefillSquad(current, sq.id, options);
    if (res.ok) {
      current = res.snapshot;
      totalAdded += res.preview.totalAdded;
      refilledCount += 1;
    }
  }

  if (refilledCount === 0 || totalAdded <= 0) {
    return { ok: false, error: "보충 가능한 대기 부대가 없거나 예비병·자원이 부족합니다." };
  }

  return {
    ok: true,
    snapshot: current,
    totalAdded,
    refilledCount,
    message: `⚡ 전 부대 일괄 만충 완료! ${refilledCount}개 부대 총 +${totalAdded.toLocaleString()}명 보충`,
  };
}

/**
 * 실제 기본 체력 자동 회복 틱 (Single Source of Truth)
 * - 본성/막사 대기(IDLE · 미배치 · 본성/요새 주둔): 분당 +30 (PLAYER_LOOP_NUMBERS.BARRACKS_STAMINA_RECOVERY_PER_MIN)
 * - 야외 일반 타일 주둔(GARRISONED): 분당 +10 (자연 회복)
 * - 행군 중(MARCHING): 0 (회복 없음)
 * - fractional carry로 1x 실제 속도에서도 1초 틱마다 소수점 손실 없이 정확하게 누적 회복!
 */
export function guestTickStaminaRecovery(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly elapsedSec: number;
  readonly carryByGeneralId?: Record<string, number>;
  readonly staminaRecoveryMultiplier?: number;
  readonly overrideHomeCoord?: { readonly q: number; readonly r: number } | null;
}): {
  readonly snapshot: WorldSnapshotDto;
  readonly carryByGeneralId: Record<string, number>;
  readonly changed: boolean;
  readonly totalRecovered: number;
} {
  const { snapshot } = params;
  const elapsedSec = Math.max(0, Math.min(3600, params.elapsedSec));
  const carry: Record<string, number> = { ...(params.carryByGeneralId ?? {}) };
  if (elapsedSec <= 0 || !snapshot.myPlayer || snapshot.myGenerals.length === 0) {
    return { snapshot, carryByGeneralId: carry, changed: false, totalRecovered: 0 };
  }

  const mult = Math.max(1, params.staminaRecoveryMultiplier ?? 1);
  const barracksPerSec = (PLAYER_LOOP_NUMBERS.BARRACKS_STAMINA_RECOVERY_PER_MIN / 60) * mult;
  const fieldPerSec = (10 / 60) * mult;
  const homeQ = params.overrideHomeCoord?.q ?? snapshot.myPlayer.homeQ;
  const homeR = params.overrideHomeCoord?.r ?? snapshot.myPlayer.homeR;

  // 장수별 소속 부대 상태 매핑
  const generalSquadMap = new Map<string, SquadEntity>();
  for (const sq of snapshot.mySquads) {
    if (sq.commanderPgId) generalSquadMap.set(sq.commanderPgId, sq);
    if (sq.vice1PgId) generalSquadMap.set(sq.vice1PgId, sq);
    if (sq.vice2PgId) generalSquadMap.set(sq.vice2PgId, sq);
  }

  const tileByKey = new Map(snapshot.tiles.map((t) => [`${t.q},${t.r}`, t]));
  let changed = false;
  let totalRecovered = 0;

  const nextGenerals = snapshot.myGenerals.map((pg) => {
    const curStamina = Math.max(0, Math.min(PLAYER_LOOP_NUMBERS.MAX_STAMINA, pg.stamina ?? PLAYER_LOOP_NUMBERS.MAX_STAMINA));
    if (curStamina >= PLAYER_LOOP_NUMBERS.MAX_STAMINA) {
      if (carry[pg.id]) carry[pg.id] = 0;
      return pg;
    }
    const sq = generalSquadMap.get(pg.id);
    if (sq && sq.status === "MARCHING") {
      return pg;
    }

    // 본성/막사 대기 판정: 미배치 장수, IDLE 부대, 또는 본성 2×2/전진막사(FORTRESS/CAMP) 주둔
    let isBarracksOrHome = !sq || sq.status === "IDLE";
    if (!isBarracksOrHome && sq) {
      const atHome =
        sq.currentQ >= homeQ &&
        sq.currentQ <= homeQ + 1 &&
        sq.currentR >= homeR &&
        sq.currentR <= homeR + 1;
      const tile = tileByKey.get(`${sq.currentQ},${sq.currentR}`);
      const atFort = tile?.buildingType === "FORT";
      isBarracksOrHome = atHome || atFort;
    }

    const ratePerSec = isBarracksOrHome ? barracksPerSec : fieldPerSec;
    const rawAcc = (carry[pg.id] ?? 0) + ratePerSec * elapsedSec;
    const wholeGain = Math.floor(rawAcc);
    const rem = rawAcc - wholeGain;
    if (wholeGain <= 0) {
      carry[pg.id] = rem;
      return pg;
    }

    const nextStamina = Math.min(PLAYER_LOOP_NUMBERS.MAX_STAMINA, curStamina + wholeGain);
    const actualGain = nextStamina - curStamina;
    carry[pg.id] = nextStamina >= PLAYER_LOOP_NUMBERS.MAX_STAMINA ? 0 : rem;
    if (actualGain > 0) {
      changed = true;
      totalRecovered += actualGain;
      return { ...pg, stamina: nextStamina };
    }
    return pg;
  });

  if (!changed) {
    return { snapshot, carryByGeneralId: carry, changed: false, totalRecovered: 0 };
  }
  return {
    snapshot: { ...snapshot, myGenerals: nextGenerals },
    carryByGeneralId: carry,
    changed: true,
    totalRecovered,
  };
}

/** DEV 테스트용: 전 장수 체력 100% 즉시 회복 */
export function guestInstantRestoreAllStamina(snapshot: WorldSnapshotDto): {
  readonly snapshot: WorldSnapshotDto;
  readonly restoredCount: number;
  readonly message: string;
} {
  let restoredCount = 0;
  const nextGenerals = snapshot.myGenerals.map((pg) => {
    if (pg.stamina < PLAYER_LOOP_NUMBERS.MAX_STAMINA) {
      restoredCount += 1;
      return { ...pg, stamina: PLAYER_LOOP_NUMBERS.MAX_STAMINA };
    }
    return pg;
  });
  return {
    snapshot: { ...snapshot, myGenerals: nextGenerals },
    restoredCount,
    message:
      restoredCount > 0
        ? `💚 [DEV] 전 장수(${restoredCount}명) 체력 100/100 즉시 회복 완료!`
        : `💚 모든 장수 체력이 이미 100/100입니다.`,
  };
}

/** DEV 테스트용: 자원 + 예비병 즉시 지급 */
export function guestGrantDevResources(
  snapshot: WorldSnapshotDto,
  amount = 50000,
  reserveTroopsAdd = 5000
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  if (!snapshot.myPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  const player = syncGuestPlayerResources(snapshot.myPlayer);
  const nextPlayer: PlayerEntity = {
    ...player,
    reserveTroops: Math.min(Math.max(player.maxReserveTroops, player.reserveTroops + reserveTroopsAdd), player.reserveTroops + reserveTroopsAdd),
    resources: {
      food: player.resources.food + amount,
      wood: player.resources.wood + amount,
      iron: player.resources.iron + amount,
      stone: player.resources.stone + amount,
      gold: player.resources.gold + Math.round(amount * 0.2),
    },
  };
  return {
    ok: true,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
    },
    message: `💰 [DEV] 전 자원 +${amount.toLocaleString()} · 예비병 +${reserveTroopsAdd.toLocaleString()} 지급 완료!`,
  };
}

/** A-1 · A-2 · D-11 · Cycle 1-2: 게스트 목표 타일/성채 출진 (정통 연지·디딤돌 개척·영토 상한·단일 공식 행군 시간) */
export function guestDispatchMarch(
  snapshot: WorldSnapshotDto,
  params: {
    readonly squadId: string;
    readonly targetQ: number;
    readonly targetR: number;
    readonly autoReturn?: boolean;
    readonly onRoadOverride?: boolean;
    /** #5: 선택한 경로(우회 포함)의 실제 이동 타일 수 및 경로명 단일 출처 */
    readonly effectiveDistanceTiles?: number;
    readonly routeLabel?: string;
    readonly commandType?: SquadQueueCommandType;
    readonly allowOwnTile?: boolean;
    /** Cycle 1-2: 정통 SLG 연지(인접 개척) 강제 (런타임 true, 레거시 테스트 false) */
    readonly enforceAdjacencyRule?: boolean;
    /** true일 때만 레거시 4칸 디딤돌 자동 연결 허용 (런타임은 false로 한 칸씩 점령 강제) */
    readonly allowAutoSteppingRoad?: boolean;
    readonly capturingTiles?: Record<string, TileCaptureProgressEntity>;
    readonly tilePatches?: Record<string, GuestTilePatch>;
    readonly loungeSelection?: SeasonLoungeSelection | null;
    readonly castleExtraLevels?: Partial<CastleExtraLevels> | null;
    readonly professionTiers?: Partial<ProfessionTierLevels> | null;
    readonly useExactDistanceTime?: boolean;
    readonly isIntercept?: boolean;
    readonly activeStratagems?: ReadonlyArray<ActiveStratagemEffect>;
    /** 3라인 확장 월드(120×120) 동적 주성 좌표 및 스트리밍 타일 지원 */
    readonly overrideHomeCoord?: { readonly q: number; readonly r: number } | null;
    readonly fallbackTile?: HexTileEntity | null;
    readonly extraAllTiles?: ReadonlyArray<HexTileEntity>;
    /** DEV 테스트 옵션: 무한 체력(체력 소모 0) & 행군 배속 오버라이드 (기본 false / undefined = 실제 규칙) */
    readonly ignoreStaminaCost?: boolean;
    readonly marchSpeedMultiplierOverride?: number;
    readonly nowMs?: number;
  }
): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly march: MarchEntity;
  readonly durationSec: number;
  readonly staminaSpent: number;
  readonly steppingRoadPatches?: Record<string, GuestTilePatch>;
  readonly steppingRoadCount?: number;
} | { readonly ok: false; readonly error: string } {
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

  const existingTargetTile = snapshot.tiles.find((t) => t.q === params.targetQ && t.r === params.targetR);
  const matchingFallbackTile =
    params.fallbackTile && params.fallbackTile.q === params.targetQ && params.fallbackTile.r === params.targetR
      ? params.fallbackTile
      : undefined;
  // 미점령 일반 타일이 구(舊) 시드 garrisonPower를 갖고 있으면 지도 표시(fallbackTile)와 100% 단일화
  const shouldSyncUnownedFallback = Boolean(
    existingTargetTile &&
      matchingFallbackTile &&
      !existingTargetTile.ownerPlayerId &&
      !existingTargetTile.cityId &&
      !matchingFallbackTile.cityId
  );
  const targetTile = shouldSyncUnownedFallback
    ? {
        ...existingTargetTile!,
        terrain: matchingFallbackTile!.terrain,
        resourceType: matchingFallbackTile!.resourceType,
        resourceLevel: matchingFallbackTile!.resourceLevel,
        garrisonPower: matchingFallbackTile!.garrisonPower,
      }
    : existingTargetTile ?? matchingFallbackTile;
  if (!targetTile) return { ok: false, error: "선택한 좌표의 타일을 찾을 수 없습니다." };

  const targetEnemyCastle = !targetTile.cityId
    ? findEnemyHomeCastleAtCoord({
        q: params.targetQ,
        r: params.targetR,
        players: snapshot.players,
        attackerPlayerId: player.id,
        attackerAllianceId: player.allianceId,
      })
    : null;

  if (!targetEnemyCastle && !isPassableTerrain(targetTile.terrain)) {
    return { ok: false, error: "산맥이나 강은 행군할 수 없습니다. 다른 타일을 선택하세요." };
  }

  const effectiveHomeQ = params.overrideHomeCoord?.q ?? player.homeQ;
  const effectiveHomeR = params.overrideHomeCoord?.r ?? player.homeR;
  const originQ = squad.status === "GARRISONED" ? squad.currentQ : effectiveHomeQ;
  const originR = squad.status === "GARRISONED" ? squad.currentR : effectiveHomeR;
  // 잔여 #3: 현재 부대가 위치한 타일과 같은 좌표로의 행군 차단 (모든 명령 유형 공통 최우선 검증!)
  if (originQ === params.targetQ && originR === params.targetR) {
    return {
      ok: false,
      error: `현재 부대가 위치한 타일 (${originQ}, ${originR})로는 행군할 수 없습니다.`,
    };
  }

  const cmdType: SquadQueueCommandType =
    params.commandType ?? (targetTile.cityId ? "SIEGE" : "OCCUPY");
  const isNonCombatCommand =
    cmdType === "MOVE" || cmdType === "GARRISON" || cmdType === "MINE" || cmdType === "MOBILIZE";

  if (
    targetTile.ownerPlayerId === player.id &&
    !targetTile.cityId &&
    !targetEnemyCastle &&
    !params.isIntercept &&
    !params.allowOwnTile &&
    !isNonCombatCommand
  ) {
    return { ok: false, error: "이미 아군이 점령한 영토입니다." };
  }
  if (cmdType === "MINE" && targetTile.ownerPlayerId !== player.id) {
    return { ok: false, error: "채굴은 이미 점령한 아군 자원지에서만 실행할 수 있습니다." };
  }
  if (cmdType === "SIEGE" && !targetTile.cityId) {
    return { ok: false, error: "공성은 성채 타일에서만 실행할 수 있습니다." };
  }

  // Cycle 1-2: 정통 SLG 연지(인접 개척) + 최대 4칸 무주지 디딤돌 자동 개척 + 영토 상한 검증
  let workingPlayer = player;
  let workingTiles = shouldSyncUnownedFallback
    ? snapshot.tiles.map((t) => (t.q === params.targetQ && t.r === params.targetR ? targetTile : t))
    : existingTargetTile
      ? snapshot.tiles
      : [...snapshot.tiles, targetTile];
  const steppingRoadPatches: Record<string, GuestTilePatch> = {};
  let steppingRoadCount = 0;

  // 정통 SLG 상대 성 공격 규칙 #1: 타일 직접 연결(연지) 필수 (자동 디딤돌 점프 불가)
  if (targetEnemyCastle && !isNonCombatCommand && !params.isIntercept) {
    const castleFriendlyKeys = buildFriendlyFrontierKeySet(
      snapshot,
      params.capturingTiles,
      params.overrideHomeCoord
    );
    const castleAdjCheck = validateEnemyCastleAssaultAdjacency({
      defenderPlayer: targetEnemyCastle,
      friendlyTileKeys: castleFriendlyKeys,
    });
    if (!castleAdjCheck.ok) {
      return { ok: false, error: castleAdjCheck.reason };
    }
  }

  if (params.enforceAdjacencyRule && !isNonCombatCommand && !params.isIntercept && !targetEnemyCastle) {
    const friendlyKeys = buildFriendlyFrontierKeySet(snapshot, params.capturingTiles, params.overrideHomeCoord);
    const targetCity = targetTile.cityId
      ? snapshot.cities.find((c) => c.id === targetTile.cityId) ?? null
      : null;
    const isAdjacent = targetCity
      ? isFriendlyAdjacentToCityFootprint(targetCity, friendlyKeys)
      : new HexCoord(params.targetQ, params.targetR)
          .neighbors()
          .some((n) => friendlyKeys.has(n.key()));

    if (!isAdjacent) {
      if (params.allowAutoSteppingRoad === false) {
        return {
          ok: false,
          error:
            "연지 규칙: 도로를 건너뛰어 점령할 수 없습니다. 내 영토·주성과 맞닿은 인접 타일부터 한 칸씩 차례대로 개척하세요!",
        };
      }
      const mergedTilesByKey = new Map<string, HexTileEntity>();
      if (params.extraAllTiles) {
        for (const et of params.extraAllTiles) mergedTilesByKey.set(`${et.q},${et.r}`, et);
      }
      for (const wt of workingTiles) mergedTilesByKey.set(`${wt.q},${wt.r}`, wt);
      const roadPlan = findAutoRoadPath({
        allTiles: Array.from(mergedTilesByKey.values()),
        friendlyTileKeys: friendlyKeys,
        targetQ: params.targetQ,
        targetR: params.targetR,
        maxRoadSteps: 4,
      });
      if (!roadPlan.reachable || roadPlan.roadSteps.length === 0 || roadPlan.roadSteps.length > 4) {
        return {
          ok: false,
          error:
            "연지 규칙: 내 영토·전진 막사와 맞닿은 인접 타일(또는 무주지 4칸 디딤돌 이내)부터 개척해야 합니다. 강·산맥 너머는 관문(⛩)을 먼저 점령하세요!",
        };
      }
      const woodCost = roadPlan.roadSteps.length * 150;
      const stoneCost = roadPlan.roadSteps.length * 100;
      if (workingPlayer.resources.wood < woodCost || workingPlayer.resources.stone < stoneCost) {
        return {
          ok: false,
          error: `디딤돌 개척 비용 부족 (경유 ${roadPlan.roadSteps.length}칸: 목재 ${woodCost.toLocaleString()} · 석재 ${stoneCost.toLocaleString()} 필요).`,
        };
      }
      workingPlayer = {
        ...workingPlayer,
        resources: {
          ...workingPlayer.resources,
          wood: workingPlayer.resources.wood - woodCost,
          stone: workingPlayer.resources.stone - stoneCost,
        },
      };
      const stepKeySet = new Set(roadPlan.roadSteps.map((s) => `${s.q},${s.r}`));
      const existingKeys = new Set(workingTiles.map((t) => `${t.q},${t.r}`));
      const extraRoadTiles: HexTileEntity[] = [];
      if (params.extraAllTiles) {
        for (const et of params.extraAllTiles) {
          const ek = `${et.q},${et.r}`;
          if (stepKeySet.has(ek) && !existingKeys.has(ek)) {
            existingKeys.add(ek);
            extraRoadTiles.push(et);
          }
        }
      }
      workingTiles = [...workingTiles, ...extraRoadTiles].map((t) => {
        const tk = `${t.q},${t.r}`;
        if (!stepKeySet.has(tk)) return t;
        steppingRoadPatches[tk] = {
          ...(params.tilePatches?.[tk] ?? {}),
          ownerPlayerId: workingPlayer.id,
          ownerAllianceId: workingPlayer.allianceId,
          isRoad: true,
        };
        return {
          ...t,
          ownerPlayerId: workingPlayer.id,
          ownerAllianceId: workingPlayer.allianceId,
          isRoad: true,
        };
      });
      steppingRoadCount = roadPlan.roadSteps.length;
    }

    // 영토 상한 체크 (자동 저레벨 교체가 불가능할 때만 차단)
    if (!targetTile.cityId) {
      const { territoryCount } = countOwnedTilesAndRoads(workingTiles, workingPlayer.id);
      if (territoryCount >= workingPlayer.fameMaxTiles) {
        const victim = findLowestAbandonableTile({
          allTiles: workingTiles,
          player: workingPlayer,
          squads: snapshot.mySquads,
        });
        if (!victim || workingPlayer.autoAbandonLowest === false) {
          return {
            ok: false,
            error: `영토 상한(${workingPlayer.fameMaxTiles}칸)에 도달했습니다. 군왕전을 증축하거나 기존 저레벨 영토를 포기하세요.`,
          };
        }
      }
    }
  }

  // 《삼국지: 천하결전》 점령 보호(면전) 시간 중인 타인 영토 공격 차단 (연지 규칙 여부 무관 항상 적용)
  if (
    targetTile.ownerPlayerId &&
    targetTile.ownerPlayerId !== workingPlayer.id &&
    targetTile.protectedUntil
  ) {
    const remainProtMs = new Date(targetTile.protectedUntil).getTime() - (params.nowMs ?? Date.now());
    if (remainProtMs > 0) {
      const remainSec = Math.ceil(remainProtMs / 1000);
      const mm = Math.floor(remainSec / 60);
      const ss = remainSec % 60;
      return {
        ok: false,
        error: `🛡️ 해당 토지는 점령 보호(면전) 중이라 공격할 수 없습니다 (남은 ${mm}분 ${ss}초).`,
      };
    }
  }

  const pgById = new Map(snapshot.myGenerals.map((pg) => [pg.id, pg]));
  const commanderPg = pgById.get(squad.commanderPgId);
  const directDist = Math.max(1, new HexCoord(originQ, originR).distanceTo(new HexCoord(params.targetQ, params.targetR)));
  // #5: 선택한 경로(직행 vs 도로 우회)의 실제 거리를 단일 출처로 사용해 체력·행군시간·토스트 100% 일치!
  const dist =
    params.effectiveDistanceTiles !== undefined && params.effectiveDistanceTiles > 0
      ? Math.max(directDist, Math.round(params.effectiveDistanceTiles))
      : directDist;
  const routeTag = params.routeLabel ? `[${params.routeLabel}] ` : "";
  // 19차 #15 단일 출처: 지령대열 예상 체력 공식과 100% 동일한 calculateQueueStepStaminaCost 사용! (DEV 무한 체력 시 0)
  const staminaCost = params.ignoreStaminaCost ? 0 : calculateQueueStepStaminaCost(dist, cmdType);

  // #8 · #5 수정: 현재 체력 >= 선택 경로 필요 체력이면 항상 출진 허용, 부족 시 선택 경로 필요/현재 체력 정확 안내!
  if (!params.ignoreStaminaCost && commanderPg && commanderPg.stamina < staminaCost) {
    return {
      ok: false,
      error: `${routeTag}${commanderPg.general.name}의 체력이 부족합니다(선택 경로 필요 ${staminaCost} · 현재 ${commanderPg.stamina}/100). 본성·막사 대기 시 분당 +30 자동 회복됩니다.`,
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const hasRapidMarch = Boolean(
    params.activeStratagems?.some(
      (st) => st.stratagemId === "RAPID_MARCH" && st.expiresAtMs > nowMs
    )
  );
  const onRoad = Boolean(params.onRoadOverride ?? targetTile.isRoad);
  const effectiveMarchSpeed = Math.max(
    1,
    (snapshot.season.speedMultiplier ?? 1) * Math.max(1, params.marchSpeedMultiplierOverride ?? 1)
  );
  // A-1 · A-2 · 19차 #2 단일 출처: 출진 화면 표시(일반 8초/타일 · 도로 5초/타일 ÷ 배속) === 실제 durationSec
  const durationSec =
    (params.marchSpeedMultiplierOverride ?? 1) >= 100
      ? 0.5
      : calculateUnifiedMarchDurationSeconds({
          distanceTiles: dist,
          onRoad,
          speedMultiplier: effectiveMarchSpeed,
          hasRapidMarchStratagem: hasRapidMarch,
        });
  const arrivesMs = nowMs + Math.round(durationSec * 1000);

  const march: MarchEntity = {
    id: `guest-march-${squad.id}-${nowMs}`,
    seasonId: snapshot.season.id,
    playerId: player.id,
    squadId: squad.id,
    actionType: cmdType === "SIEGE" || targetTile.cityId ? "SIEGE" : "OCCUPY",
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
    staminaSpent: staminaCost,
    staminaRefunded: false,
    commandType: cmdType,
  };

  // D-11: 출진 부대(제1군·제2군·제3군 전부) 주장·부장 체력 실제 차감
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
          autoReturn: isNonCombatCommand ? false : (params.autoReturn ?? sq.autoReturn ?? true),
        }
      : sq
  );

  return {
    ok: true,
    march,
    durationSec,
    staminaSpent: staminaCost,
    steppingRoadPatches: steppingRoadCount > 0 ? steppingRoadPatches : undefined,
    steppingRoadCount,
    snapshot: {
      ...snapshot,
      tiles: workingTiles,
      myPlayer: workingPlayer,
      players: [...snapshot.players.filter((p) => p.id !== workingPlayer.id), workingPlayer],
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

/** B-4·5·7·8 + 전장 손맛 v2: 도착한 행군 → 교전 모션(10초, 배속 연동) → 3분 토지 점령 + 적 난입 방해 / 귀환·주둔 */
export function guestResolveArrivedMarches(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly cityPatches: Record<string, GuestCityPatch>;
  readonly squadStreaks: Record<string, GuestSquadStreakState>;
  readonly capturingTiles?: Record<string, TileCaptureProgressEntity>;
  readonly marchQueueMeta?: Record<string, GuestMarchQueueMeta>;
  readonly loungeSelection?: SeasonLoungeSelection | null;
  /** Step 0: 런타임에서는 true(10초 교전 + 3분 점령 + 적 난입 + 전술 보정), 레거시 1회 호출 테스트는 기본 false 호환 */
  readonly enableClashAndCapturePhases?: boolean;
  /** 3라인 확장 월드(120×120) 동적 주성 좌표 — 귀환·패배 후퇴·본성 대기 좌표 단일 출처 */
  readonly overrideHomeCoord?: { readonly q: number; readonly r: number } | null;
  /** DEV 테스트 옵션: true이면 3분 점령 카운트다운을 1초로 단축 (기본 false = 실제 3분) */
  readonly instantCapture?: boolean;
  readonly nowMs?: number;
}): {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly cityPatches: Record<string, GuestCityPatch>;
  readonly squadStreaks: Record<string, GuestSquadStreakState>;
  readonly capturingTiles: Record<string, TileCaptureProgressEntity>;
  readonly events: GuestBattleResolvedEvent[];
  readonly battleStartedAlerts: ReadonlyArray<{
    readonly q: number;
    readonly r: number;
    readonly text: string;
  }>;
  readonly floatingTexts: WorldFloatingTextEvent[];
  readonly arrivedSquadIds: string[];
  readonly resolvedMarchIds: string[];
  readonly queueNotifications: string[];
  readonly changed: boolean;
} {
  const nowMs = params.nowMs ?? Date.now();
  const baseCapturing = params.capturingTiles ?? {};
  const player = params.snapshot.myPlayer;
  if (!player) {
    return {
      snapshot: params.snapshot,
      tilePatches: params.tilePatches,
      cityPatches: params.cityPatches,
      squadStreaks: params.squadStreaks,
      capturingTiles: baseCapturing,
      events: [],
      battleStartedAlerts: [],
      floatingTexts: [],
      arrivedSquadIds: [],
      resolvedMarchIds: [],
      queueNotifications: [],
      changed: false,
    };
  }

  // 처리 대상:
  // (a) 귀환/비전투 행군이 arrivesAt 도달
  // (b) 전투 행군이 arrivesAt 도달 & 아직 교전 미시작 (!battleEndsAt) → 교전 페이즈 개시!
  // (c) 교전 중 행군이 battleEndsAt 도달 → 실제 승패 정산 & 3분 점령 시작!
  const dueMarches = params.snapshot.activeMarches.filter((m) => {
    if (m.playerId !== player.id || m.status !== "MARCHING") return false;
    const arriveMs = new Date(m.arrivesAt).getTime();
    if (arriveMs > nowMs) return false;
    if (m.battleEndsAt) {
      return new Date(m.battleEndsAt).getTime() <= nowMs;
    }
    return true;
  });
  if (dueMarches.length === 0) {
    return {
      snapshot: params.snapshot,
      tilePatches: params.tilePatches,
      cityPatches: params.cityPatches,
      squadStreaks: params.squadStreaks,
      capturingTiles: baseCapturing,
      events: [],
      battleStartedAlerts: [],
      floatingTexts: [],
      arrivedSquadIds: [],
      resolvedMarchIds: [],
      queueNotifications: [],
      changed: false,
    };
  }

  const seasonSpeed = Math.max(1, params.snapshot.season.speedMultiplier ?? 1);
  let nextPlayer: PlayerEntity = syncGuestPlayerResources(player, nowMs, seasonSpeed);
  const effectiveHomeQ = params.overrideHomeCoord?.q ?? nextPlayer.homeQ;
  const effectiveHomeR = params.overrideHomeCoord?.r ?? nextPlayer.homeR;
  let nextGenerals = [...params.snapshot.myGenerals];
  let nextSquads = [...params.snapshot.mySquads];
  let nextTiles = [...params.snapshot.tiles];
  let nextCities = [...params.snapshot.cities];
  let nextPlayers = [...params.snapshot.players];
  let nextReports = [...params.snapshot.myBattleReports];
  const nextTilePatches: Record<string, GuestTilePatch> = { ...params.tilePatches };
  const nextCityPatches: Record<string, GuestCityPatch> = { ...params.cityPatches };
  const nextStreaks: Record<string, GuestSquadStreakState> = { ...params.squadStreaks };
  const nextCapturingTiles: Record<string, TileCaptureProgressEntity> = { ...baseCapturing };
  const remainingMarches = params.snapshot.activeMarches.filter(
    (m) => !dueMarches.some((d) => d.id === m.id)
  );
  const newlySpawnedMarches: MarchEntity[] = [];
  const events: GuestBattleResolvedEvent[] = [];
  const battleStartedAlerts: Array<{ readonly q: number; readonly r: number; readonly text: string }> = [];
  const floatingTexts: WorldFloatingTextEvent[] = [];
  const arrivedSquadIds: string[] = [];
  const resolvedMarchIds: string[] = [];
  const queueNotifications: string[] = [];

  for (const march of dueMarches) {
    const squadIdx = nextSquads.findIndex((s) => s.id === march.squadId);
    if (squadIdx < 0) {
      resolvedMarchIds.push(march.id);
      continue;
    }
    const squad = nextSquads[squadIdx]!;

    // 1) 귀환 완료 처리 (D-11: 공짜 체력 +20 복구 제거 + Cycle 2-2: 본성/막사 복귀 시 예비병 자동 만충!)
    if (march.actionType === "RETURN") {
      resolvedMarchIds.push(march.id);
      const homeKeys = new Set(
        getMainCastleFootprintCoords(nextPlayer.homeQ, nextPlayer.homeR).map((pt) => `${pt.q},${pt.r}`)
      );
      const landedAtHome = homeKeys.has(`${march.targetQ},${march.targetR}`);
      const landedTile = nextTiles.find((t) => t.q === march.targetQ && t.r === march.targetR);
      const landedAtFort = Boolean(
        landedTile && landedTile.ownerPlayerId === nextPlayer.id && landedTile.buildingType === "FORT"
      );
      let nextTroops = squad.troopsCount;
      let autoRefilled = 0;
      // 패배/전멸 산개 귀환 시에는 공짜 자동 만충을 막아 실제 손실이 유지되도록 함 (승리 정상 귀환 시에만 예비병 보충)
      if (
        params.enableClashAndCapturePhases &&
        march.battleOutcome !== "DEFEAT" &&
        (landedAtHome || landedAtFort) &&
        squad.autoRefill !== false &&
        nextPlayer.reserveTroops > 0 &&
        squad.troopsCount < squad.maxTroops
      ) {
        autoRefilled = Math.min(squad.maxTroops - squad.troopsCount, nextPlayer.reserveTroops);
        nextTroops = squad.troopsCount + autoRefilled;
        nextPlayer = { ...nextPlayer, reserveTroops: nextPlayer.reserveTroops - autoRefilled };
      }
      nextSquads[squadIdx] = {
        ...squad,
        troopsCount: nextTroops,
        status: landedAtHome ? "IDLE" : "GARRISONED",
        currentQ: march.targetQ,
        currentR: march.targetR,
      };
      arrivedSquadIds.push(squad.id);
      floatingTexts.push({
        id: `ft-ret-${march.id}-${nowMs}`,
        q: march.targetQ,
        r: march.targetR,
        text: autoRefilled > 0
          ? `${landedAtHome ? "🏠 귀환" : "⛺ 복귀"} · 병력 +${autoRefilled} 자동충원`
          : landedAtHome
            ? "🏠 본성 귀환 완료"
            : "⛺ 막사 복귀 완료",
        color: "#7DD3FC",
        startMs: nowMs,
        endMs: nowMs + 1900,
      });
      continue;
    }

    // 1-B) E-12 ~ E-16: 지령대열 비전투 명령(이동 · 주둔 · 채굴 · 동원) 도착 처리
    const qMeta = params.marchQueueMeta?.[march.id];
    if (
      qMeta &&
      (qMeta.commandType === "MOVE" ||
        qMeta.commandType === "GARRISON" ||
        qMeta.commandType === "MINE" ||
        qMeta.commandType === "MOBILIZE")
    ) {
      resolvedMarchIds.push(march.id);
      const landedAtHome = march.targetQ === nextPlayer.homeQ && march.targetR === nextPlayer.homeR;
      let updatedTroops = squad.troopsCount;
      let note = "";

      if (qMeta.commandType === "MOVE") {
        note = `🧭 [지령대열 이동] ${squad.name}이 (${march.targetQ}, ${march.targetR}) 경유지에 도착했습니다.`;
      } else if (qMeta.commandType === "GARRISON") {
        note = `⛺ [지령대열 주둔] ${squad.name}이 (${march.targetQ}, ${march.targetR})에 현지 주둔을 완료했습니다.`;
      } else if (qMeta.commandType === "MINE") {
        const tile = nextTiles.find((t) => t.q === march.targetQ && t.r === march.targetR);
        const resKey: "food" | "wood" | "iron" | "stone" =
          tile?.resourceType === "WOOD"
            ? "wood"
            : tile?.resourceType === "IRON"
              ? "iron"
              : tile?.resourceType === "STONE"
                ? "stone"
                : "food";
        const mined = addResourceRespectingCap(nextPlayer.resources[resKey], 800, nextPlayer.storageCap);
        nextPlayer = {
          ...nextPlayer,
          resources: { ...nextPlayer.resources, [resKey]: mined.next },
        };
        const kr = { food: "식량", wood: "목재", iron: "철광", stone: "석재" }[resKey];
        note = `⛏️ [지령대열 채굴] ${squad.name} 채굴 완료! ${kr} +${mined.added.toLocaleString()}${mined.lost > 0 ? ` (⚠️ 상한 초과 ${mined.lost.toLocaleString()} 손실)` : ""}`;
      } else if (qMeta.commandType === "MOBILIZE") {
        // E-16: 마지막 명령이 동원이면 도착 후 조건 충족 시 자동 징병(예비병 보충)!
        const allowRecruit = shouldAutoRecruitOnQueueArrival({
          isQueueRunning: false,
          completedCommandType: "MOBILIZE",
        });
        const need = Math.max(0, squad.maxTroops - squad.troopsCount);
        const fill = allowRecruit ? Math.min(need, nextPlayer.reserveTroops) : 0;
        if (fill > 0) {
          updatedTroops = squad.troopsCount + fill;
          nextPlayer = { ...nextPlayer, reserveTroops: nextPlayer.reserveTroops - fill };
          note = `🚩 [지령대열 동원 완료] ${squad.name} 도착 후 자동 징병 보충 +${fill.toLocaleString()}명 (${updatedTroops.toLocaleString()}/${squad.maxTroops.toLocaleString()})`;
        } else {
          note = `🚩 [지령대열 동원 완료] ${squad.name} 도착 (병력 만충 또는 예비병 부족으로 추가 징병 없음)`;
        }
      }

      nextSquads[squadIdx] = {
        ...squad,
        troopsCount: updatedTroops,
        status: landedAtHome && qMeta.commandType !== "GARRISON" ? "IDLE" : "GARRISONED",
        currentQ: march.targetQ,
        currentR: march.targetR,
      };
      arrivedSquadIds.push(squad.id);
      if (note) queueNotifications.push(note);
      continue;
    }

    // 2) 전투 정산
    const tileIdx = nextTiles.findIndex((t) => t.q === march.targetQ && t.r === march.targetR);
    if (tileIdx < 0) {
      nextSquads[squadIdx] = { ...squad, status: "IDLE", currentQ: effectiveHomeQ, currentR: effectiveHomeR };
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
    const baseDefenderPower = buildDefenderPowerForTile(tile, city);
    const normalizedTileForGarrison = city ? tile : { ...tile, garrisonPower: baseDefenderPower };
    const garrisonInfo = generateDeterministicGarrisonInfo({
      seasonId: params.snapshot.season.id,
      tile: normalizedTileForGarrison,
    });
    // 지도 퀵오버레이 · 인스펙터 · 출진 예측 · 실제 전투 · 전보 5곳 수비군 병력 100% 단일화
    const defenderPower = city ? baseDefenderPower : Math.max(200, garrisonInfo.garrisonPower);
    const tileWithEffectiveGarrison = city ? tile : { ...tile, garrisonPower: defenderPower };
    const defenderGeneral = buildSyntheticDefenderGeneral(tile, city, params.snapshot.allGenerals, garrisonInfo);
    // 19차 #6~#11 단일 출처: 출진 전 정찰/승률/사기 예측과 정확히 동일한 단일 전력으로 전투 승패·손실 정합성 보장!
    const unifiedOdds = estimateBattleOdds({
      squad,
      squadGenerals: squadMembers,
      targetTile: tileWithEffectiveGarrison,
      targetCity: city,
      morale,
      defenderTroopType: garrisonInfo.troopType,
    });
    // Cycle 2-1: 런타임 교전(enableClashAndCapturePhases) 시 정찰 기습·미정찰 매복·야전 축성물(화살탑/거마책/막사) 실제 전투 반영!
    let tacticalAtkMult = 1.0;
    let tacticalDefMult = 1.0;
    if (params.enableClashAndCapturePhases) {
      const scoutEntry = nextPlayer.scoutedTiles?.[`${tile.q},${tile.r}`];
      const scouted = isScoutReportValid(scoutEntry, nowMs);
      if (scouted && scoutEntry) {
        tacticalAtkMult *= scoutEntry.counterTroop === squad.troopType ? 1.14 : 1.06;
      } else if (tile.resourceLevel >= 4 || Boolean(city)) {
        // Lv.4+ 고위험 타일 미정찰 강행 시 매복 위험 -10%
        tacticalAtkMult *= 0.9;
      }
      const fieldMod = evaluateFieldStructureCombatModifiers({
        allTiles: nextTiles,
        targetTile: tile,
        attackerPlayerId: nextPlayer.id,
        attackerAllianceId: nextPlayer.allianceId,
      });
      tacticalAtkMult *= fieldMod.attackerWatchtowerMult;
      tacticalDefMult *= fieldMod.defenderBarricadeMult;
    }
    const finalUnifiedAttackPower = Math.round(unifiedOdds.effectiveAttackPower * tacticalAtkMult);
    const finalUnifiedDefenderPower = Math.round(unifiedOdds.effectiveDefenderPower * tacticalDefMult);

    const preBattlePlan = predictMarchRoutePlans({
      distanceTiles: dist,
      attackerTroops: squad.troopsCount,
      effectiveAttackPower: finalUnifiedAttackPower,
      defenderPower: finalUnifiedDefenderPower,
      onRoad: Boolean(tile.isRoad),
      speedMultiplier: seasonSpeed,
      nowMs,
    }).direct;

    const battleSeed = march.battlePreview?.seed ?? (nowMs + tile.q * 31 + tile.r * 17);
    const enemyHomeCastle = !city
      ? findEnemyHomeCastleAtCoord({
          q: tile.q,
          r: tile.r,
          players: params.snapshot.players,
          attackerPlayerId: nextPlayer.id,
          attackerAllianceId: nextPlayer.allianceId,
        })
      : null;
    const waveCount = enemyHomeCastle ? 1 : resolveTileGarrisonWaveCount(tile, city);
    const attackerGeneralInputs = squadMembers.map((pg) => ({
      level: pg.level,
      bonusMight: pg.bonusMight ?? 0,
      bonusIntellect: pg.bonusIntellect ?? 0,
      bonusLeadership: pg.bonusLeadership ?? 0,
      bonusSpeed: pg.bonusSpeed ?? 0,
      isAwakened: pg.isAwakened,
      tacticLevel: pg.tacticLevel,
      equippedTactics: [pg.equippedTactic1, pg.equippedTactic2].filter((t): t is string => Boolean(t)),
      general: pg.general,
    }));

    const roleBonuses = getSeasonRoleCombatBonuses(
      params.loungeSelection?.roleId ?? nextPlayer.loungeRole
    );
    let sim: ReturnType<typeof simulateBattleWithV3>;
    let waveSummaryNote = "";
    let castleTotalDefenderStart: number | null = null;

    if (enemyHomeCastle) {
      // 정통 SLG 상대 성 3단계 공성: ① 주둔·동맹군 → ② 내성 수비병 → ③ 상대 1~5부대
      const castleCoords = new Set([
        `${enemyHomeCastle.homeQ},${enemyHomeCastle.homeR}`,
        `${enemyHomeCastle.homeQ + 1},${enemyHomeCastle.homeR}`,
        `${enemyHomeCastle.homeQ},${enemyHomeCastle.homeR + 1}`,
        `${enemyHomeCastle.homeQ + 1},${enemyHomeCastle.homeR + 1}`,
      ]);
      const alliedReinforcements = params.snapshot.activeMarches
        .filter(
          (m) =>
            m.actionType === "REINFORCE" &&
            m.playerId !== nextPlayer.id &&
            castleCoords.has(`${m.targetQ},${m.targetR}`)
        )
        .map((m, idx) => {
          const owner = params.snapshot.players.find((p) => p.id === m.playerId);
          return {
            id: m.id,
            ownerNickname: owner?.nickname ?? "동맹 군주",
            name: `지원군 ${idx + 1}부대`,
            troopType: "SHIELD" as const,
            troopsCount: 1800,
          };
        });
      const castleWaves = buildEnemyCastleDefenseOrder({
        defenderPlayer: enemyHomeCastle,
        alliedGarrisonSquads: alliedReinforcements,
        allGenerals: params.snapshot.allGenerals,
      });
      castleTotalDefenderStart = castleWaves.reduce((sum, w) => sum + w.troops, 0);
      const assaultRes = executeEnemyCastleAssaultSequence({
        seed: battleSeed,
        attackerName: squad.name,
        attackerTroopType: squad.troopType,
        attackerFormation: squad.formation,
        attackerPolicyCode: nextPlayer.policyCode,
        attackerMorale: morale,
        attackerOffenseMult: tacticalAtkMult * roleBonuses.offenseMult,
        attackerDefenseMult: roleBonuses.defenseMult,
        attackerSiegeMult: roleBonuses.siegeMult,
        attackerInitialTroops: Math.max(1, squad.troopsCount),
        attackerGenerals: attackerGeneralInputs,
        defenderDefenseMult: tacticalDefMult,
        waves: castleWaves,
      });
      sim = assaultRes.battle;
      waveSummaryNote = ` ${assaultRes.summaryLine}`;
    } else {
      const sim1 = simulateBattleWithV3({
        seed: battleSeed,
        isCitySiege: Boolean(city),
        isEarlySession: true,
        unifiedAttackPower: finalUnifiedAttackPower,
        unifiedDefenderPower: finalUnifiedDefenderPower,
        attacker: {
          name: squad.name,
          troopType: squad.troopType,
          formation: squad.formation,
          policyCode: nextPlayer.policyCode,
          morale,
          externalOffenseMult: tacticalAtkMult * roleBonuses.offenseMult,
          externalDefenseMult: roleBonuses.defenseMult,
          externalSiegeMult: roleBonuses.siegeMult,
          troops: Math.max(1, squad.troopsCount),
          generals: attackerGeneralInputs,
        },
        defender: {
          name: city ? `${city.name} 수비군` : waveCount >= 2 ? `${garrisonInfo.defenderName} 1부대` : garrisonInfo.defenderName,
          troopType: garrisonInfo.troopType,
          formation: "BALANCED",
          morale: 100,
          externalOffenseMult: tacticalDefMult,
          troops: defenderPower,
          generals: [
            {
              level: Math.max(10, (tile.resourceLevel || 1) * 5),
              general: defenderGeneral,
            },
          ],
        },
      });
      sim = sim1;
      // Lv.6 이상 토지: 2부대 연속전투 — 1차 수비군 격파 후 깎인 잔여 병력으로 2차 수비군 교전!
      if (waveCount >= 2) {
      if (sim1.outcome === "VICTORY" && sim1.remainingAttackerTroops > 0) {
        const wave2AttackerTroops = Math.max(1, sim1.remainingAttackerTroops);
        const wave2Ratio = wave2AttackerTroops / Math.max(1, squad.troopsCount);
        const wave2AttackPower = Math.max(1, Math.round(finalUnifiedAttackPower * wave2Ratio));
        const sim2 = simulateBattleWithV3({
          seed: battleSeed + 7919,
          isCitySiege: false,
          isEarlySession: true,
          unifiedAttackPower: wave2AttackPower,
          unifiedDefenderPower: finalUnifiedDefenderPower,
          attacker: {
            name: squad.name,
            troopType: squad.troopType,
            formation: squad.formation,
            policyCode: nextPlayer.policyCode,
            morale,
            externalOffenseMult: tacticalAtkMult,
            troops: wave2AttackerTroops,
            generals: attackerGeneralInputs,
          },
          defender: {
            name: `${garrisonInfo.defenderName} 2부대`,
            troopType: garrisonInfo.troopType,
            formation: "BALANCED",
            morale: 100,
            externalOffenseMult: tacticalDefMult,
            troops: defenderPower,
            generals: [
              {
                level: Math.max(10, (tile.resourceLevel || 1) * 5),
                general: defenderGeneral,
              },
            ],
          },
        });
        sim = {
          ...sim2,
          attackerLosses: sim1.attackerLosses + sim2.attackerLosses,
          defenderLosses: sim1.defenderLosses + sim2.defenderLosses,
          remainingAttackerTroops: sim2.remainingAttackerTroops,
          rounds: [...sim1.rounds, ...sim2.rounds],
          telemetry: {
            ...sim2.telemetry,
            attacker: {
              ...sim2.telemetry.attacker,
              initialTroops: Math.max(100, squad.troopsCount),
            },
            defender: {
              ...sim1.telemetry.defender,
              initialTroops: defenderPower,
            },
            meritEarned: (sim1.telemetry.meritEarned ?? 0) + (sim2.telemetry.meritEarned ?? 0),
          },
        };
        waveSummaryNote = ` [2부대 연전: 1차 잔여 ${wave2AttackerTroops.toLocaleString()}명 → 2차 ${sim2.outcome === "VICTORY" ? "격파" : "패배"}]`;
      } else {
        waveSummaryNote = " [2부대 연전: 1차 수비군 돌파 실패]";
      }
    }
    }

    // ★ 전장 손맛 핵심 1 (enableClashAndCapturePhases === true): 도착 직후 0초 즉석 정산 금지 → 10초 쌍검 교전 모션 개시!
    if (params.enableClashAndCapturePhases && !march.battleEndsAt) {
      const clashMs = calculateEffectiveClashDurationMs(seasonSpeed);
      const skillName = commanderPg?.general.skillName ?? "돌격 진군";
      const totalDefenderStart = castleTotalDefenderStart ?? defenderPower * waveCount;
      const previewDefenderName = enemyHomeCastle
        ? `${enemyHomeCastle.nickname} 본성 (주둔·내성·1~5부대)`
        : city
          ? `${city.name} 수비군`
          : waveCount >= 2
            ? `${garrisonInfo.defenderName} (2부대)`
            : garrisonInfo.defenderName;
      newlySpawnedMarches.push({
        ...march,
        arrivesAt: new Date(nowMs).toISOString(),
        battleEndsAt: new Date(nowMs + clashMs).toISOString(),
        battleOutcome: sim.outcome,
        battlePreview: {
          defenderName: previewDefenderName,
          attackerStartTroops: Math.max(100, squad.troopsCount),
          attackerEndTroops: Math.max(0, sim.remainingAttackerTroops),
          defenderStartTroops: totalDefenderStart,
          defenderEndTroops: Math.max(0, totalDefenderStart - sim.defenderLosses),
          skillCallout: enemyHomeCastle
            ? `${commanderName} · 상대 성 3단계 공성 개시!`
            : waveCount >= 2
              ? `${commanderName} · 2부대 연전 돌격!`
              : `${commanderName} · ${skillName}!`,
          outcome: sim.outcome,
          seed: battleSeed,
        },
      });
      battleStartedAlerts.push({
        q: tile.q,
        r: tile.r,
        text: `⚔️ (${tile.q},${tile.r}) ${commanderName} vs ${previewDefenderName} 교전 개시! (출전 ${Math.max(100, squad.troopsCount).toLocaleString()}명)`,
      });
      continue;
    }

    // 교전 모션 완료 → 실제 승패·손실 정산 확정!
    resolvedMarchIds.push(march.id);

    const isVictory = sim.outcome === "VICTORY";
    const remainingTroops = Math.max(100, sim.remainingAttackerTroops);
    // A-2 단일 출처: 토스트 · 전보 · 의관/막사 패널 모두 resolveBattleCasualtySummary(50% 회수) + 역할 추가 회수(운송+5%/수비+10%)
    const casualty = resolveBattleCasualtySummary(sim.attackerLosses);
    const extraWounded = Math.round(sim.attackerLosses * roleBonuses.extraWoundedRecoveryRatio);
    const woundedAdded = Math.min(sim.attackerLosses, casualty.woundedRecovered + extraWounded);
    nextPlayer = {
      ...nextPlayer,
      woundedTroops: (nextPlayer.woundedTroops ?? 0) + woundedAdded,
      meritPoints: (nextPlayer.meritPoints ?? 0) + (sim.telemetry.meritEarned ?? (isVictory ? 280 : 80)),
    };

    const actualLossPct = Math.round((sim.attackerLosses / Math.max(1, squad.troopsCount)) * 1000) / 10;
    const withinPredictedRange =
      sim.attackerLosses >= preBattlePlan.expectedLossMin &&
      sim.attackerLosses <= preBattlePlan.expectedLossMax;
    const outcomeKr =
      sim.outcome === "VICTORY" ? "승리" : sim.outcome === "DEFEAT" ? "패배" : "무승부";
    // 19차 #8: 전투 종료 전보에 출진 전 승률·예상 손실과 실제 손실·결과를 나란히 기록!
    const predictVsActualLine = `[예측 vs 실제] 출진 전 승률 ${unifiedOdds.winRatePercent}%(${unifiedOdds.verdictTierLabel} · 사기 ${unifiedOdds.morale}% ×${unifiedOdds.moraleMultiplier.toFixed(2)}) · 예상 손실 ${preBattlePlan.expectedLossMin}~${preBattlePlan.expectedLossMax}명(${preBattlePlan.expectedLossPctLabel}) → 실제 ${outcomeKr} · 손실 ${sim.attackerLosses}명(${actualLossPct}%, ${withinPredictedRange ? "범위 내 수렴 ✓" : "범위 외"})`;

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
      summary: `${predictVsActualLine} | ${sim.summary}`,
      telemetry: sim.telemetry,
      createdAt: new Date(nowMs).toISOString(),
    };
    nextReports = [report, ...nextReports].slice(0, 30);

    let streakCount = 0;
    let streakMerit = 0;
    let isMusou = false;
    let shutdownByName: string | null = null;
    let shutdownStreakCount = 0;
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
      // 성채 공성 승리 또는 레거시 즉시 정산 모드에서는 즉시 전리품 지급; 런타임 3분 점령 모드에서는 점령 완료 시 수령
      if ((city && cityIdx >= 0) || !params.enableClashAndCapturePhases) {
        nextPlayer = {
          ...nextPlayer,
          resources: {
            ...nextPlayer.resources,
            food: addResourceRespectingCap(nextPlayer.resources.food, resAdd.food, nextPlayer.storageCap).next,
            wood: addResourceRespectingCap(nextPlayer.resources.wood, resAdd.wood, nextPlayer.storageCap).next,
            iron: addResourceRespectingCap(nextPlayer.resources.iron, resAdd.iron, nextPlayer.storageCap).next,
            stone: addResourceRespectingCap(nextPlayer.resources.stone, resAdd.stone, nextPlayer.storageCap).next,
          },
          hourlyRates: {
            ...nextPlayer.hourlyRates,
            food: nextPlayer.hourlyRates.food + (tile.resourceType === "FOOD" ? lv * 60 : 20),
            wood: nextPlayer.hourlyRates.wood + (tile.resourceType === "WOOD" ? lv * 60 : 20),
            iron: nextPlayer.hourlyRates.iron + (tile.resourceType === "IRON" ? lv * 50 : 15),
            stone: nextPlayer.hourlyRates.stone + (tile.resourceType === "STONE" ? lv * 50 : 15),
          },
        };
      }

      // 무장 경험치 지급 및 레벨업 (HeroDetailSheet와 동일 공식: 필요 EXP = max(250, level * 250), 상한 Lv.50)
      const memberIds = new Set(squadMembers.map((m) => m.id));
      nextGenerals = nextGenerals.map((pg) => {
        if (!memberIds.has(pg.id)) return pg;
        let nextLv = pg.level;
        const expGained = 240 + lv * 120;
        let nextExp = pg.exp + expGained;
        while (nextLv < 50) {
          const req = Math.max(250, nextLv * 250);
          if (nextExp < req) break;
          nextExp -= req;
          nextLv += 1;
        }
        if (pg.id === squad.commanderPgId) {
          floatingTexts.push({
            id: `ft-exp-${squad.id}-${nowMs}`,
            q: tile.q,
            r: tile.r,
            text: nextLv > pg.level ? `⬆️ ${pg.general.name} Lv.${nextLv} (+${expGained} EXP)` : `✨ EXP +${expGained}`,
            color: nextLv > pg.level ? "#FDE047" : "#38BDF8",
            startMs: nowMs + 250,
            endMs: nowMs + 2400,
          });
        }
        return {
          ...pg,
          level: nextLv,
          exp: nextLv >= 50 ? 0 : nextExp,
        };
      });

      // B-8: 실제 전투 연쇄 연참 카운트 (자기 전력 40% 미만 파밍 방지 준수 — 쉬움 난이도 계수 0.88x로 억울한 누락 방지)
      const minEligiblePower = Math.round(squad.troopsCount * 0.4);
      const prevStreak = nextStreaks[squad.id];
      const withinChainWindow = prevStreak && nowMs - prevStreak.lastBattleAtMs <= 10 * 60 * 1000;
      if (Math.max(defenderPower, baseDefenderPower) >= minEligiblePower) {
        streakCount = (withinChainWindow ? prevStreak.count : 0) + 1;
        streakMerit = (withinChainWindow ? prevStreak.totalMerit : 0) + (sim.telemetry.meritEarned || 420);
        isMusou = streakCount >= 5 || streakMerit >= 3000;
        nextStreaks[squad.id] = {
          count: streakCount,
          totalMerit: streakMerit,
          lastBattleAtMs: nowMs,
        };
      }

      // B-7: 정통 2단계 성채 공성 (① 수비군 격파 → ② 성벽 내구도 파괴 + 원거리 5% 이하 마무리 불가)
      let startedTileCapture = false;
      if (city && cityIdx >= 0) {
        const prevGarrison = Math.max(0, city.garrisonPower ?? 0);
        const garrisonLost = prevGarrison > 0 ? Math.min(prevGarrison, Math.max(1, sim.defenderLosses)) : 0;
        const nextGarrison = Math.max(0, prevGarrison - garrisonLost);
        const alreadyBreachingWall = city.currentDurability < city.maxDurability;

        if (!alreadyBreachingWall && prevGarrison > 0 && nextGarrison > 0) {
          // ①단계: 성채 수비군이 아직 남아있으면 성벽 내구도는 유지하고 수비군부터 격파!
          nextCities[cityIdx] = {
            ...city,
            garrisonPower: nextGarrison,
          };
          nextCityPatches[city.id] = {
            currentDurability: city.currentDurability,
            garrisonPower: nextGarrison,
          };
          summaryToast = `⚔️ [${city.name}] ①단계 수비군 격파 -${garrisonLost.toLocaleString()}명 (잔여 수비군 ${nextGarrison.toLocaleString()}명)`;
          floatingTexts.push({
            id: `ft-garrison-${city.id}-${nowMs}`,
            q: tile.q,
            r: tile.r,
            text: `⚔️ 수비군 -${garrisonLost.toLocaleString()}`,
            color: "#F87171",
            startMs: nowMs,
            endMs: nowMs + 2000,
          });
        } else {
          // ②단계: 수비군 전멸(또는 이미 0) → 성벽 내구도 공략! (수비군을 방금 전멸시켰으면 50% 돌파 피해 적용)
          const threshold = Math.max(1, Math.ceil(city.maxDurability * 0.05));
          const fullSiegeDmg = Math.max(120, Math.round(sim.siegeDamage * 1.4 * roleBonuses.siegeMult));
          const justClearedGarrison = prevGarrison > 0 && nextGarrison === 0;
          const siegeDmg = justClearedGarrison ? Math.max(80, Math.round(fullSiegeDmg * 0.5)) : fullSiegeDmg;
          const rawNextDur = Math.max(0, city.currentDurability - siegeDmg);
          const isRanged = squad.troopType === "ARCHER";

          if (isRanged && rawNextDur <= threshold) {
            rangedFinalTickBlocked = true;
            const clampedDur = Math.min(city.currentDurability, threshold);
            nextCities[cityIdx] = {
              ...city,
              currentDurability: clampedDur,
              garrisonPower: 0,
            };
            nextCityPatches[city.id] = {
              currentDurability: clampedDur,
              garrisonPower: 0,
            };
            summaryToast = `🏹 성벽 5% 이하(${clampedDur}/${city.maxDurability})! 원거리로 마무리 불가 — 근접 부대를 투입하세요!`;
          } else if (rawNextDur <= 0) {
            const don = resolveCityDonationInfo(city);
            const occupiedAtIso = new Date(nowMs).toISOString();
            const holdConfirmedAtIso = new Date(
              calculateHoldConfirmedAtWithNightFreeze({
                occupiedAtMs: nowMs,
                baseHoldSeconds: params.snapshot.season.holdDurationSeconds || 43200,
                speedMultiplier: params.snapshot.season.speedMultiplier || 1,
                nightStartHourKst: params.snapshot.season.nightShieldStartHour,
                nightEndHourKst: params.snapshot.season.nightShieldEndHour,
              })
            ).toISOString();
            cityCapturedName = city.name;
            donationNote = `${don.recipientLabel} · ${don.itemLabel}`;
            nextCities[cityIdx] = {
              ...city,
              currentDurability: 0,
              garrisonPower: 0,
              ownerPlayerId: nextPlayer.id,
              occupiedAt: occupiedAtIso,
              holdConfirmedAt: holdConfirmedAtIso,
              status: "HOLDING",
            };
            nextCityPatches[city.id] = {
              currentDurability: 0,
              garrisonPower: 0,
              ownerPlayerId: nextPlayer.id,
              occupiedAt: occupiedAtIso,
              holdConfirmedAt: holdConfirmedAtIso,
              status: "HOLDING",
            };
            summaryToast = `👑 [${city.name}] 함락 완료! 수성 카운트다운 개시 · 기부 대상: ${donationNote}`;
            floatingTexts.push({
              id: `ft-city-${city.id}-${nowMs}`,
              q: tile.q,
              r: tile.r,
              text: `👑 ${city.name} 함락!`,
              color: "#FDE047",
              startMs: nowMs,
              endMs: nowMs + 2400,
            });
          } else {
            nextCities[cityIdx] = {
              ...city,
              currentDurability: rawNextDur,
              garrisonPower: 0,
            };
            nextCityPatches[city.id] = {
              currentDurability: rawNextDur,
              garrisonPower: 0,
            };
            summaryToast = justClearedGarrison
              ? `🔥 [${city.name}] 수비군 전멸! ②단계 성벽 공성 돌입 (-${siegeDmg}, 잔여 ${rawNextDur}/${city.maxDurability})`
              : `⚔️ [${city.name}] ②단계 공성 승리! 성벽 내구도 -${siegeDmg} (${rawNextDur}/${city.maxDurability})`;
            floatingTexts.push({
              id: `ft-siege-${city.id}-${nowMs}`,
              q: tile.q,
              r: tile.r,
              text: justClearedGarrison ? `🔥 돌파! 성벽 -${siegeDmg}` : `💥 성벽 -${siegeDmg}`,
              color: "#FB923C",
              startMs: nowMs,
              endMs: nowMs + 2000,
            });
          }
        }
      } else if (enemyHomeCastle) {
        // 정통 SLG 상대 주성(2×2) 함락 5단계 SSOT: 15분 폐허·승리깃발 · 반경 3칸 중립화 · 외곽 자동 천도(60분 보호막·예비병 50% 복구) · 24시간 약탈 쿨타임
        const castleMaxDurability = calculateEnemyCastleMaxDurability(enemyHomeCastle);
        const estimatedSiegeDmg = estimateEnemyCastleSiegeDamage({
          troopType: squad.troopType,
          remainingTroops,
          siegeBonusMult: roleBonuses.siegeMult,
        });
        const priorCastleFallReport = nextReports
          .slice(1)
          .find(
            (r) =>
              r.summary.includes("[주성 함락]") &&
              r.summary.includes(enemyHomeCastle.nickname)
          );
        const lastLootedAtMs = priorCastleFallReport
          ? Date.parse(priorCastleFallReport.createdAt)
          : null;
        const plan = buildServerCastleFallMutationPlan({
          defender: enemyHomeCastle,
          attackerPlayerId: nextPlayer.id,
          attackerAllianceId: nextPlayer.allianceId,
          tiles: nextTiles,
          cities: nextCities,
          players: nextPlayers,
          lastLootedAtMs,
          nowMs,
        });
        const { exilePlan, fallRewards } = plan;

        // 1) 전리품 약탈 자원 및 보너스 전공 지급 (동일 대상 24시간 쿨타임 시 0)
        nextPlayer = {
          ...nextPlayer,
          resources: {
            ...nextPlayer.resources,
            food: addResourceRespectingCap(nextPlayer.resources.food, fallRewards.food, nextPlayer.storageCap).next,
            wood: addResourceRespectingCap(nextPlayer.resources.wood, fallRewards.wood, nextPlayer.storageCap).next,
            iron: addResourceRespectingCap(nextPlayer.resources.iron, fallRewards.iron, nextPlayer.storageCap).next,
            stone: addResourceRespectingCap(nextPlayer.resources.stone, fallRewards.stone, nextPlayer.storageCap).next,
          },
          meritPoints: (nextPlayer.meritPoints ?? 0) + fallRewards.merit,
        };

        // 2) 함락 2×2 공격자 귀속(15분 폐허·승리 깃발) + 반경 3칸 패배자 영토 중립화 + 유배 2×2 귀속
        const fallenKeys = new Set(plan.fallenFootprintCoords.map((pt) => `${pt.q},${pt.r}`));
        const anchorKey = `${enemyHomeCastle.homeQ},${enemyHomeCastle.homeR}`;
        const neutralizeKeys = new Set(plan.neutralizedSurroundingCoords.map((pt) => `${pt.q},${pt.r}`));
        const exileKeys = new Set(plan.exileFootprintCoords.map((pt) => `${pt.q},${pt.r}`));
        nextTiles = nextTiles.map((t) => {
          const tk = `${t.q},${t.r}`;
          if (fallenKeys.has(tk)) {
            const isAnchor = tk === anchorKey;
            const patch = {
              ownerPlayerId: nextPlayer.id,
              ownerAllianceId: nextPlayer.allianceId,
              ...(isAnchor
                ? {
                    castleRuinUntil: plan.ruinUntilIso,
                    castleRuinBannerLabel: nextPlayer.nickname,
                  }
                : {}),
            };
            nextTilePatches[tk] = { ...(nextTilePatches[tk] ?? {}), ...patch };
            return { ...t, ...patch };
          }
          if (neutralizeKeys.has(tk)) {
            const patch = { ownerPlayerId: null, ownerAllianceId: null };
            nextTilePatches[tk] = { ...(nextTilePatches[tk] ?? {}), ...patch };
            return { ...t, ...patch };
          }
          if (exileKeys.has(tk)) {
            const patch = {
              ownerPlayerId: enemyHomeCastle.id,
              ownerAllianceId: enemyHomeCastle.allianceId,
            };
            nextTilePatches[tk] = { ...(nextTilePatches[tk] ?? {}), ...patch };
            return { ...t, ...patch };
          }
          return t;
        });

        // 3) 상대 군주 외곽 안전지대 자동 천도 + 60분 보호막 + 예비병 50% 복구 (내성·장수 100% 보존)
        nextPlayers = nextPlayers.map((p) =>
          p.id === enemyHomeCastle.id
            ? {
                ...p,
                ...(exilePlan.status === "CAPTIVE_AND_EXILED" && exilePlan.exileCoord
                  ? { homeQ: exilePlan.exileCoord.q, homeR: exilePlan.exileCoord.r }
                  : {}),
                newbieShieldUntil: exilePlan.exileShieldUntilIso,
                reserveTroops: plan.defenderRestoredReserveTroops,
              }
            : p
        );

        // 4) 전보 요약에 함락·폐허·주변 중립화·유배·전리품 결과 기록
        nextReports = nextReports.map((r, i) =>
          i === 0
            ? {
                ...r,
                siegeDamage: Math.max(castleMaxDurability, estimatedSiegeDmg),
                summary: `${r.summary}${plan.reportSummarySuffix}`,
              }
            : r
        );

        const exileTag =
          exilePlan.status === "CAPTIVE_AND_EXILED" && exilePlan.exileCoord
            ? `외곽 천도(${exilePlan.exileCoord.q},${exilePlan.exileCoord.r})`
            : "재기 보호막";
        const neutTag =
          plan.neutralizedSurroundingCoords.length > 0
            ? ` · 주변 ${plan.neutralizedSurroundingCoords.length}칸 중립화`
            : "";
        summaryToast = `👑 [${enemyHomeCastle.nickname}] 주성 함락! (${exileTag}${neutTag}) · 15분 폐허 점령 · 전공+${fallRewards.merit.toLocaleString()}`;
        floatingTexts.push({
          id: `ft-castle-fall-${enemyHomeCastle.id}-${nowMs}`,
          q: enemyHomeCastle.homeQ,
          r: enemyHomeCastle.homeR,
          text: `👑 ${enemyHomeCastle.nickname} 주성 함락!`,
          color: "#FDE047",
          startMs: nowMs,
          endMs: nowMs + 3200,
        });
      } else if (params.enableClashAndCapturePhases) {
        // ★ 전장 손맛 핵심 2: 일반 토지는 0초 즉시 점령 금지!
        // 수비군 격파 → 1x 기준 3분(180초, 배속 연동) 점령 진행 중 + 적 AI 방해 부대 난입 가능!
        // 점령 완료 시점에 영토 소유권·자원 보상 지급 후 귀환/현지주둔 분기!
        startedTileCapture = true;
        const captureDurMs = params.instantCapture
          ? 1_000
          : calculateEffectiveTileCaptureDurationMs(seasonSpeed);
        const tileKey = `${tile.q},${tile.r}`;
        // 원거리 AI 방해 난입 제거: 수비군 격파 후 방해 출격 없이 순수 점령 타이머 진행
        nextCapturingTiles[tileKey] = {
          tileKey,
          q: tile.q,
          r: tile.r,
          squadId: squad.id,
          squadName: squad.name,
          commanderName,
          commanderPortraitUrl,
          troopType: squad.troopType,
          startedAtMs: nowMs,
          completesAtMs: nowMs + captureDurMs,
          totalDurationMs: captureDurMs,
          autoReturnAfterCapture: squad.autoReturn !== false,
          pendingRewards: {
            food: resAdd.food,
            wood: resAdd.wood,
            iron: resAdd.iron,
            stone: resAdd.stone,
            hourlyFood: tile.resourceType === "FOOD" ? lv * 60 : 20,
            hourlyWood: tile.resourceType === "WOOD" ? lv * 60 : 20,
            hourlyIron: tile.resourceType === "IRON" ? lv * 50 : 15,
            hourlyStone: tile.resourceType === "STONE" ? lv * 50 : 15,
          },
          interceptor: null,
        };

        // 부대는 점령 완료까지 해당 타일에 잔류(수비 주둔)하며 잔여 병력을 유지!
        nextSquads[squadIdx] = {
          ...squad,
          troopsCount: remainingTroops,
          status: "GARRISONED",
          currentQ: tile.q,
          currentR: tile.r,
        };

        const capSecLabel = formatCaptureSecShort(Math.ceil(captureDurMs / 1000));
        const streakSuffix = streakCount >= 3 ? ` · 🔥 ${streakCount}연참!` : "";
        summaryToast = `⚔️ (${tile.q},${tile.r}) 수비군 격파!${waveSummaryNote} 잔여 ${remainingTroops.toLocaleString()}명 · 점령 진행 (${capSecLabel})${streakSuffix}`;
        floatingTexts.push({
          id: `ft-capstart-${tileKey}-${nowMs}`,
          q: tile.q,
          r: tile.r,
          text: `🚩 점령 개시 (${capSecLabel})`,
          color: "#FDE047",
          startMs: nowMs,
          endMs: nowMs + 2000,
        });
      } else {
        // 레거시 1회 호출 즉시 정산 호환 분기 (기존 단위 테스트 하위 호환)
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
        const streakSuffix = streakCount >= 3 ? ` · 🔥 ${streakCount}연참 달성!` : "";
        summaryToast = `🏆 (${tile.q}, ${tile.r}) 점령 승리! 손실 -${sim.attackerLosses}명 · 식량+${resAdd.food}/목재+${resAdd.wood}${streakSuffix}`;
      }

      // 성채 공성 승리 후 자동 귀환 vs 현지 주둔 (일반 토지는 점령 완료 시점에 분기!)
      if (!startedTileCapture) {
        if (squad.autoReturn === false && !city) {
          nextSquads[squadIdx] = {
            ...squad,
            troopsCount: remainingTroops,
            status: "GARRISONED",
            currentQ: tile.q,
            currentR: tile.r,
          };
        } else {
          const rawRetSec = calculateUnifiedMarchDurationSeconds({
            distanceTiles: dist,
            isDefeatReturn: true,
            speedMultiplier: seasonSpeed,
          });
          // 귀환 행군이 화면에서 분명히 보이도록 최소 2.2초 보장
          const retSec = Math.max(2.2, rawRetSec);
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
            targetQ: effectiveHomeQ,
            targetR: effectiveHomeR,
            departedAt: new Date(nowMs).toISOString(),
            battleEndsAt: null,
            arrivesAt: new Date(nowMs + Math.round(retSec * 1000)).toISOString(),
            status: "MARCHING",
            battleOutcome: "VICTORY",
            commanderName,
            commanderPortraitUrl,
            commanderRarity: commanderPg?.general.rarity ?? 5,
          });
        }
      }
    } else {
      // B-5 + 23차 #10: 패배 → 연참 중이었다면 [천하무쌍/연참 저지 역전] 기록 + 6초/타일 산개 귀환!
      const brokenStreak = nextStreaks[squad.id];
      if (brokenStreak && brokenStreak.count >= 3) {
        shutdownByName = city ? `${city.name} 수비군` : garrisonInfo.defenderName;
        shutdownStreakCount = brokenStreak.count;
      }
      delete nextStreaks[squad.id];
      const returnDest = findNearestFriendlyFortOrHome(
        nextTiles,
        { ...nextPlayer, homeQ: effectiveHomeQ, homeR: effectiveHomeR },
        tile.q,
        tile.r
      );
      const retDist = Math.max(1, new HexCoord(tile.q, tile.r).distanceTo(new HexCoord(returnDest.q, returnDest.r)));
      const rawScatterReturnSec = calculateUnifiedMarchDurationSeconds({
        distanceTiles: retDist,
        isDefeatReturn: true,
        speedMultiplier: seasonSpeed,
      });
      scatterReturnSec = Math.max(2.4, rawScatterReturnSec);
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
        arrivesAt: new Date(nowMs + Math.round(scatterReturnSec * 1000)).toISOString(),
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
      } else if (shutdownByName && shutdownStreakCount >= 3) {
        const shutdownParticle =
          shutdownByName.charCodeAt(shutdownByName.length - 1) >= 0xac00 &&
          shutdownByName.charCodeAt(shutdownByName.length - 1) <= 0xd7a3 &&
          (shutdownByName.charCodeAt(shutdownByName.length - 1) - 0xac00) % 28 === 0
            ? "가"
            : "이";
        summaryToast = `⚡ [연참 저지 역전!] ${shutdownByName}${shutdownParticle} ${commanderName}의 ${shutdownStreakCount}연참을 종결! 손실 -${sim.attackerLosses}명(${lossPct}%) · 산개 귀환(${scatterReturnSec}초)`;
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
      shutdownByName,
      shutdownStreakCount,
    });
  }

  const syncedSquads = recalculateSquadsMaxTroops({
    squads: nextSquads,
    generals: nextGenerals,
    barracksLevel: nextPlayer.buildings.barracks ?? 1,
  });

  return {
    snapshot: {
      ...params.snapshot,
      tiles: nextTiles,
      cities: nextCities,
      players: [...nextPlayers.filter((p) => p.id !== nextPlayer.id), nextPlayer],
      activeMarches: [...remainingMarches, ...newlySpawnedMarches],
      myPlayer: nextPlayer,
      myGenerals: nextGenerals,
      mySquads: syncedSquads,
      myBattleReports: nextReports,
    },
    tilePatches: nextTilePatches,
    cityPatches: nextCityPatches,
    squadStreaks: nextStreaks,
    capturingTiles: nextCapturingTiles,
    events,
    battleStartedAlerts,
    floatingTexts,
    arrivedSquadIds,
    resolvedMarchIds,
    queueNotifications,
    changed: true,
  };
}

function formatCaptureSecShort(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}분 ${rem}초` : `${rem}초`;
}

/**
 * ★ 전장 손맛 핵심 2-B: 진행 중인 3분 토지 점령 카운트다운 + 적 AI 난입 방해 전투 틱
 * - 적 방해 부대 도착 시 6초(배속 연동 최소 2.5초) 방어 교전 모션
 * - 방어 승리: 연참 +1 · 점령 20% 보너스 단축
 * - 방어 패배: 점령 즉시 무산 · 아군 부대 산개 귀환
 * - 카운트다운 0 도달: 영토 소유 확정 · 보상 지급 · (귀환 or 현지 잔류) 분기!
 */
export function guestTickCapturingTiles(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly squadStreaks: Record<string, GuestSquadStreakState>;
  readonly capturingTiles: Record<string, TileCaptureProgressEntity>;
  readonly overrideHomeCoord?: { readonly q: number; readonly r: number } | null;
  readonly nowMs?: number;
}): {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly squadStreaks: Record<string, GuestSquadStreakState>;
  readonly capturingTiles: Record<string, TileCaptureProgressEntity>;
  readonly notifications: Array<{ readonly type: "ok" | "err"; readonly text: string }>;
  readonly floatingTexts: WorldFloatingTextEvent[];
  readonly clashStarted: boolean;
  readonly captureCompletedCount: number;
  readonly changed: boolean;
} {
  const nowMs = params.nowMs ?? Date.now();
  const entries = Object.values(params.capturingTiles);
  const player = params.snapshot.myPlayer;
  if (!player || entries.length === 0) {
    return {
      snapshot: params.snapshot,
      tilePatches: params.tilePatches,
      squadStreaks: params.squadStreaks,
      capturingTiles: params.capturingTiles,
      notifications: [],
      floatingTexts: [],
      clashStarted: false,
      captureCompletedCount: 0,
      changed: false,
    };
  }

  const seasonSpeed = Math.max(1, params.snapshot.season.speedMultiplier ?? 1);
  let nextPlayer = player;
  let nextTiles = [...params.snapshot.tiles];
  let nextSquads = [...params.snapshot.mySquads];
  let nextGenerals = [...params.snapshot.myGenerals];
  let nextReports = [...params.snapshot.myBattleReports];
  let nextMarches = [...params.snapshot.activeMarches];
  const nextTilePatches: Record<string, GuestTilePatch> = { ...params.tilePatches };
  const nextStreaks: Record<string, GuestSquadStreakState> = { ...params.squadStreaks };
  const nextCapturing: Record<string, TileCaptureProgressEntity> = { ...params.capturingTiles };
  const notifications: Array<{ readonly type: "ok" | "err"; readonly text: string }> = [];
  const floatingTexts: WorldFloatingTextEvent[] = [];
  let clashStarted = false;
  let captureCompletedCount = 0;
  let changed = false;

  for (const cap of entries) {
    const squadIdx = nextSquads.findIndex((s) => s.id === cap.squadId);
    const squad = squadIdx >= 0 ? nextSquads[squadIdx]! : null;

    // 1) 적 AI 방해 부대가 도착해 방어 교전 개시!
    if (
      cap.interceptor &&
      !cap.interceptor.resolved &&
      !cap.interceptor.battleEndsAtMs &&
      cap.interceptor.arrivesAtMs <= nowMs
    ) {
      const clashDurMs = Math.max(2500, Math.round((INTERCEPT_CLASH_BASE_SECONDS * 1000) / seasonSpeed));
      const myTroops = Math.max(100, squad?.troopsCount ?? 600);
      const enemyPower = cap.interceptor.power;
      // 아군 현지 수비 보너스(+12% 진지 방어) 반영
      const playerWins = myTroops * 1.12 >= enemyPower * (0.85 + (((cap.q * 13 + cap.r * 7) % 25) / 100));
      const myLoss = Math.round(myTroops * (playerWins ? 0.12 : 0.32));
      const enemyLoss = Math.round(enemyPower * (playerWins ? 0.85 : 0.35));

      nextCapturing[cap.tileKey] = {
        ...cap,
        interceptor: {
          ...cap.interceptor,
          battleEndsAtMs: nowMs + clashDurMs,
          battlePreview: {
            attackerStartTroops: myTroops,
            attackerEndTroops: Math.max(100, myTroops - myLoss),
            defenderStartTroops: enemyPower,
            defenderEndTroops: Math.max(0, enemyPower - enemyLoss),
            skillCallout: `${cap.commanderName} · 점령 진지 사수!`,
            playerWins,
          },
        },
      };
      clashStarted = true;
      changed = true;
      const intName = cap.interceptor.attackerName;
      const intLast = intName.charCodeAt(intName.length - 1);
      const intParticle = intLast >= 0xac00 && intLast <= 0xd7a3 && (intLast - 0xac00) % 28 === 0 ? "가" : "이";
      notifications.push({
        type: "err",
        text: `⚔️ [적 난입!] ${intName}${intParticle} (${cap.q},${cap.r}) 점령을 방해하러 교전 개시!`,
      });
      continue;
    }

    // 2) 적 AI 방해 교전 종료 정산!
    if (
      cap.interceptor &&
      !cap.interceptor.resolved &&
      cap.interceptor.battleEndsAtMs &&
      cap.interceptor.battleEndsAtMs <= nowMs
    ) {
      changed = true;
      const preview = cap.interceptor.battlePreview;
      const playerWins = preview ? preview.playerWins : true;
      const myTroops = Math.max(100, squad?.troopsCount ?? 600);
      const afterTroops = preview ? preview.attackerEndTroops : Math.max(100, Math.round(myTroops * 0.86));
      const losses = Math.max(10, myTroops - afterTroops);
      const casualty = resolveBattleCasualtySummary(losses);

      nextPlayer = {
        ...nextPlayer,
        woundedTroops: (nextPlayer.woundedTroops ?? 0) + casualty.woundedRecovered,
        meritPoints: (nextPlayer.meritPoints ?? 0) + (playerWins ? 260 : 60),
      };

      const report: BattleReportEntity = {
        id: `guest-intercept-report-${nowMs}-${cap.q}-${cap.r}`,
        attackerPlayerId: nextPlayer.id,
        defenderPlayerId: null,
        targetQ: cap.q,
        targetR: cap.r,
        cityId: null,
        outcome: playerWins ? "VICTORY" : "DEFEAT",
        attackerLosses: losses,
        defenderLosses: preview
          ? Math.max(0, preview.defenderStartTroops - preview.defenderEndTroops)
          : Math.round(cap.interceptor.power * 0.7),
        siegeDamage: 0,
        rounds: [],
        summary: playerWins
          ? `[점령 방어 승리] (${cap.q},${cap.r}) 난입한 ${cap.interceptor.attackerName} 격퇴! 손실 -${losses}명 · 점령 지속`
          : `[점령 방어 패배] (${cap.q},${cap.r}) ${cap.interceptor.attackerName} 난입으로 점령 무산 · 손실 -${losses}명 · 후퇴`,
        createdAt: new Date(nowMs).toISOString(),
      };
      nextReports = [report, ...nextReports].slice(0, 30);

      if (playerWins) {
        if (squadIdx >= 0 && squad) {
          nextSquads[squadIdx] = { ...squad, troopsCount: afterTroops };
        }
        const prevStreak = nextStreaks[cap.squadId];
        const nextCount = (prevStreak?.count ?? 0) + 1;
        nextStreaks[cap.squadId] = {
          count: nextCount,
          totalMerit: (prevStreak?.totalMerit ?? 0) + 260,
          lastBattleAtMs: nowMs,
        };
        // 방어 승리 보너스: 남은 점령 시간 20% 단축!
        const remMs = Math.max(0, cap.completesAtMs - nowMs);
        const bonusCutMs = Math.round(remMs * 0.2);
        nextCapturing[cap.tileKey] = {
          ...cap,
          completesAtMs: Math.max(nowMs + 1000, cap.completesAtMs - bonusCutMs),
          interceptor: { ...cap.interceptor, resolved: true },
        };
        notifications.push({
          type: "ok",
          text: `🛡️ (${cap.q},${cap.r}) ${cap.interceptor.attackerName} 난입 격퇴! 손실 -${losses}명 · ${nextCount >= 2 ? `${nextCount}연참 · ` : ""}점령 20% 가속!`,
        });
        floatingTexts.push({
          id: `ft-defwin-${cap.tileKey}-${nowMs}`,
          q: cap.q,
          r: cap.r,
          text: nextCount >= 3 ? `🛡️ 난입 격퇴! 🔥${nextCount}연참` : "🛡️ 난입 격퇴! 점령 가속",
          color: "#34D399",
          startMs: nowMs,
          endMs: nowMs + 2200,
        });
      } else {
        // 방어 패배 → 점령 무산 + 본성/막사로 산개 귀환!
        delete nextCapturing[cap.tileKey];
        delete nextStreaks[cap.squadId];
        const retDest = findNearestFriendlyFortOrHome(nextTiles, nextPlayer, cap.q, cap.r);
        const retDist = Math.max(1, new HexCoord(cap.q, cap.r).distanceTo(new HexCoord(retDest.q, retDest.r)));
        const retSec = Math.max(
          2.5,
          calculateUnifiedMarchDurationSeconds({
            distanceTiles: retDist,
            isDefeatReturn: true,
            speedMultiplier: seasonSpeed,
          })
        );
        if (squadIdx >= 0 && squad) {
          nextSquads[squadIdx] = {
            ...squad,
            troopsCount: afterTroops,
            status: "MARCHING",
          };
        }
        nextMarches.push({
          id: `guest-capfail-ret-${cap.squadId}-${nowMs}`,
          seasonId: params.snapshot.season.id,
          playerId: nextPlayer.id,
          squadId: cap.squadId,
          actionType: "RETURN",
          originQ: cap.q,
          originR: cap.r,
          targetQ: retDest.q,
          targetR: retDest.r,
          departedAt: new Date(nowMs).toISOString(),
          battleEndsAt: null,
          arrivesAt: new Date(nowMs + Math.round(retSec * 1000)).toISOString(),
          status: "MARCHING",
          battleOutcome: "DEFEAT",
          commanderName: cap.commanderName,
          commanderPortraitUrl: cap.commanderPortraitUrl,
          commanderRarity: 5,
        });
        notifications.push({
          type: "err",
          text: `💥 (${cap.q},${cap.r}) ${cap.interceptor.attackerName} 난입 방어 패배! 점령이 무산되어 후퇴합니다(${retSec}초).`,
        });
        floatingTexts.push({
          id: `ft-capfail-${cap.tileKey}-${nowMs}`,
          q: cap.q,
          r: cap.r,
          text: "💥 점령 무산! 후퇴",
          color: "#F87171",
          startMs: nowMs,
          endMs: nowMs + 2400,
        });
      }
      continue;
    }

    // 3) 방어 교전 진행 중이면 완료 보류
    if (
      cap.interceptor &&
      !cap.interceptor.resolved &&
      cap.interceptor.battleEndsAtMs &&
      cap.interceptor.battleEndsAtMs > nowMs
    ) {
      continue;
    }

    // 4) 점령 3분 카운트다운 완료! → 영토 확정(+ 상한 초과 시 최저 레벨 자동 교체) + 자원 지급 + 귀환 vs 현지 잔류 분기!
    if (cap.completesAtMs <= nowMs) {
      changed = true;
      captureCompletedCount += 1;
      delete nextCapturing[cap.tileKey];

      // Cycle 1-2: 영토 상한 도달 시 최저 레벨 일반 토지 1칸 자동 포기(교체) — 본성 2×2 자동 보호!
      const { territoryCount: curTerritoryCount } = countOwnedTilesAndRoads(nextTiles, nextPlayer.id);
      if (curTerritoryCount >= nextPlayer.fameMaxTiles && nextPlayer.autoAbandonLowest !== false) {
        const victim = findLowestAbandonableTile({
          allTiles: nextTiles,
          player: nextPlayer,
          squads: nextSquads,
        });
        if (victim && (victim.q !== cap.q || victim.r !== cap.r)) {
          const vKey = `${victim.q},${victim.r}`;
          nextTiles = nextTiles.map((t) =>
            t.q === victim.q && t.r === victim.r
              ? { ...t, ownerPlayerId: null, ownerAllianceId: null }
              : t
          );
          // 《삼국지: 천하결전》 영토 상한 도달 시 저레벨 토지를 도로로 자동 전환해 연결선 유지!
          nextTiles = nextTiles.map((t) =>
            t.q === victim.q && t.r === victim.r ? { ...t, ownerPlayerId: nextPlayer.id, isRoad: true } : t
          );
          nextTilePatches[vKey] = {
            ...(nextTilePatches[vKey] ?? {}),
            ownerPlayerId: nextPlayer.id,
            ownerAllianceId: nextPlayer.allianceId,
            isRoad: true,
          };
          notifications.push({
            type: "ok",
            text: `🛤️ 영토 상한 도달: 저레벨 토지 (${victim.q},${victim.r} Lv.${victim.resourceLevel})를 도로로 자동 전환하고 신규 영토를 확보했습니다.`,
          });
        }
      }

      // 《삼국지: 천하결전》 토지 점령 완료 시 면전 보호시간(기본 10분) 자동 부여
      const protectedUntilIso = new Date(
        nowMs + calculateEffectiveTileProtectionMs(seasonSpeed)
      ).toISOString();
      const tIdx = nextTiles.findIndex((t) => t.q === cap.q && t.r === cap.r);
      const capturedTileLv = Math.max(1, (tIdx >= 0 ? nextTiles[tIdx]!.resourceLevel : 1) || 1);
      if (tIdx >= 0) {
        nextTiles[tIdx] = {
          ...nextTiles[tIdx]!,
          ownerPlayerId: nextPlayer.id,
          ownerAllianceId: nextPlayer.allianceId,
          protectedUntil: protectedUntilIso,
        };
      }
      nextTilePatches[cap.tileKey] = {
        ...(nextTilePatches[cap.tileKey] ?? {}),
        ownerPlayerId: nextPlayer.id,
        ownerAllianceId: nextPlayer.allianceId,
        protectedUntil: protectedUntilIso,
      };

      // 토지 점령 완료 보너스 무장 경험치(EXP) 지급 및 레벨업 처리
      const captureExpGain = 100 + capturedTileLv * 60;
      let levelUpLabel = "";
      if (squad) {
        const capMemberIds = new Set(
          [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId].filter((id): id is string => Boolean(id))
        );
        nextGenerals = nextGenerals.map((pg) => {
          if (!capMemberIds.has(pg.id)) return pg;
          let nextLv = pg.level;
          let nextExp = pg.exp + captureExpGain;
          while (nextLv < 50) {
            const req = Math.max(250, nextLv * 250);
            if (nextExp < req) break;
            nextExp -= req;
            nextLv += 1;
          }
          if (nextLv > pg.level && !levelUpLabel) {
            levelUpLabel = ` · ⬆️ ${pg.general.name} Lv.${nextLv}!`;
          }
          return {
            ...pg,
            level: nextLv,
            exp: nextLv >= 50 ? 0 : nextExp,
          };
        });
      }

      // 자원 + 시간당 생산량 지급 (점령 완료 시점에 실제 수령!)
      const rew = cap.pendingRewards;
      nextPlayer = syncGuestPlayerResources(nextPlayer, nowMs, seasonSpeed);
      nextPlayer = {
        ...nextPlayer,
        resources: {
          ...nextPlayer.resources,
          food: addResourceRespectingCap(nextPlayer.resources.food, rew.food, nextPlayer.storageCap).next,
          wood: addResourceRespectingCap(nextPlayer.resources.wood, rew.wood, nextPlayer.storageCap).next,
          iron: addResourceRespectingCap(nextPlayer.resources.iron, rew.iron, nextPlayer.storageCap).next,
          stone: addResourceRespectingCap(nextPlayer.resources.stone, rew.stone, nextPlayer.storageCap).next,
        },
        hourlyRates: {
          ...nextPlayer.hourlyRates,
          food: nextPlayer.hourlyRates.food + rew.hourlyFood,
          wood: nextPlayer.hourlyRates.wood + rew.hourlyWood,
          iron: nextPlayer.hourlyRates.iron + rew.hourlyIron,
          stone: nextPlayer.hourlyRates.stone + rew.hourlyStone,
        },
      };

      if (cap.autoReturnAfterCapture) {
        const effectiveHomeQ = params.overrideHomeCoord?.q ?? nextPlayer.homeQ;
        const effectiveHomeR = params.overrideHomeCoord?.r ?? nextPlayer.homeR;
        const retDist = Math.max(
          1,
          new HexCoord(cap.q, cap.r).distanceTo(new HexCoord(effectiveHomeQ, effectiveHomeR))
        );
        const retSec = Math.max(
          2.4,
          calculateUnifiedMarchDurationSeconds({
            distanceTiles: retDist,
            isDefeatReturn: true,
            speedMultiplier: seasonSpeed,
          })
        );
        if (squadIdx >= 0 && squad) {
          nextSquads[squadIdx] = { ...squad, status: "MARCHING" };
        }
        nextMarches.push({
          id: `guest-capdone-ret-${cap.squadId}-${nowMs}`,
          seasonId: params.snapshot.season.id,
          playerId: nextPlayer.id,
          squadId: cap.squadId,
          actionType: "RETURN",
          originQ: cap.q,
          originR: cap.r,
          targetQ: effectiveHomeQ,
          targetR: effectiveHomeR,
          departedAt: new Date(nowMs).toISOString(),
          battleEndsAt: null,
          arrivesAt: new Date(nowMs + Math.round(retSec * 1000)).toISOString(),
          status: "MARCHING",
          battleOutcome: "VICTORY",
          commanderName: cap.commanderName,
          commanderPortraitUrl: cap.commanderPortraitUrl,
          commanderRarity: 5,
        });
        notifications.push({
          type: "ok",
          text: `🚩 (${cap.q},${cap.r}) 점령 완료! EXP +${captureExpGain}${levelUpLabel} · 🛡️ 보호 10분 · 식+${rew.food}·목+${rew.wood} → 귀환 중(${retSec}초)`,
        });
      } else {
        if (squadIdx >= 0 && squad) {
          nextSquads[squadIdx] = {
            ...squad,
            status: "GARRISONED",
            currentQ: cap.q,
            currentR: cap.r,
          };
        }
        notifications.push({
          type: "ok",
          text: `⛺ (${cap.q},${cap.r}) 점령 완료! EXP +${captureExpGain}${levelUpLabel} · 🛡️ 보호 10분 · 식+${rew.food}·목+${rew.wood} · 현지 주둔`,
        });
      }

      floatingTexts.push({
        id: `ft-capdone-${cap.tileKey}-${nowMs}`,
        q: cap.q,
        r: cap.r,
        text: `🚩 점령 완료! EXP +${captureExpGain}${levelUpLabel}`,
        color: "#4ADE80",
        startMs: nowMs,
        endMs: nowMs + 2500,
      });
    }
  }

  if (!changed) {
    return {
      snapshot: params.snapshot,
      tilePatches: params.tilePatches,
      squadStreaks: params.squadStreaks,
      capturingTiles: params.capturingTiles,
      notifications: [],
      floatingTexts: [],
      clashStarted: false,
      captureCompletedCount: 0,
      changed: false,
    };
  }

  const syncedCapSquads = recalculateSquadsMaxTroops({
    squads: nextSquads,
    generals: nextGenerals,
    barracksLevel: nextPlayer.buildings.barracks ?? 1,
  });

  return {
    snapshot: {
      ...params.snapshot,
      tiles: nextTiles,
      myPlayer: nextPlayer,
      players: [...params.snapshot.players.filter((p) => p.id !== nextPlayer.id), nextPlayer],
      myGenerals: nextGenerals,
      mySquads: syncedCapSquads,
      activeMarches: nextMarches,
      myBattleReports: nextReports,
    },
    tilePatches: nextTilePatches,
    squadStreaks: nextStreaks,
    capturingTiles: nextCapturing,
    notifications,
    floatingTexts,
    clashStarted,
    captureCompletedCount,
    changed: true,
  };
}

/** 점령 진행 중인 타일에서 긴급 철수(점령 포기 + 본성 귀환 행군 시작) */
export function guestAbortTileCapture(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly capturingTiles: Record<string, TileCaptureProgressEntity>;
  readonly tileKey: string;
  readonly overrideHomeCoord?: { readonly q: number; readonly r: number } | null;
  readonly nowMs?: number;
}): {
  readonly ok: boolean;
  readonly snapshot: WorldSnapshotDto;
  readonly capturingTiles: Record<string, TileCaptureProgressEntity>;
  readonly message: string;
} {
  const nowMs = params.nowMs ?? Date.now();
  const cap = params.capturingTiles[params.tileKey];
  const player = params.snapshot.myPlayer;
  if (!cap || !player) {
    return { ok: false, snapshot: params.snapshot, capturingTiles: params.capturingTiles, message: "진행 중인 점령이 없습니다." };
  }
  const nextCapturing = { ...params.capturingTiles };
  delete nextCapturing[params.tileKey];

  const seasonSpeed = Math.max(1, params.snapshot.season.speedMultiplier ?? 1);
  const effectiveHomeQ = params.overrideHomeCoord?.q ?? player.homeQ;
  const effectiveHomeR = params.overrideHomeCoord?.r ?? player.homeR;
  const retDist = Math.max(
    1,
    new HexCoord(cap.q, cap.r).distanceTo(new HexCoord(effectiveHomeQ, effectiveHomeR))
  );
  const retSec = Math.max(
    2.4,
    calculateUnifiedMarchDurationSeconds({
      distanceTiles: retDist,
      isDefeatReturn: true,
      speedMultiplier: seasonSpeed,
    })
  );
  const nextSquads = params.snapshot.mySquads.map((s) =>
    s.id === cap.squadId ? { ...s, status: "MARCHING" as const } : s
  );
  const returnMarch: MarchEntity = {
    id: `guest-capabort-ret-${cap.squadId}-${nowMs}`,
    seasonId: params.snapshot.season.id,
    playerId: player.id,
    squadId: cap.squadId,
    actionType: "RETURN",
    originQ: cap.q,
    originR: cap.r,
    targetQ: effectiveHomeQ,
    targetR: effectiveHomeR,
    departedAt: new Date(nowMs).toISOString(),
    battleEndsAt: null,
    arrivesAt: new Date(nowMs + Math.round(retSec * 1000)).toISOString(),
    status: "MARCHING",
    battleOutcome: null,
    commanderName: cap.commanderName,
    commanderPortraitUrl: cap.commanderPortraitUrl,
    commanderRarity: 5,
  };
  return {
    ok: true,
    snapshot: {
      ...params.snapshot,
      mySquads: nextSquads,
      activeMarches: [...params.snapshot.activeMarches, returnMarch],
    },
    capturingTiles: nextCapturing,
    message: `🏃 (${cap.q},${cap.r}) 점령을 포기하고 본성으로 철수합니다 (${retSec}초).`,
  };
}

/**
 * ★ 전장 손맛 핵심 4: 배속(1x/3x/5x/30x) 변경 시 진행 중인 모든 행군·교전·점령·난입 타이머를 실시간 비례 재계산!
 * - 진행률(p)을 그대로 보존해 부대가 순간이동·뒤로 튐 없이 그 자리에서 바로 빨라짐!
 */
export function guestRescaleTimersForSpeedChange(params: {
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly capturingTiles: Record<string, TileCaptureProgressEntity>;
  readonly incomingEnemyMarches?: ReadonlyArray<IncomingEnemyMarch>;
  readonly prevSpeed: number;
  readonly nextSpeed: number;
  readonly nowMs: number;
}): {
  readonly activeMarches: MarchEntity[];
  readonly capturingTiles: Record<string, TileCaptureProgressEntity>;
  readonly incomingEnemyMarches: IncomingEnemyMarch[];
} {
  const ratio = Math.max(1, params.prevSpeed) / Math.max(1, params.nextSpeed);
  if (Math.abs(ratio - 1) < 0.001) {
    return {
      activeMarches: [...params.activeMarches],
      capturingTiles: params.capturingTiles,
      incomingEnemyMarches: [...(params.incomingEnemyMarches ?? [])],
    };
  }
  const nowMs = params.nowMs;

  const nextMarches = params.activeMarches.map((m) => {
    if (m.status !== "MARCHING") return m;
    const startMs = Date.parse(m.departedAt);
    const arrMs = Date.parse(m.arrivesAt);
    const battleMs = m.battleEndsAt ? Date.parse(m.battleEndsAt) : null;

    // (a) 현재 교전 모션 중
    if (battleMs && nowMs >= arrMs && battleMs > nowMs) {
      const remBattle = Math.max(1500, Math.round((battleMs - nowMs) * ratio));
      return {
        ...m,
        battleEndsAt: new Date(nowMs + remBattle).toISOString(),
      };
    }

    // (b) 행군/귀환 이동 중 (현재 진행률 p를 유지하면서 남은 시간만 ratio로 조정!)
    if (arrMs > nowMs) {
      const total = Math.max(1000, arrMs - startMs);
      const p = Math.max(0, Math.min(0.96, (nowMs - startMs) / total));
      const remMs = Math.max(800, Math.round((arrMs - nowMs) * ratio));
      const newArrMs = nowMs + remMs;
      const newElapsedMs = Math.round((remMs * p) / Math.max(0.04, 1 - p));
      const newStartMs = nowMs - newElapsedMs;
      return {
        ...m,
        departedAt: new Date(newStartMs).toISOString(),
        arrivesAt: new Date(newArrMs).toISOString(),
      };
    }
    return m;
  });

  const nextCapturing: Record<string, TileCaptureProgressEntity> = {};
  for (const [key, cap] of Object.entries(params.capturingTiles)) {
    const remCapMs = Math.max(1500, Math.round((cap.completesAtMs - nowMs) * ratio));
    const capP = Math.max(0, Math.min(0.96, (nowMs - cap.startedAtMs) / Math.max(1000, cap.totalDurationMs)));
    const newTotalCapMs = Math.round(remCapMs / Math.max(0.04, 1 - capP));
    const newStartCapMs = nowMs - (newTotalCapMs - remCapMs);

    let nextInt = cap.interceptor ?? null;
    if (nextInt && !nextInt.resolved) {
      if (nextInt.battleEndsAtMs && nextInt.battleEndsAtMs > nowMs) {
        const remB = Math.max(1500, Math.round((nextInt.battleEndsAtMs - nowMs) * ratio));
        nextInt = { ...nextInt, battleEndsAtMs: nowMs + remB };
      } else if (nextInt.arrivesAtMs > nowMs) {
        const intTotal = Math.max(1000, nextInt.arrivesAtMs - nextInt.departedAtMs);
        const intP = Math.max(0, Math.min(0.96, (nowMs - nextInt.departedAtMs) / intTotal));
        const remInt = Math.max(1000, Math.round((nextInt.arrivesAtMs - nowMs) * ratio));
        const newIntStart = nowMs - Math.round((remInt * intP) / Math.max(0.04, 1 - intP));
        nextInt = {
          ...nextInt,
          departedAtMs: newIntStart,
          arrivesAtMs: nowMs + remInt,
        };
      }
    }

    nextCapturing[key] = {
      ...cap,
      startedAtMs: newStartCapMs,
      completesAtMs: nowMs + remCapMs,
      totalDurationMs: newTotalCapMs,
      interceptor: nextInt,
    };
  }

  const nextIncoming: IncomingEnemyMarch[] = (params.incomingEnemyMarches ?? []).map((inc) => {
    if (inc.status !== "INCOMING" || inc.arrivesAtMs <= nowMs) return inc;
    const remInc = Math.max(1500, Math.round((inc.arrivesAtMs - nowMs) * ratio));
    return {
      ...inc,
      arrivesAtMs: nowMs + remInc,
    };
  });

  return {
    activeMarches: nextMarches,
    capturingTiles: nextCapturing,
    incomingEnemyMarches: nextIncoming,
  };
}

/**
 * Cycle 3-1: 살아 움직이는 AI 세력 영토 확장 + 외곽 국경 침공(Border War) 틱
 * - 동작 A: AI 소유 타일과 4방향 인접한 무주지 1칸을 AI 세력이 점령해 국경을 넓힘 (플레이어 본성 반경 3칸·성채 보호)
 * - 동작 B: 플레이어 보유 일반 타일이 4칸 이상이고 활성 침공 경보가 없을 때, 외곽 자원지(본성 2×2 제외)로 실제 국경 침공 행군 발진!
 */
export function guestTickAiFrontlineWar(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly incomingEnemyMarches: ReadonlyArray<IncomingEnemyMarch>;
  readonly nowMs?: number;
}): {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly incomingEnemyMarches: IncomingEnemyMarch[];
  readonly notifications: Array<{ readonly type: "ok" | "err"; readonly text: string }>;
  readonly floatingTexts: WorldFloatingTextEvent[];
  readonly changed: boolean;
} {
  const nowMs = params.nowMs ?? Date.now();
  const player = params.snapshot.myPlayer;
  if (!player) {
    return {
      snapshot: params.snapshot,
      tilePatches: params.tilePatches,
      incomingEnemyMarches: [...params.incomingEnemyMarches],
      notifications: [],
      floatingTexts: [],
      changed: false,
    };
  }

  const aiPlayers = params.snapshot.players.filter((p) => p.factionType === "AI");
  if (aiPlayers.length === 0) {
    return {
      snapshot: params.snapshot,
      tilePatches: params.tilePatches,
      incomingEnemyMarches: [...params.incomingEnemyMarches],
      notifications: [],
      floatingTexts: [],
      changed: false,
    };
  }

  const aiById = new Map(aiPlayers.map((p) => [p.id, p]));
  const tileByKey = new Map(params.snapshot.tiles.map((t) => [`${t.q},${t.r}`, t]));
  const homeFootprintKeys = new Set(
    getMainCastleFootprintCoords(player.homeQ, player.homeR).map((pt) => `${pt.q},${pt.r}`)
  );
  const seasonSpeed = Math.max(1, params.snapshot.season.speedMultiplier ?? 1);

  let nextTiles = [...params.snapshot.tiles];
  const nextTilePatches: Record<string, GuestTilePatch> = { ...params.tilePatches };
  const nextIncoming: IncomingEnemyMarch[] = [...params.incomingEnemyMarches];
  const notifications: Array<{ readonly type: "ok" | "err"; readonly text: string }> = [];
  const floatingTexts: WorldFloatingTextEvent[] = [];
  let changed = false;

  // (A) AI 영토 인접 무주지 1칸 확장
  const aiOwnedTiles = params.snapshot.tiles.filter(
    (t) => t.ownerPlayerId && aiById.has(t.ownerPlayerId)
  );
  if (aiOwnedTiles.length > 0) {
    const startIdx = Math.abs(Math.floor(nowMs / 1000)) % aiOwnedTiles.length;
    for (let offset = 0; offset < Math.min(aiOwnedTiles.length, 16); offset++) {
      const src = aiOwnedTiles[(startIdx + offset) % aiOwnedTiles.length]!;
      const aiOwner = aiById.get(src.ownerPlayerId!)!;
      let expanded = false;
      for (const n of new HexCoord(src.q, src.r).neighbors()) {
        const nt = tileByKey.get(n.key());
        if (!nt || nt.ownerPlayerId || nt.cityId || !isPassableTerrain(nt.terrain)) continue;
        const distHome = Math.abs(nt.q - player.homeQ) + Math.abs(nt.r - player.homeR);
        if (distHome <= 3) continue;
        const idx = nextTiles.findIndex((t) => t.q === nt.q && t.r === nt.r);
        if (idx >= 0) {
          nextTiles[idx] = { ...nextTiles[idx]!, ownerPlayerId: aiOwner.id, ownerAllianceId: aiOwner.allianceId };
          nextTilePatches[n.key()] = {
            ...(nextTilePatches[n.key()] ?? {}),
            ownerPlayerId: aiOwner.id,
            ownerAllianceId: aiOwner.allianceId,
          };
          floatingTexts.push({
            id: `ft-aiexp-${n.key()}-${nowMs}`,
            q: nt.q,
            r: nt.r,
            text: `🚩 ${aiOwner.nickname} 세력 확장`,
            color: "#F87171",
            startMs: nowMs,
            endMs: nowMs + 2000,
          });
          changed = true;
          expanded = true;
          break;
        }
      }
      if (expanded) break;
    }
  }

  // (B) 플레이어 외곽 자원지 국경 침공 경보 발진 (보유 일반 타일 4칸 이상 & 진행 중 침공 0건일 때)
  const hasActiveIncoming = nextIncoming.some((m) => m.status === "INCOMING" && m.arrivesAtMs > nowMs);
  const vulnerablePlayerTiles = nextTiles.filter(
    (t) =>
      t.ownerPlayerId === player.id &&
      !t.cityId &&
      !t.isRoad &&
      !homeFootprintKeys.has(`${t.q},${t.r}`)
  );
  if (!hasActiveIncoming && vulnerablePlayerTiles.length >= 4) {
    // 본성에서 가장 먼 외곽 타일을 침공 목표로 선정
    const sortedOuter = [...vulnerablePlayerTiles].sort(
      (a, b) =>
        Math.abs(b.q - player.homeQ) + Math.abs(b.r - player.homeR) -
        (Math.abs(a.q - player.homeQ) + Math.abs(a.r - player.homeR))
    );
    const target = sortedOuter[0]!;
    const attacker = aiPlayers[Math.abs(target.q + target.r + Math.floor(nowMs / 1000)) % aiPlayers.length]!;
    const arrivalSec = Math.max(8, Math.round(36 / seasonSpeed));
    const power = Math.min(1150, Math.max(550, 520 + (target.resourceLevel || 2) * 110));

    nextIncoming.push({
      id: `ai-border-${attacker.id}-${target.q}-${target.r}-${nowMs}`,
      attackerName: attacker.nickname,
      attackerTroops: power,
      originQ: attacker.homeQ,
      originR: attacker.homeR,
      targetQ: target.q,
      targetR: target.r,
      targetLabel: `아군 영토 Lv.${target.resourceLevel} (${target.q},${target.r})`,
      startedAtMs: nowMs,
      arrivesAtMs: nowMs + arrivalSec * 1000,
      status: "INCOMING",
      defenseBonusTroops: 0,
    });
    notifications.push({
      type: "err",
      text: `🚨 [국경 침공!] ${attacker.nickname}(전력 ${power.toLocaleString()})이 아군 외곽 영토 (${target.q},${target.r})를 노리고 진군 중 (${arrivalSec}초)! 주둔·거마책·행군포진 요격으로 막으세요!`,
    });
    floatingTexts.push({
      id: `ft-borderwarn-${target.q}-${target.r}-${nowMs}`,
      q: target.q,
      r: target.r,
      text: `🚨 ${attacker.nickname} 침공 (${arrivalSec}s)`,
      color: "#F87171",
      startMs: nowMs,
      endMs: nowMs + 2400,
    });
    changed = true;
  }

  return {
    snapshot: changed ? { ...params.snapshot, tiles: nextTiles } : params.snapshot,
    tilePatches: nextTilePatches,
    incomingEnemyMarches: nextIncoming,
    notifications,
    floatingTexts,
    changed,
  };
}

/**
 * Cycle 3-1: 도착한 국경 침공군 실제 방어 판정 (주둔 부대 · 거마책 · 막사 · 인접 화살탑 vs 무방비 영토 피탈)
 * - Pitfall #4 반학살 보호: 본성 2×2 및 플레이어 보유 일반 타일이 3칸 이하일 때는 영토를 빼앗기지 않음!
 */
export function guestResolveIncomingBorderInvasion(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly incomingEnemyMarches: ReadonlyArray<IncomingEnemyMarch>;
  readonly nowMs?: number;
}): {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly incomingEnemyMarches: IncomingEnemyMarch[];
  readonly notifications: Array<{ readonly type: "ok" | "err"; readonly text: string }>;
  readonly floatingTexts: WorldFloatingTextEvent[];
  readonly defendedCount: number;
  readonly lostTileCount: number;
  readonly changed: boolean;
} {
  const nowMs = params.nowMs ?? Date.now();
  const player = params.snapshot.myPlayer;
  const due = params.incomingEnemyMarches.filter(
    (m) => m.status === "INCOMING" && m.arrivesAtMs <= nowMs
  );
  if (!player || due.length === 0) {
    return {
      snapshot: params.snapshot,
      tilePatches: params.tilePatches,
      incomingEnemyMarches: [...params.incomingEnemyMarches],
      notifications: [],
      floatingTexts: [],
      defendedCount: 0,
      lostTileCount: 0,
      changed: false,
    };
  }

  const homeFootprintKeys = new Set(
    getMainCastleFootprintCoords(player.homeQ, player.homeR).map((pt) => `${pt.q},${pt.r}`)
  );
  const aiPlayers = params.snapshot.players.filter((p) => p.factionType === "AI");
  let nextPlayer = player;
  let nextTiles = [...params.snapshot.tiles];
  let nextSquads = [...params.snapshot.mySquads];
  let nextReports = [...params.snapshot.myBattleReports];
  const nextTilePatches: Record<string, GuestTilePatch> = { ...params.tilePatches };
  const notifications: Array<{ readonly type: "ok" | "err"; readonly text: string }> = [];
  const floatingTexts: WorldFloatingTextEvent[] = [];
  let defendedCount = 0;
  let lostTileCount = 0;

  const dueIds = new Set(due.map((d) => d.id));
  const resolvedOutcomeById = new Map<string, IncomingEnemyMarch["status"]>();

  for (const inc of due) {
    const tKey = `${inc.targetQ},${inc.targetR}`;
    const tIdx = nextTiles.findIndex((t) => t.q === inc.targetQ && t.r === inc.targetR);
    const tile = tIdx >= 0 ? nextTiles[tIdx]! : null;
    if (!tile || tile.ownerPlayerId !== nextPlayer.id || homeFootprintKeys.has(tKey)) {
      resolvedOutcomeById.set(inc.id, "DEFENDED");
      continue;
    }

    // 방어 전력 산출: 현지 주둔 부대 + 거마책(+35%) / 전진 막사(+20% + 수비대 500) + 인접 화살탑(+350 지원 사격)
    const garrisonIdx = nextSquads.findIndex(
      (s) => s.status === "GARRISONED" && s.currentQ === tile.q && s.currentR === tile.r && s.troopsCount >= 100
    );
    const garrisonSq = garrisonIdx >= 0 ? nextSquads[garrisonIdx]! : null;
    const fieldMod = evaluateFieldStructureCombatModifiers({
      allTiles: nextTiles,
      targetTile: tile,
      attackerPlayerId: nextPlayer.id,
      attackerAllianceId: nextPlayer.allianceId,
    });
    const hasWatchtowerSupport = fieldMod.attackerWatchtowerMult > 1;
    const hasFortOrBarricade = tile.buildingType === "BARRICADE" || tile.buildingType === "FORT";
    const structureBaseDefense =
      (tile.buildingType === "BARRICADE" ? 680 : tile.buildingType === "FORT" ? 720 : 0) +
      (hasWatchtowerSupport ? 380 : 0);
    const totalDefensePower = Math.round(
      ((garrisonSq?.troopsCount ?? 0) + structureBaseDefense) *
        (tile.buildingType === "BARRICADE" ? 1.35 : tile.buildingType === "FORT" ? 1.2 : 1.0)
    );

    const ownedNonHomeCount = nextTiles.filter(
      (t) => t.ownerPlayerId === nextPlayer.id && !t.isRoad && !homeFootprintKeys.has(`${t.q},${t.r}`)
    ).length;

    // 방어 성공 조건: 방어 전력 >= 침공 전력 85%, 또는 반학살 보호(잔여 외곽 영토 <= 3칸)
    const protectedByAntiSlaughter = ownedNonHomeCount <= 3;
    const defenseWon =
      totalDefensePower + (inc.defenseBonusTroops ?? 0) >= Math.round(inc.attackerTroops * 0.85) ||
      (protectedByAntiSlaughter && (hasFortOrBarricade || garrisonSq !== null || ownedNonHomeCount <= 3));

    if (defenseWon) {
      defendedCount += 1;
      resolvedOutcomeById.set(inc.id, "DEFENDED");
      if (garrisonSq && garrisonIdx >= 0) {
        const loss = Math.min(garrisonSq.troopsCount - 100, Math.round(garrisonSq.troopsCount * 0.14));
        nextSquads[garrisonIdx] = {
          ...garrisonSq,
          troopsCount: Math.max(100, garrisonSq.troopsCount - Math.max(0, loss)),
        };
      }
      const rewardGold = garrisonSq || hasFortOrBarricade || hasWatchtowerSupport ? 150 : 60;
      const rewardMerit = garrisonSq || hasFortOrBarricade || hasWatchtowerSupport ? 250 : 80;
      nextPlayer = {
        ...nextPlayer,
        resources: { ...nextPlayer.resources, gold: nextPlayer.resources.gold + rewardGold },
        meritPoints: (nextPlayer.meritPoints ?? 0) + rewardMerit,
      };
      nextReports = [
        {
          id: `guest-border-def-${inc.id}`,
          attackerPlayerId: nextPlayer.id,
          defenderPlayerId: null,
          targetQ: tile.q,
          targetR: tile.r,
          cityId: null,
          outcome: "VICTORY" as const,
          attackerLosses: garrisonSq ? Math.round(garrisonSq.troopsCount * 0.14) : 0,
          defenderLosses: Math.round(inc.attackerTroops * 0.78),
          siegeDamage: 0,
          rounds: [],
          summary: `[국경 방어 승리] (${tile.q},${tile.r}) ${inc.attackerName} 침공 격퇴! 금화 +${rewardGold} · 전공 +${rewardMerit}`,
          createdAt: new Date(nowMs).toISOString(),
        },
        ...nextReports,
      ].slice(0, 30);
      notifications.push({
        type: "ok",
        text: `🛡️ 국경 수호 성공! (${tile.q},${tile.r})에서 ${inc.attackerName} 격퇴 · 금화 +${rewardGold} · 전공 +${rewardMerit}`,
      });
      floatingTexts.push({
        id: `ft-bdef-${inc.id}`,
        q: tile.q,
        r: tile.r,
        text: `🛡️ 국경 방어! +금${rewardGold}`,
        color: "#34D399",
        startMs: nowMs,
        endMs: nowMs + 2400,
      });
    } else {
      // 무방비 외곽 영토 피탈!
      lostTileCount += 1;
      resolvedOutcomeById.set(inc.id, "RETREATED");
      const aiOwner =
        aiPlayers.find((p) => p.nickname === inc.attackerName) ?? aiPlayers[0] ?? null;
      nextTiles[tIdx] = {
        ...tile,
        ownerPlayerId: aiOwner?.id ?? null,
        ownerAllianceId: aiOwner?.allianceId ?? null,
      };
      nextTilePatches[tKey] = {
        ...(nextTilePatches[tKey] ?? {}),
        ownerPlayerId: aiOwner?.id ?? null,
        ownerAllianceId: aiOwner?.allianceId ?? null,
      };
      nextReports = [
        {
          id: `guest-border-loss-${inc.id}`,
          attackerPlayerId: aiOwner?.id ?? "ai-raider",
          defenderPlayerId: nextPlayer.id,
          targetQ: tile.q,
          targetR: tile.r,
          cityId: null,
          outcome: "DEFEAT" as const,
          attackerLosses: Math.round(inc.attackerTroops * 0.12),
          defenderLosses: 0,
          siegeDamage: 0,
          rounds: [],
          summary: `[국경 피탈] 무방비 외곽 영토 (${tile.q},${tile.r})을 ${inc.attackerName}에게 빼앗겼습니다! 반격하여 탈환하세요.`,
          createdAt: new Date(nowMs).toISOString(),
        },
        ...nextReports,
      ].slice(0, 30);
      notifications.push({
        type: "err",
        text: `💥 무방비 외곽 영토 (${tile.q},${tile.r}) 피탈! ${inc.attackerName}에게 빼앗겼습니다 — 반격 탈환하거나 거마책·화살탑을 세우세요!`,
      });
      floatingTexts.push({
        id: `ft-bloss-${inc.id}`,
        q: tile.q,
        r: tile.r,
        text: "💥 영토 피탈!",
        color: "#F87171",
        startMs: nowMs,
        endMs: nowMs + 2500,
      });
    }
  }

  const nextIncoming = params.incomingEnemyMarches.map((m) =>
    dueIds.has(m.id) ? { ...m, status: resolvedOutcomeById.get(m.id) ?? ("DEFENDED" as const) } : m
  );

  return {
    snapshot: {
      ...params.snapshot,
      tiles: nextTiles,
      myPlayer: nextPlayer,
      players: [...params.snapshot.players.filter((p) => p.id !== nextPlayer.id), nextPlayer],
      mySquads: nextSquads,
      myBattleReports: nextReports,
    },
    tilePatches: nextTilePatches,
    incomingEnemyMarches: nextIncoming,
    notifications,
    floatingTexts,
    defendedCount,
    lostTileCount,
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

/** 19차 #3 · #4: 게스트 행군 취소(출발 10초 이내 체력 50% 환급 · 전후 체력 토스트+전보 기록 · 본성 정확한 좌표 복원) */
export function guestRecallSquad(
  snapshot: WorldSnapshotDto,
  squadId: string,
  nowMs = Date.now(),
  overrideHomeCoord?: { readonly q: number; readonly r: number } | null
): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly message: string;
  readonly refundedStamina: number;
  readonly beforeStamina: number;
  readonly afterStamina: number;
  readonly returnSec: number;
} | { readonly ok: false; readonly error: string } {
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

  let originQ = squad.currentQ;
  let originR = squad.currentR;
  let refundedStamina = 0;
  let actualSpentStamina = 0;
  let refundNote = "";

  const cmdPgBefore = snapshot.myGenerals.find((g) => g.id === squad.commanderPgId);
  const beforeStamina = cmdPgBefore?.stamina ?? PLAYER_LOOP_NUMBERS.MAX_STAMINA;

  if (existingMarch) {
    // 현재 행군 진행률에 따른 중간 좌표에서 실제 거리만큼 귀환
    const startMs = Date.parse(existingMarch.departedAt);
    const endMs = Date.parse(existingMarch.arrivesAt);
    const prog = Math.max(0.15, Math.min(1, (nowMs - startMs) / Math.max(1, endMs - startMs)));
    originQ = Math.round(existingMarch.originQ + (existingMarch.targetQ - existingMarch.originQ) * prog);
    originR = Math.round(existingMarch.originR + (existingMarch.targetR - existingMarch.originR) * prog);

    const origDist = Math.max(
      1,
      new HexCoord(existingMarch.originQ, existingMarch.originR).distanceTo(
        new HexCoord(existingMarch.targetQ, existingMarch.targetR)
      )
    );
    // 잔여 #1: 출진 시 실제 지불한 staminaSpent 기준으로 50% 환급 (중복 환급 및 출진 전 초과 방지!)
    actualSpentStamina =
      typeof existingMarch.staminaSpent === "number" && existingMarch.staminaSpent >= 0
        ? existingMarch.staminaSpent
        : calculateQueueStepStaminaCost(
            origDist,
            (existingMarch.commandType as SquadQueueCommandType | undefined) ??
              (existingMarch.actionType === "SIEGE" ? "SIEGE" : "OCCUPY")
          );
    const refund = getMarchCancelRefundInfo(existingMarch.departedAt, actualSpentStamina, nowMs);
    const rawRefund = existingMarch.staminaRefunded ? 0 : refund.refundStamina;
    // 취소 후 체력이 출진 전 체력(beforeStamina + actualSpentStamina)을 초과하는 일 원천 차단!
    const maxAllowedAfterCancel = Math.min(
      PLAYER_LOOP_NUMBERS.MAX_STAMINA,
      beforeStamina + actualSpentStamina
    );
    refundedStamina = Math.max(0, Math.min(rawRefund, maxAllowedAfterCancel - beforeStamina));
    const expectedAfter = beforeStamina + refundedStamina;
    refundNote = refund.withinWindow
      ? `출발 10초 이내 취소 · 체력 ${beforeStamina}→${expectedAfter}/100 (+${refundedStamina}, 지불 ${actualSpentStamina}의 50% 환급)`
      : `출발 10초 경과 · 체력 ${beforeStamina}/100 (환급 없음)`;
  }

  const effectiveHomeQ = overrideHomeCoord?.q ?? player.homeQ;
  const effectiveHomeR = overrideHomeCoord?.r ?? player.homeR;
  const returnDist = Math.max(
    1,
    new HexCoord(originQ, originR).distanceTo(new HexCoord(effectiveHomeQ, effectiveHomeR))
  );
  // A-1 · A-3 · 19차 #2: 진행한 거리만큼 6초/타일 ÷ 배속 귀환 시간 적용
  const retSec = calculateUnifiedMarchDurationSeconds({
    distanceTiles: returnDist,
    isDefeatReturn: true,
    speedMultiplier: Math.max(1, snapshot.season.speedMultiplier ?? 1),
  });

  const memberIds = new Set(
    [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId].filter((id): id is string => Boolean(id))
  );
  const nextGenerals =
    refundedStamina > 0
      ? snapshot.myGenerals.map((pg) =>
          memberIds.has(pg.id)
            ? { ...pg, stamina: Math.min(PLAYER_LOOP_NUMBERS.MAX_STAMINA, pg.stamina + refundedStamina) }
            : pg
        )
      : snapshot.myGenerals;
  const afterStamina =
    nextGenerals.find((g) => g.id === squad.commanderPgId)?.stamina ?? beforeStamina;

  const pg = nextGenerals.find((g) => g.id === squad.commanderPgId);
  const returnMarch: MarchEntity = {
    id: `guest-recall-${squad.id}-${nowMs}`,
    seasonId: snapshot.season.id,
    playerId: player.id,
    squadId: squad.id,
    actionType: "RETURN",
    originQ,
    originR,
    targetQ: effectiveHomeQ,
    targetR: effectiveHomeR,
    departedAt: new Date(nowMs).toISOString(),
    battleEndsAt: null,
    arrivesAt: new Date(nowMs + Math.round(retSec * 1000)).toISOString(),
    status: "MARCHING",
    commanderName: pg?.general.name ?? squad.name,
    commanderPortraitUrl: pg ? resolveGeneralPortraitUrl(pg.general) : null,
    commanderRarity: pg?.general.rarity ?? 5,
  };

  // 19차 #3: 취소 전후 체력 숫자를 전보(myBattleReports)에도 기록!
  const cancelReport: BattleReportEntity | null = existingMarch
    ? {
        id: `guest-cancel-report-${squad.id}-${nowMs}`,
        attackerPlayerId: player.id,
        defenderPlayerId: null,
        targetQ: effectiveHomeQ,
        targetR: effectiveHomeR,
        cityId: null,
        outcome: "DRAW",
        attackerLosses: 0,
        defenderLosses: 0,
        siegeDamage: 0,
        rounds: [],
        summary: `[행군 취소 · 체력 환급] ${squad.name} (${existingMarch.targetQ},${existingMarch.targetR}) 행군 취소 — 체력 ${beforeStamina}→${afterStamina}/100 (+${refundedStamina} 환급) · 본성 (${effectiveHomeQ},${effectiveHomeR}) 복귀(${formatMarchSecondsLabel(retSec)}, ${returnDist}칸)`,
        createdAt: new Date(nowMs).toISOString(),
      }
    : null;

  return {
    ok: true,
    refundedStamina,
    beforeStamina,
    afterStamina,
    returnSec: retSec,
    snapshot: {
      ...snapshot,
      myGenerals: nextGenerals,
      activeMarches: [
        ...snapshot.activeMarches.filter((m) => m.id !== existingMarch?.id),
        returnMarch,
      ],
      mySquads: snapshot.mySquads.map((s) =>
        s.id === squadId ? { ...s, status: "MARCHING" as const } : s
      ),
      myBattleReports: cancelReport
        ? [cancelReport, ...snapshot.myBattleReports].slice(0, 30)
        : snapshot.myBattleReports,
    },
    message: `${squad.name} 귀환 개시 (${returnDist}칸 · ${formatMarchSecondsLabel(retSec)} · 본성 (${player.homeQ},${player.homeR}) 복귀${refundNote ? ` · ${refundNote}` : ""}).`,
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
    readonly nowMs?: number;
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
  let nextPlayer: PlayerEntity = syncGuestPlayerResources(player, params.nowMs);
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

/** 영토 포기 (3라인 확장 타일 fallbackTile 지원 · 본성 2×2 보호) */
export function guestAbandonTile(
  snapshot: WorldSnapshotDto,
  tilePatches: Record<string, GuestTilePatch>,
  q: number,
  r: number,
  options?: {
    readonly fallbackTile?: HexTileEntity | null;
    readonly overrideHomeCoord?: { readonly q: number; readonly r: number } | null;
  }
): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly updatedTile: HexTileEntity;
} | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  const homeQ = options?.overrideHomeCoord?.q ?? player.homeQ;
  const homeR = options?.overrideHomeCoord?.r ?? player.homeR;
  if (getMainCastleFootprintCoords(homeQ, homeR).some((pt) => pt.q === q && pt.r === r)) {
    return { ok: false, error: "본성 영역은 포기할 수 없습니다." };
  }
  const idx = snapshot.tiles.findIndex((t) => t.q === q && t.r === r);
  const tile = idx >= 0 ? snapshot.tiles[idx]! : options?.fallbackTile ?? null;
  if (!tile) return { ok: false, error: "타일을 찾을 수 없습니다." };
  if (tile.ownerPlayerId !== player.id) {
    return { ok: false, error: "아군 영토만 포기할 수 있습니다." };
  }
  const updatedTile: HexTileEntity = {
    ...tile,
    ownerPlayerId: null,
    ownerAllianceId: null,
    buildingType: undefined,
    isRoad: false,
    protectedUntil: null,
  };
  const nextTiles = idx >= 0 ? snapshot.tiles.map((t, i) => (i === idx ? updatedTile : t)) : [...snapshot.tiles, updatedTile];
  const nextPatches: Record<string, GuestTilePatch> = {
    ...tilePatches,
    [`${q},${r}`]: {
      ownerPlayerId: null,
      ownerAllianceId: null,
      buildingType: undefined,
      isRoad: false,
      protectedUntil: null,
    },
  };
  return {
    ok: true,
    snapshot: { ...snapshot, tiles: nextTiles },
    tilePatches: nextPatches,
    updatedTile,
  };
}

/** 《삼국지: 천하결전》 아군 토지 → 도로 수동 전환 (영토 상한 1칸 확보 + 연지 연결선 유지) */
export function guestConvertTileToRoad(
  snapshot: WorldSnapshotDto,
  tilePatches: Record<string, GuestTilePatch>,
  q: number,
  r: number,
  options?: {
    readonly fallbackTile?: HexTileEntity | null;
    readonly overrideHomeCoord?: { readonly q: number; readonly r: number } | null;
  }
): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly updatedTile: HexTileEntity;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  const homeQ = options?.overrideHomeCoord?.q ?? player.homeQ;
  const homeR = options?.overrideHomeCoord?.r ?? player.homeR;
  if (getMainCastleFootprintCoords(homeQ, homeR).some((pt) => pt.q === q && pt.r === r)) {
    return { ok: false, error: "본성 영역은 도로로 전환할 수 없습니다." };
  }
  const idx = snapshot.tiles.findIndex((t) => t.q === q && t.r === r);
  const tile = idx >= 0 ? snapshot.tiles[idx]! : options?.fallbackTile ?? null;
  if (!tile) return { ok: false, error: "타일을 찾을 수 없습니다." };
  if (tile.ownerPlayerId !== player.id) {
    return { ok: false, error: "아군 영토만 도로로 전환할 수 있습니다." };
  }
  if (tile.isRoad) {
    return { ok: false, error: "이미 도로로 전환된 타일입니다." };
  }
  if (tile.cityId || (tile.buildingType && tile.buildingType !== "NONE")) {
    return { ok: false, error: "성채나 야전 건물이 있는 타일은 도로로 전환할 수 없습니다." };
  }
  const updatedTile: HexTileEntity = { ...tile, isRoad: true };
  const nextTiles = idx >= 0 ? snapshot.tiles.map((t, i) => (i === idx ? updatedTile : t)) : [...snapshot.tiles, updatedTile];
  const nextPatches: Record<string, GuestTilePatch> = {
    ...tilePatches,
    [`${q},${r}`]: {
      ...(tilePatches[`${q},${r}`] ?? {}),
      ownerPlayerId: player.id,
      ownerAllianceId: player.allianceId,
      isRoad: true,
    },
  };
  return {
    ok: true,
    snapshot: { ...snapshot, tiles: nextTiles },
    tilePatches: nextPatches,
    updatedTile,
    message: `🛣️ (${q}, ${r}) Lv.${tile.resourceLevel} 토지를 도로로 전환했습니다 (영토 상한 1칸 확보 · 연결선 유지).`,
  };
}

/** 《삼국지: 천하결전》 도로 취소 → 일반 아군 영지 복구 (영토 상한 여유 확인) */
export function guestCancelTileRoad(
  snapshot: WorldSnapshotDto,
  tilePatches: Record<string, GuestTilePatch>,
  q: number,
  r: number,
  options?: {
    readonly fallbackTile?: HexTileEntity | null;
  }
): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly updatedTile: HexTileEntity;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  const idx = snapshot.tiles.findIndex((t) => t.q === q && t.r === r);
  const tile = idx >= 0 ? snapshot.tiles[idx]! : options?.fallbackTile ?? null;
  if (!tile) return { ok: false, error: "타일을 찾을 수 없습니다." };
  if (tile.ownerPlayerId !== player.id) {
    return { ok: false, error: "아군 도로만 취소할 수 있습니다." };
  }
  if (!tile.isRoad) {
    return { ok: false, error: "도로 상태가 아닌 타일입니다." };
  }
  const { territoryCount } = countOwnedTilesAndRoads(snapshot.tiles, player.id);
  if (territoryCount >= player.fameMaxTiles) {
    return {
      ok: false,
      error: `영토 상한(${player.fameMaxTiles}칸)에 도달해 일반 영지로 복구할 수 없습니다. 다른 저레벨 토지를 포기하거나 도로로 전환해 주세요.`,
    };
  }
  const updatedTile: HexTileEntity = { ...tile, isRoad: false };
  const nextTiles =
    idx >= 0 ? snapshot.tiles.map((t, i) => (i === idx ? updatedTile : t)) : [...snapshot.tiles, updatedTile];
  const nextPatches: Record<string, GuestTilePatch> = {
    ...tilePatches,
    [`${q},${r}`]: {
      ...(tilePatches[`${q},${r}`] ?? {}),
      ownerPlayerId: player.id,
      ownerAllianceId: player.allianceId,
      isRoad: false,
    },
  };
  return {
    ok: true,
    snapshot: { ...snapshot, tiles: nextTiles },
    tilePatches: nextPatches,
    updatedTile,
    message: `↩️ (${q}, ${r}) 도로를 취소하고 Lv.${tile.resourceLevel} 자원 영지로 복구했습니다.`,
  };
}

/** 징병 */
export function guestRecruitTroops(
  snapshot: WorldSnapshotDto,
  amount: number
): { readonly ok: true; readonly snapshot: WorldSnapshotDto; readonly message: string } | { readonly ok: false; readonly error: string } {
  const rawPlayer = snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  const player = syncGuestPlayerResources(rawPlayer);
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
  const rawPlayer = snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  const player = syncGuestPlayerResources(rawPlayer);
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
  const rawPlayer = snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  const player = syncGuestPlayerResources(rawPlayer);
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
    maxReserveTroops:
      buildingKey === "barracks"
        ? player.maxReserveTroops + BARRACKS_RESERVE_TROOPS_PER_LEVEL
        : player.maxReserveTroops,
    storageCap: buildingKey === "warehouse" ? player.storageCap + 20000 : player.storageCap,
    resources: {
      ...player.resources,
      wood: player.resources.wood - woodCost,
      stone: player.resources.stone - stoneCost,
      iron: player.resources.iron - ironCost,
    },
  };
  const nextSquads =
    buildingKey === "barracks"
      ? recalculateSquadsMaxTroops({
          squads: snapshot.mySquads,
          generals: snapshot.myGenerals,
          barracksLevel: nextLv,
        })
      : snapshot.mySquads;
  return {
    ok: true,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
      mySquads: nextSquads,
    },
    message:
      buildingKey === "barracks"
        ? `⚔️ 병영 Lv.${nextLv} 증축 완료! 무장당 병력 상한 +${TROOPS_PER_BARRACKS_LEVEL} (3무장 +${TROOPS_PER_BARRACKS_LEVEL * 3}) · 예비병 상한 +${BARRACKS_RESERVE_TROOPS_PER_LEVEL.toLocaleString()}`
        : `건물 [${buildingKey}] Lv.${nextLv} 증축 완료!`,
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
  const rawPlayer = snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  const player = syncGuestPlayerResources(rawPlayer);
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
  delta: Partial<{ readonly food: number; readonly wood: number; readonly iron: number; readonly stone: number; readonly gold: number }>,
  nowMs = Date.now()
): WorldSnapshotDto {
  return guestSimplePlayerMutation(snapshot, (rawP) => {
    const p = syncGuestPlayerResources(rawP, nowMs);
    return {
      ...p,
      resources: {
        food: Math.max(0, Math.min(p.storageCap, p.resources.food + (delta.food ?? 0))),
        wood: Math.max(0, Math.min(p.storageCap, p.resources.wood + (delta.wood ?? 0))),
        iron: Math.max(0, Math.min(p.storageCap, p.resources.iron + (delta.iron ?? 0))),
        stone: Math.max(0, Math.min(p.storageCap, p.resources.stone + (delta.stone ?? 0))),
        gold: Math.max(0, p.resources.gold + (delta.gold ?? 0)),
      },
    };
  });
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
  const rawPlayer = snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  if (activeUpgrade) {
    return {
      ok: false,
      error: "이미 증축 중인 건물이 있습니다. 완료 대기하거나 자원으로 즉시완료 후 진행하세요.",
    };
  }
  const nowMs = params.nowMs ?? Date.now();
  const player = syncGuestPlayerResources(rawPlayer, nowMs);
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
  // A-2 단일 출처: UI 소요 시간 표기와 실제 완료 시각이 배속 배율 포함 동일 함수 사용!
  const timing = getEffectiveCastleUpgradeDurationSeconds(
    plan.durationSec,
    snapshot.season.speedMultiplier ?? 1
  );
  const actualDurationSec = timing.effectiveSec;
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
  readonly nowMs?: number;
}): {
  readonly snapshot: WorldSnapshotDto;
  readonly extraLevels: CastleExtraLevels;
  readonly message: string;
} {
  const { snapshot, extraLevels, upgrade } = params;
  const player = snapshot.myPlayer;
  if (!player) return { snapshot, extraLevels, message: "플레이어 없음" };

  const nowMs = params.nowMs ?? Date.now();
  const key = upgrade.buildingKey;
  const nextLv = upgrade.targetLevel;
  let nextExtra = { ...extraLevels };
  let nextPlayer: PlayerEntity = syncGuestPlayerResources(player, nowMs);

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
        key === "barracks"
          ? nextPlayer.maxReserveTroops + BARRACKS_RESERVE_TROOPS_PER_LEVEL
          : nextPlayer.maxReserveTroops,
      storageCap:
        key === "warehouse"
          ? resolveStorageCapBreakdown(nextLv).totalCap
          : nextPlayer.storageCap,
    };
  }

  const nextSquads =
    key === "barracks"
      ? recalculateSquadsMaxTroops({
          squads: snapshot.mySquads,
          generals: snapshot.myGenerals,
          barracksLevel: nextLv,
        })
      : snapshot.mySquads;

  const labelMap: Record<CastleSixBuildingKey, string> = {
    hall: "군왕전 (영지 상한 +3 · 번영 상승)",
    barracks: `병영 (무장당 병력 +${TROOPS_PER_BARRACKS_LEVEL} · 예비병 상한 +${BARRACKS_RESERVE_TROOPS_PER_LEVEL.toLocaleString()})`,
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
      mySquads: nextSquads,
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
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly extraLevels: CastleExtraLevels;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const { snapshot, extraLevels, activeUpgrade } = params;
  const rawPlayer = snapshot.myPlayer;
  if (!rawPlayer || !activeUpgrade) return { ok: false, error: "진행 중인 증축이 없습니다." };
  const nowMs = params.nowMs ?? Date.now();
  const player = syncGuestPlayerResources(rawPlayer, nowMs);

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

  const firstSquadId = params.snapshot.mySquads[0]?.id;
  const nextSquads = recalculateSquadsMaxTroops({
    squads: params.snapshot.mySquads,
    generals: params.snapshot.myGenerals,
    barracksLevel: nextPlayer.buildings.barracks ?? 1,
    extraBonusBySquadId: firstSquadId && mods.vanguardExtraTroops > 0 ? { [firstSquadId]: mods.vanguardExtraTroops } : undefined,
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

/** C-10 & A-4: 직업 전문화 단계 승급 (현재 활성 역할만 승급 가능 · 비활성 역할 차단) */
export function guestUpgradeProfessionTier(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly roleId: SeasonRoleId;
  readonly activeRoleId?: SeasonRoleId;
  readonly professionTiers: ProfessionTierLevels;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly professionTiers: ProfessionTierLevels;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const rawPlayer = params.snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  const player = syncGuestPlayerResources(rawPlayer);

  // A-4: 현재 활성 역할이 아니면 승급 차단
  if (params.activeRoleId && params.activeRoleId !== params.roleId) {
    return {
      ok: false,
      error: "현재 활성 역할만 승급할 수 있습니다. 먼저 역할을 변경한 뒤 승급해 주세요.",
    };
  }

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
    message: `[${target.name}] 동맹에 합류했습니다! 집결 좌표 (60, 60) 확인 바랍니다.`,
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
  // A-3: 만료된 집결 참가 차단!
  const launchesMs = new Date(rally.launchesAt).getTime();
  if (launchesMs <= nowMs || rally.status !== "GATHERING") {
    return {
      ok: false,
      error: "만료된 집결에는 참가할 수 없습니다. 새 집결을 생성해 주세요.",
    };
  }

  const dispatched = guestDispatchMarch(snapshot, {
    squadId: squad.id,
    targetQ: rally.targetQ,
    targetR: rally.targetR,
    autoReturn: true,
    loungeSelection: params.loungeSelection,
    castleExtraLevels: params.castleExtraLevels,
    professionTiers: params.professionTiers,
    useExactDistanceTime: true,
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

/**
 * 만료된 게스트 동맹 집결 자동 정산 (서버 resolveDueRallies와 1:1 동등 루프)
 * - launchesAt <= nowMs인 집결을 일제 정산: 목표 NPC 성채 합동 피해(공병 1.25× 반영) · 동맹 협동 전공 지급 · 동맹 채팅 공지 · 유령 집결 정리
 */
export function guestResolveDueRallies(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly cityPatches: Record<string, GuestCityPatch>;
  readonly loungeSelection?: SeasonLoungeSelection | null;
  readonly nowMs?: number;
}): {
  readonly snapshot: WorldSnapshotDto;
  readonly cityPatches: Record<string, GuestCityPatch>;
  readonly notifications: Array<{ readonly type: "ok" | "err"; readonly text: string }>;
  readonly floatingTexts: WorldFloatingTextEvent[];
  readonly resolvedCount: number;
  readonly changed: boolean;
} {
  const nowMs = params.nowMs ?? Date.now();
  const dueRallies = params.snapshot.activeRallies.filter(
    (r) => r.status === "GATHERING" && new Date(r.launchesAt).getTime() <= nowMs
  );
  if (dueRallies.length === 0) {
    return {
      snapshot: params.snapshot,
      cityPatches: params.cityPatches,
      notifications: [],
      floatingTexts: [],
      resolvedCount: 0,
      changed: false,
    };
  }

  const dueIdSet = new Set(dueRallies.map((r) => r.id));
  let nextPlayer = params.snapshot.myPlayer;
  const nextCities = [...params.snapshot.cities];
  const nextCityPatches: Record<string, GuestCityPatch> = { ...params.cityPatches };
  const extraNotices: ChatMessageEntity[] = [];
  const notifications: Array<{ readonly type: "ok" | "err"; readonly text: string }> = [];
  const floatingTexts: WorldFloatingTextEvent[] = [];
  const roleBonuses = getSeasonRoleCombatBonuses(
    params.loungeSelection?.roleId ?? nextPlayer?.loungeRole
  );

  for (const rally of dueRallies) {
    const meritBonus = 150 * Math.max(1, rally.memberCount);
    if (nextPlayer && (rally.memberPlayerIds.includes(nextPlayer.id) || rally.leaderPlayerId === nextPlayer.id)) {
      nextPlayer = {
        ...nextPlayer,
        meritPoints: (nextPlayer.meritPoints ?? 0) + meritBonus,
      };
    }

    let impactSummary = `동맹 합동 화력 투사 완료 · 협동 전공 +${meritBonus.toLocaleString()}`;
    const cityIdx = rally.targetCityId
      ? nextCities.findIndex((c) => c.id === rally.targetCityId)
      : nextCities.findIndex((c) => c.centerQ === rally.targetQ && c.centerR === rally.targetR);

    if (cityIdx >= 0) {
      const targetCity = nextCities[cityIdx]!;
      const isMine = nextPlayer && targetCity.ownerPlayerId === nextPlayer.id;
      if (!isMine && targetCity.currentDurability > 0) {
        const rawPower = Math.max(250, Math.round(rally.totalTroops * 0.22 * roleBonuses.siegeMult));
        if ((targetCity.garrisonPower ?? 0) > 0) {
          const nextGarrison = Math.max(0, targetCity.garrisonPower - rawPower);
          nextCities[cityIdx] = { ...targetCity, garrisonPower: nextGarrison };
          nextCityPatches[targetCity.id] = {
            currentDurability: targetCity.currentDurability,
            garrisonPower: nextGarrison,
          };
          impactSummary = `수비군 -${(targetCity.garrisonPower - nextGarrison).toLocaleString()}명 (잔여 ${nextGarrison.toLocaleString()}) · 전공 +${meritBonus}`;
        } else {
          const wallDmg = Math.max(180, Math.round(rawPower * 0.85));
          const nextDur = Math.max(1, targetCity.currentDurability - wallDmg);
          nextCities[cityIdx] = { ...targetCity, currentDurability: nextDur };
          nextCityPatches[targetCity.id] = {
            currentDurability: nextDur,
            garrisonPower: 0,
          };
          impactSummary = `성벽 내구도 -${wallDmg.toLocaleString()} (잔여 ${nextDur.toLocaleString()}/${targetCity.maxDurability.toLocaleString()}) · 전공 +${meritBonus}`;
        }
      }
    }

    extraNotices.push({
      id: `guest-rally-done-${rally.id}-${nowMs}`,
      seasonId: params.snapshot.season.id,
      channel: "ALLIANCE",
      allianceId: rally.allianceId,
      senderPlayerId: rally.leaderPlayerId,
      senderNickname: rally.leaderNickname,
      senderTag: rally.allianceTag,
      message: `[집결 완료] ${rally.targetName} (${rally.targetQ}, ${rally.targetR}) 합동 집결(${rally.memberCount}명 · ${rally.totalTroops.toLocaleString()}병력) 정산: ${impactSummary}`,
      createdAt: new Date(nowMs).toISOString(),
    });
    notifications.push({
      type: "ok",
      text: `🚩 [${rally.targetName}] 동맹 집결 완료! ${impactSummary}`,
    });
    floatingTexts.push({
      id: `ft-rally-done-${rally.id}-${nowMs}`,
      q: rally.targetQ,
      r: rally.targetR,
      text: `🚩 ${rally.targetName} 집결 타격!`,
      color: "#FDE047",
      startMs: nowMs,
      endMs: nowMs + 2600,
    });
  }

  return {
    snapshot: {
      ...params.snapshot,
      myPlayer: nextPlayer,
      cities: nextCities,
      players: nextPlayer
        ? [...params.snapshot.players.filter((p) => p.id !== nextPlayer!.id), nextPlayer]
        : params.snapshot.players,
      activeRallies: params.snapshot.activeRallies.filter((r) => !dueIdSet.has(r.id)),
      chatMessages: [...params.snapshot.chatMessages, ...extraNotices],
    },
    cityPatches: nextCityPatches,
    notifications,
    floatingTexts,
    resolvedCount: dueRallies.length,
    changed: true,
  };
}

/* ===================== B-5~7. 탐방 (부대 체력을 쓰는 짧은 원정) ===================== */
export function guestStartExpedition(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly siteId: ExpeditionSiteId;
  readonly squadId: string;
  readonly currentDay: 1 | 2 | 3;
  readonly usage: ExpeditionDayUsageState;
  readonly activeExpedition: ActiveExpeditionRun | null;
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly activeExpedition: ActiveExpeditionRun;
  readonly usage: ExpeditionDayUsageState;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const { snapshot, siteId, squadId, currentDay, usage, activeExpedition } = params;
  const player = snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  if (activeExpedition) {
    return { ok: false, error: "이미 진행 중인 탐방 원정이 있습니다. 완료 후 새 탐방을 출발하세요." };
  }

  const effectiveUsed = usage.day === currentDay ? usage.usedCount : 0;
  const remaining = getExpeditionRemainingCount(currentDay, effectiveUsed);
  if (remaining <= 0) {
    return {
      ok: false,
      error: `Day ${currentDay} 탐방 횟수를 모두 사용했습니다 (과금 추가 불가 · 다음 Day 전환 시 충전).`,
    };
  }

  const site = EXPEDITION_SITES.find((s) => s.id === siteId);
  if (!site) return { ok: false, error: "탐방지를 찾을 수 없습니다." };

  const squad = snapshot.mySquads.find((s) => s.id === squadId);
  if (!squad) return { ok: false, error: "탐방에 보낼 부대를 찾을 수 없습니다." };
  if (squad.status === "MARCHING") {
    return { ok: false, error: "행군·교전 중인 부대는 탐방 원정에 보낼 수 없습니다." };
  }
  const hasMarch = snapshot.activeMarches.some(
    (m) => m.squadId === squad.id && m.status === "MARCHING"
  );
  if (hasMarch) {
    return { ok: false, error: "행군 중인 부대는 탐방에 보낼 수 없습니다." };
  }
  if (!squad.commanderPgId) {
    return { ok: false, error: "주장이 배치된 부대만 탐방에 보낼 수 있습니다." };
  }
  const cmdPg = snapshot.myGenerals.find((pg) => pg.id === squad.commanderPgId);
  if (!cmdPg || cmdPg.stamina < site.staminaCost) {
    return {
      ok: false,
      error: `주장 체력이 부족합니다 (필요 ${site.staminaCost} · 현재 ${cmdPg?.stamina ?? 0}/100).`,
    };
  }

  const beforeStamina = cmdPg.stamina;
  const afterStamina = Math.max(0, beforeStamina - site.staminaCost);
  const nowMs = params.nowMs ?? Date.now();
  const memberIds = new Set(
    [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId].filter((id): id is string => Boolean(id))
  );
  const nextGenerals = snapshot.myGenerals.map((pg) =>
    memberIds.has(pg.id) ? { ...pg, stamina: Math.max(0, pg.stamina - site.staminaCost) } : pg
  );

  // 19차 #2: 탐방 소요 시간도 시즌 배속과 동일하게 단축!
  const expSpeed = Math.max(1, snapshot.season.speedMultiplier ?? 1);
  const effectiveExpSec = Math.max(1, Math.round((site.durationSec / expSpeed) * 10) / 10);
  const run: ActiveExpeditionRun = {
    id: `guest-exp-${site.id}-${nowMs}`,
    siteId: site.id,
    squadId: squad.id,
    squadName: squad.name,
    squadTroops: squad.troopsCount,
    startedAtMs: nowMs,
    endsAtMs: nowMs + Math.round(effectiveExpSec * 1000),
    choiceMade: null,
  };

  const nextUsage: ExpeditionDayUsageState = {
    day: currentDay,
    usedCount: effectiveUsed + 1,
    totalCompleted: usage.totalCompleted,
    enemyReconUntilMs: usage.enemyReconUntilMs,
  };

  return {
    ok: true,
    snapshot: { ...snapshot, myGenerals: nextGenerals },
    activeExpedition: run,
    usage: nextUsage,
    message: `🧭 [${site.name}] 탐방 원정 출발! (${formatMarchSecondsLabel(effectiveExpSec)}${expSpeed > 1 ? ` · ${expSpeed}x` : ""} · ${cmdPg.general.name} 체력 ${beforeStamina}→${afterStamina}/100) 탐방 중 [안전 귀환 vs 깊이 탐사]를 선택하세요.`,
  };
}

export function guestResolveExpeditionChoice(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly activeExpedition: ActiveExpeditionRun | null;
  readonly choice: ExpeditionChoiceMode;
  readonly usage: ExpeditionDayUsageState;
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly usage: ExpeditionDayUsageState;
  readonly woundedOccurred: number;
  readonly pmpHookTriggered: "EXPEDITION_COMPLETE";
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const { snapshot, activeExpedition, choice, usage } = params;
  const rawPlayer = snapshot.myPlayer;
  if (!rawPlayer || !activeExpedition) {
    return { ok: false, error: "진행 중인 탐방 원정이 없습니다." };
  }
  const site = EXPEDITION_SITES.find((s) => s.id === activeExpedition.siteId);
  if (!site) return { ok: false, error: "탐방지 정보를 찾을 수 없습니다." };

  const outcomes = previewExpeditionChoiceOutcomes(site, activeExpedition.squadTroops);
  const picked = choice === "DEEP_EXPLORE" ? outcomes.deep : outcomes.safe;
  const nowMs = params.nowMs ?? Date.now();
  const seasonSpeed = Math.max(1, snapshot.season.speedMultiplier ?? 1);
  const player = syncGuestPlayerResources(rawPlayer, nowMs, seasonSpeed);

  // 깊이 탐사 시 최대 병력 5% 부상병 발생 가능 (결정론적 3~5% 범위, 안전 귀환은 0명 확정)
  const woundedOccurred =
    choice === "DEEP_EXPLORE"
      ? Math.max(1, Math.min(picked.maxWounded, Math.floor(activeExpedition.squadTroops * 0.04)))
      : 0;

  // C-10: 기존 초과 보유량은 깎지 않되 추가 획득만 차단하고 초과 손실량 정확히 안내!
  const foodAdd = addResourceRespectingCap(player.resources.food, picked.food, player.storageCap);
  const woodAdd = addResourceRespectingCap(player.resources.wood, picked.wood, player.storageCap);
  const ironAdd = addResourceRespectingCap(player.resources.iron, picked.iron, player.storageCap);
  const capHitNotes: string[] = [];
  if (foodAdd.lost > 0) capHitNotes.push(`식량 -${foodAdd.lost.toLocaleString()}`);
  if (woodAdd.lost > 0) capHitNotes.push(`목재 -${woodAdd.lost.toLocaleString()}`);
  if (ironAdd.lost > 0) capHitNotes.push(`철광 -${ironAdd.lost.toLocaleString()}`);

  const nextPlayer: PlayerEntity = {
    ...player,
    resources: {
      ...player.resources,
      food: foodAdd.next,
      wood: woodAdd.next,
      iron: ironAdd.next,
    },
    meritPoints: (player.meritPoints ?? 0) + picked.merit,
    woundedTroops: (player.woundedTroops ?? 0) + woundedOccurred,
  };

  const nextSquads =
    woundedOccurred > 0
      ? snapshot.mySquads.map((sq) =>
          sq.id === activeExpedition.squadId
            ? { ...sq, troopsCount: Math.max(100, sq.troopsCount - woundedOccurred) }
            : sq
        )
      : snapshot.mySquads;

  const nextUsage: ExpeditionDayUsageState = {
    ...usage,
    totalCompleted: usage.totalCompleted + 1,
    enemyReconUntilMs:
      picked.reconSec > 0
        ? Math.max(usage.enemyReconUntilMs, nowMs + picked.reconSec * 1000)
        : usage.enemyReconUntilMs,
  };

  const rewardParts: string[] = [];
  if (picked.food > 0) rewardParts.push(`식량 +${picked.food.toLocaleString()}`);
  if (picked.wood > 0) rewardParts.push(`목재 +${picked.wood.toLocaleString()}`);
  if (picked.iron > 0) rewardParts.push(`철광 +${picked.iron.toLocaleString()}`);
  if (picked.merit > 0) rewardParts.push(`전공 +${picked.merit.toLocaleString()}`);
  if (picked.reconSec > 0) rewardParts.push(`적 행군 정보 ${picked.reconSec}초 공개`);

  const modeLabel = choice === "DEEP_EXPLORE" ? "깊이 탐사(2배)" : "안전 귀환(확정)";
  const woundNote = woundedOccurred > 0 ? ` · 부상병 +${woundedOccurred}명` : " · 부상병 0명";
  const capWarn = capHitNotes.length > 0 ? ` · ⚠️ ${capHitNotes.join("/")} 상한 도달로 초과분 손실` : "";

  return {
    ok: true,
    snapshot: {
      ...snapshot,
      myPlayer: nextPlayer,
      players: [...snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
      mySquads: nextSquads,
    },
    usage: nextUsage,
    woundedOccurred,
    pmpHookTriggered: "EXPEDITION_COMPLETE",
    message: `🧭 [${site.name} · ${modeLabel}] 완료! ${rewardParts.join(" · ")}${woundNote}${capWarn} (PMP 훅 기록 · PMC 지급 없음)`,
  };
}

/* ===================== C-8~10. 시즌 이벤트 보상 수령 & 시즌 종료 자동 수령 ===================== */
export function guestClaimSeasonEvent(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly eventId: SeasonEventId;
  readonly ledger: EventActionLedger;
  readonly ledgerByDay?: EventActionLedgerByDay;
  readonly claimedEventIds: ReadonlyArray<SeasonEventId>;
  readonly unlockedCosmetics: ReadonlyArray<string>;
  readonly currentDay: 1 | 2 | 3;
  readonly isSeasonEnded: boolean;
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly claimedEventIds: SeasonEventId[];
  readonly unlockedCosmetics: string[];
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const rawPlayer = params.snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  if (params.claimedEventIds.includes(params.eventId)) {
    return { ok: false, error: "이미 수령 완료된 이벤트 보상입니다 (중복 수령 차단)." };
  }

  const evaluated = evaluateSeasonEvents({
    ledger: params.ledger,
    ledgerByDay: params.ledgerByDay,
    claimedEventIds: params.claimedEventIds,
    currentDay: params.currentDay,
    isSeasonEnded: params.isSeasonEnded,
  });
  const target = evaluated.find((e) => e.spec.id === params.eventId);
  if (!target) return { ok: false, error: "이벤트 정보를 찾을 수 없습니다." };
  if (!target.isAchieved) {
    return {
      ok: false,
      error: `실제 행동 목표를 먼저 달성해야 합니다 (${target.spec.req1Label} ${target.req1Current}/${target.spec.req1Target} · ${target.spec.req2Label} ${target.req2Current}/${target.spec.req2Target}).`,
    };
  }

  const seasonSpeed = Math.max(1, params.snapshot.season.speedMultiplier ?? 1);
  const player = syncGuestPlayerResources(rawPlayer, params.nowMs ?? Date.now(), seasonSpeed);
  const rb = target.spec.rewardBreakdown;
  const foodAdd = addResourceRespectingCap(player.resources.food, rb.food, player.storageCap);
  const woodAdd = addResourceRespectingCap(player.resources.wood, rb.wood, player.storageCap);
  const ironAdd = addResourceRespectingCap(player.resources.iron, rb.iron, player.storageCap);
  const stoneAdd = addResourceRespectingCap(player.resources.stone, rb.stone, player.storageCap);
  const lostParts: string[] = [];
  if (foodAdd.lost > 0) lostParts.push(`식량 ${foodAdd.lost.toLocaleString()}`);
  if (woodAdd.lost > 0) lostParts.push(`목재 ${woodAdd.lost.toLocaleString()}`);
  if (ironAdd.lost > 0) lostParts.push(`철광 ${ironAdd.lost.toLocaleString()}`);
  if (stoneAdd.lost > 0) lostParts.push(`석재 ${stoneAdd.lost.toLocaleString()}`);
  const lostNote = lostParts.length > 0 ? ` · ⚠️ 상한 초과 손실(${lostParts.join(", ")})` : "";

  const nextPlayer: PlayerEntity = {
    ...player,
    resources: {
      ...player.resources,
      food: foodAdd.next,
      wood: woodAdd.next,
      iron: ironAdd.next,
      stone: stoneAdd.next,
    },
  };
  const nextClaimed: SeasonEventId[] = [...params.claimedEventIds, params.eventId];
  const nextCosmetics = params.unlockedCosmetics.includes(target.spec.cosmeticUnlockLabel)
    ? [...params.unlockedCosmetics]
    : [...params.unlockedCosmetics, target.spec.cosmeticUnlockLabel];

  return {
    ok: true,
    snapshot: {
      ...params.snapshot,
      myPlayer: nextPlayer,
      players: [...params.snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
    },
    claimedEventIds: nextClaimed,
    unlockedCosmetics: nextCosmetics,
    message: `🎁 [${target.spec.title}] 보상 수령! 자원 +1,500${lostNote} · ${target.spec.cosmeticUnlockLabel} · ${target.spec.pmpHookLabel}`,
  };
}

/** C-9: 시즌 종료 시 달성했으나 미수령한 이벤트 보상 일괄 자동 수령 */
export function guestAutoClaimUnclaimedSeasonEvents(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly ledger: EventActionLedger;
  readonly ledgerByDay?: EventActionLedgerByDay;
  readonly claimedEventIds: ReadonlyArray<SeasonEventId>;
  readonly unlockedCosmetics: ReadonlyArray<string>;
  readonly nowMs?: number;
}): {
  readonly snapshot: WorldSnapshotDto;
  readonly claimedEventIds: SeasonEventId[];
  readonly unlockedCosmetics: string[];
  readonly autoClaimedCount: number;
} {
  let snap = params.snapshot;
  let claimed = [...params.claimedEventIds];
  let cosmetics = [...params.unlockedCosmetics];
  let autoClaimedCount = 0;

  for (const spec of SEASON_DAY_EVENTS) {
    if (claimed.includes(spec.id)) continue;
    const res = guestClaimSeasonEvent({
      snapshot: snap,
      eventId: spec.id,
      ledger: params.ledger,
      ledgerByDay: params.ledgerByDay,
      claimedEventIds: claimed,
      unlockedCosmetics: cosmetics,
      currentDay: 3,
      isSeasonEnded: true,
      nowMs: params.nowMs,
    });
    if (res.ok) {
      snap = res.snapshot;
      claimed = res.claimedEventIds;
      cosmetics = res.unlockedCosmetics;
      autoClaimedCount += 1;
    }
  }
  return { snapshot: snap, claimedEventIds: claimed, unlockedCosmetics: cosmetics, autoClaimedCount };
}

/* ===================== D-12 · B-7~9. 적 행군 예고(도착 60초 전) & 3종 대응 ===================== */
export function guestSpawnIncomingEnemyMarch(
  snapshot: WorldSnapshotDto,
  nowMs = Date.now()
): IncomingEnemyMarch | null {
  const player = snapshot.myPlayer;
  if (!player) return null;

  const myFortOrTile =
    snapshot.tiles.find((t) => t.ownerPlayerId === player.id && t.buildingType === "FORT") ??
    snapshot.tiles.find((t) => t.ownerPlayerId === player.id && !(t.q === player.homeQ && t.r === player.homeR));

  const targetQ = myFortOrTile?.q ?? player.homeQ;
  const targetR = myFortOrTile?.r ?? player.homeR;
  const targetLabel = myFortOrTile
    ? myFortOrTile.buildingType === "FORT"
      ? `전진 막사 (${targetQ}, ${targetR})`
      : `아군 영지 (${targetQ}, ${targetR})`
    : `아군 본성 (${targetQ}, ${targetR})`;

  // B-7: 적 출발지가 아군 타일과 충분히 떨어진(4~6칸) 미점령 육지 타일이 되도록 탐색
  const targetCoord = new HexCoord(targetQ, targetR);
  const candidateOrigin = snapshot.tiles
    .filter((t) => {
      if (!isPassableTerrain(t.terrain) || t.ownerPlayerId === player.id) return false;
      const d = targetCoord.distanceTo(new HexCoord(t.q, t.r));
      return d >= 4 && d <= 6;
    })
    .sort((a, b) => targetCoord.distanceTo(new HexCoord(a.q, a.r)) - targetCoord.distanceTo(new HexCoord(b.q, b.r)))[0];

  const originQ = candidateOrigin?.q ?? Math.min(snapshot.season.mapSize - 2, targetQ + 4);
  const originR = candidateOrigin?.r ?? Math.max(1, targetR - 3);

  return {
    id: `enemy-inc-${nowMs}`,
    attackerName: "서량 철기 선봉대",
    attackerTroops: 850,
    originQ,
    originR,
    targetQ,
    targetR,
    targetLabel,
    startedAtMs: nowMs,
    arrivesAtMs: nowMs + 55_000, // 도착 60초 전 예고 윈도우 내
    status: "INCOMING",
    defenseBonusTroops: 0,
  };
}

/** B-7 · B-8: 요격 중간 좌표가 부대 출발 좌표와 절대 겹치지 않고 이동 가능한 타일이 되도록 탐색 */
function findDistinctInterceptCoord(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly originQ: number;
  readonly originR: number;
  readonly enemyOriginQ: number;
  readonly enemyOriginR: number;
  readonly enemyTargetQ: number;
  readonly enemyTargetR: number;
}): { readonly q: number; readonly r: number } {
  const { snapshot, originQ, originR, enemyOriginQ, enemyOriginR, enemyTargetQ, enemyTargetR } = params;
  const idealQ = Math.round((enemyOriginQ + enemyTargetQ) / 2);
  const idealR = Math.round((enemyOriginR + enemyTargetR) / 2);
  const tileByKey = new Map(snapshot.tiles.map((t) => [`${t.q},${t.r}`, t]));

  const isUsable = (q: number, r: number): boolean => {
    if (q === originQ && r === originR) return false;
    const t = tileByKey.get(`${q},${r}`);
    return Boolean(t && isPassableTerrain(t.terrain));
  };

  if (isUsable(idealQ, idealR)) {
    return { q: idealQ, r: idealR };
  }

  // 이상적 중간 좌표 주변 1~3칸 및 적 출발 좌표 순으로 유효 타일 탐색
  const idealCoord = new HexCoord(idealQ, idealR);
  const fallbackTile = snapshot.tiles
    .filter((t) => !(t.q === originQ && t.r === originR) && isPassableTerrain(t.terrain))
    .sort((a, b) => idealCoord.distanceTo(new HexCoord(a.q, a.r)) - idealCoord.distanceTo(new HexCoord(b.q, b.r)))[0];

  if (fallbackTile) {
    return { q: fallbackTile.q, r: fallbackTile.r };
  }
  return { q: enemyOriginQ, r: enemyOriginR };
}

export function guestRespondIncomingEnemyMarch(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly incomingList: ReadonlyArray<IncomingEnemyMarch>;
  readonly marchId: string;
  readonly mode: EnemyResponseMode;
  readonly interceptSquadId?: string | null;
  readonly activeStratagems?: ReadonlyArray<ActiveStratagemEffect>;
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly incomingList: IncomingEnemyMarch[];
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const rawPlayer = params.snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  const nowMs = params.nowMs ?? Date.now();
  const player = syncGuestPlayerResources(rawPlayer, nowMs);

  const target = params.incomingList.find((m) => m.id === params.marchId && m.status === "INCOMING");
  if (!target) return { ok: false, error: "대응 가능한 접근 중 적 행군을 찾을 수 없습니다." };

  const hasAmbush = Boolean(
    params.activeStratagems?.some(
      (st) => st.stratagemId === "AMBUSH" && st.expiresAtMs > nowMs
    )
  );

  // 1) 수비 배치: 예비병 250명 투입 → 방어 승리 확정 + 전보 기록!
  if (params.mode === "DEFEND") {
    const deployReserve = Math.min(250, player.reserveTroops);
    if (deployReserve < 100) {
      return { ok: false, error: "수비 배치에 필요한 예비병(최소 100명)이 부족합니다." };
    }
    const baseLoss = Math.round(deployReserve * (hasAmbush ? 0.22 : 0.25));
    const casualty = resolveBattleCasualtySummary(baseLoss);
    const nextPlayer: PlayerEntity = {
      ...player,
      reserveTroops: player.reserveTroops - deployReserve + (deployReserve - baseLoss),
      woundedTroops: (player.woundedTroops ?? 0) + casualty.woundedRecovered,
      meritPoints: (player.meritPoints ?? 0) + 180,
    };
    const nextList = params.incomingList.map((m) =>
      m.id === target.id
        ? { ...m, status: "DEFENDED" as const, defenseBonusTroops: deployReserve }
        : m
    );
    const defendReport: BattleReportEntity = {
      id: `guest-defend-report-${nowMs}`,
      attackerPlayerId: player.id,
      defenderPlayerId: null,
      targetQ: target.targetQ,
      targetR: target.targetR,
      cityId: null,
      outcome: "VICTORY",
      attackerLosses: baseLoss,
      defenderLosses: target.attackerTroops,
      siegeDamage: 0,
      rounds: [],
      summary: `[수비 배치 방어전] ${target.targetLabel}에서 ${target.attackerName}(${target.attackerTroops}명) 격퇴! 예비병 ${deployReserve}명 투입 · 손실 -${baseLoss}명(부상 +${casualty.woundedRecovered})${hasAmbush ? " · 매복 -10% 적용" : ""}`,
      createdAt: new Date(nowMs).toISOString(),
    };
    return {
      ok: true,
      snapshot: {
        ...params.snapshot,
        myPlayer: nextPlayer,
        players: [...params.snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
        myBattleReports: [defendReport, ...params.snapshot.myBattleReports].slice(0, 30),
      },
      tilePatches: params.tilePatches,
      incomingList: nextList,
      message: `🛡️ [수비 배치] 예비병 ${deployReserve}명 투입 방어 성공! 손실 -${baseLoss}명(부상 +${casualty.woundedRecovered})${hasAmbush ? " · 매복 손실 -10% 적용" : ""}`,
    };
  }

  // 2) 막사 후퇴: 영지 포기하고 주둔 병력 100% 보존하여 본성 복귀 + 전보 기록!
  if (params.mode === "RETREAT") {
    const isHome = target.targetQ === player.homeQ && target.targetR === player.homeR;
    let nextTiles = params.snapshot.tiles;
    const nextPatches = { ...params.tilePatches };
    if (!isHome) {
      nextTiles = params.snapshot.tiles.map((t) =>
        t.q === target.targetQ && t.r === target.targetR
          ? { ...t, ownerPlayerId: null, ownerAllianceId: null, buildingType: "NONE" as const }
          : t
      );
      nextPatches[`${target.targetQ},${target.targetR}`] = {
        ownerPlayerId: null,
        ownerAllianceId: null,
        buildingType: "NONE",
      };
    }
    const nextSquads = params.snapshot.mySquads.map((sq) =>
      sq.status === "GARRISONED" && sq.currentQ === target.targetQ && sq.currentR === target.targetR
        ? { ...sq, status: "IDLE" as const, currentQ: player.homeQ, currentR: player.homeR }
        : sq
    );
    const nextList = params.incomingList.map((m) =>
      m.id === target.id ? { ...m, status: "RETREATED" as const } : m
    );
    const retreatReport: BattleReportEntity = {
      id: `guest-retreat-report-${nowMs}`,
      attackerPlayerId: player.id,
      defenderPlayerId: null,
      targetQ: target.targetQ,
      targetR: target.targetR,
      cityId: null,
      outcome: "DRAW",
      attackerLosses: 0,
      defenderLosses: 0,
      siegeDamage: 0,
      rounds: [],
      summary: `[막사 후퇴] (${target.targetQ}, ${target.targetR}) 영지를 전략 포기하고 주둔 병력을 손실 0으로 본성(${player.homeQ}, ${player.homeR})에 보존 복귀시켰습니다.`,
      createdAt: new Date(nowMs).toISOString(),
    };
    return {
      ok: true,
      snapshot: {
        ...params.snapshot,
        tiles: nextTiles,
        mySquads: nextSquads,
        myBattleReports: [retreatReport, ...params.snapshot.myBattleReports].slice(0, 30),
      },
      tilePatches: nextPatches,
      incomingList: nextList,
      message: `↩ [막사 후퇴] (${target.targetQ}, ${target.targetR}) 영지를 포기하고 주둔 병력을 손실 0으로 보존 복귀시켰습니다!`,
    };
  }

  // 3) 요격 출진: B-7(출발지≠목표지 보장) · B-8(아군 점령 타일도 요격 허용 · 불가 시 대안 안내)
  const squad =
    params.snapshot.mySquads.find((s) => s.id === params.interceptSquadId && s.status !== "MARCHING") ??
    params.snapshot.mySquads.find((s) => s.status !== "MARCHING" && s.troopsCount >= 100);
  if (!squad) {
    return {
      ok: false,
      error: "요격 가능한 대기/주둔 부대가 없습니다. 대신 [수비 배치] 또는 [막사 후퇴]로 대응해 주세요.",
    };
  }

  const squadOriginQ = squad.status === "GARRISONED" ? squad.currentQ : player.homeQ;
  const squadOriginR = squad.status === "GARRISONED" ? squad.currentR : player.homeR;
  const interceptCoord = findDistinctInterceptCoord({
    snapshot: params.snapshot,
    originQ: squadOriginQ,
    originR: squadOriginR,
    enemyOriginQ: target.originQ,
    enemyOriginR: target.originR,
    enemyTargetQ: target.targetQ,
    enemyTargetR: target.targetR,
  });

  const dispatched = guestDispatchMarch(params.snapshot, {
    squadId: squad.id,
    targetQ: interceptCoord.q,
    targetR: interceptCoord.r,
    autoReturn: true,
    isIntercept: true,
    activeStratagems: params.activeStratagems,
    nowMs,
  });
  if (!dispatched.ok) {
    return {
      ok: false,
      error: `${dispatched.error} — 대신 [수비 배치] 또는 [막사 후퇴]로 대응할 수 있습니다.`,
    };
  }

  const nextList = params.incomingList.map((m) =>
    m.id === target.id ? { ...m, status: "INTERCEPTED" as const } : m
  );
  return {
    ok: true,
    snapshot: dispatched.snapshot,
    tilePatches: params.tilePatches,
    incomingList: nextList,
    message: `⚔️ [요격 출진] ${squad.name}이 (${squadOriginQ}, ${squadOriginR})→(${interceptCoord.q}, ${interceptCoord.r}) 경로 중간 지점으로 요격 출진했습니다 (${dispatched.durationSec}초)!`,
  };
}

/* ===================== D-13 · D-14 · D-15. 동맹 기술 헌납 & AI 중립 군벌 외교(군량 헌납) ===================== */
export interface GuestAiWarlordItem {
  readonly id: string;
  readonly factionCode: string;
  readonly tier: "L1_EMPIRE" | "L2_WARLORD";
  readonly displayTitle: string;
  readonly trustScore: number;
  readonly activePactCode: string | null;
  readonly isRetired: boolean;
  readonly latestProclamation: string | null;
}

export const DEFAULT_GUEST_AI_WARLORDS: ReadonlyArray<GuestAiWarlordItem> = [
  {
    id: "guest-ai-gongsun",
    factionCode: "GONGSUN_ZAN",
    tier: "L2_WARLORD",
    displayTitle: "백마장군 공손찬 (북평 중립 군벌)",
    trustScore: 0,
    activePactCode: null,
    isRetired: false,
    latestProclamation: "유주 변방의 군량이 부족하구나. 성의를 보이면 중원 협공을 논해보리라.",
  },
  {
    id: "guest-ai-liubiao",
    factionCode: "LIU_BIAO",
    tier: "L2_WARLORD",
    displayTitle: "형주목 유표 (양양 중립 군벌)",
    trustScore: 0,
    activePactCode: null,
    isRetired: false,
    latestProclamation: "형주 백성의 안위가 최우선이오. 군량을 보태면 불가침을 약조하리다.",
  },
  {
    id: "guest-ai-lubu",
    factionCode: "LU_BU",
    tier: "L1_EMPIRE",
    displayTitle: "비장군 여포 (역사 대적 AI)",
    trustScore: 0,
    activePactCode: null,
    isRetired: false,
    latestProclamation: "천하에 내 적토마를 막을 자 누구냐! 외교는 없다, 검으로 답하라!",
  },
];

/** D-13 · D-15: 게스트 동맹 기술 헌납 (자원 실제 차감 + 동맹 기여도 +120 지급) */
export function guestDonateAllianceTech(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly techCode: string;
  readonly food: number;
  readonly wood: number;
  readonly iron: number;
  readonly stone: number;
  readonly contributionPoints: number;
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly contributionPoints: number;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const rawPlayer = params.snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  if (!rawPlayer.allianceId) return { ok: false, error: "동맹에 가입해야 기술 헌납이 가능합니다." };
  const nowMs = params.nowMs ?? Date.now();
  const player = syncGuestPlayerResources(rawPlayer, nowMs);

  if (
    player.resources.food < params.food ||
    player.resources.wood < params.wood ||
    player.resources.iron < params.iron ||
    player.resources.stone < params.stone
  ) {
    return { ok: false, error: "동맹 기술 헌납에 필요한 자원이 부족합니다." };
  }

  const nextPlayer: PlayerEntity = {
    ...player,
    resources: {
      ...player.resources,
      food: player.resources.food - params.food,
      wood: player.resources.wood - params.wood,
      iron: player.resources.iron - params.iron,
      stone: player.resources.stone - params.stone,
    },
  };
  const gainContribution = 120;
  const myAlliance = params.snapshot.alliances.find((a) => a.id === player.allianceId);
  const techChat: ChatMessageEntity = {
    id: `guest-tech-donate-${nowMs}`,
    seasonId: params.snapshot.season.id,
    channel: "ALLIANCE",
    allianceId: player.allianceId,
    senderPlayerId: player.id,
    senderNickname: player.nickname,
    senderTag: myAlliance?.tag ?? "동맹",
    message: `[동맹 헌납] ${params.techCode} 기술 연구에 자원 헌납 완료! 동맹 기여도 +${gainContribution}`,
    createdAt: new Date(nowMs).toISOString(),
  };

  return {
    ok: true,
    snapshot: {
      ...params.snapshot,
      myPlayer: nextPlayer,
      players: [...params.snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
      chatMessages: [...params.snapshot.chatMessages, techChat],
    },
    contributionPoints: params.contributionPoints + gainContribution,
    message: `🏛️ 동맹 기술 헌납 완료! (자원 차감 · 동맹 기여도 +${gainContribution}, 보유 ${(params.contributionPoints + gainContribution).toLocaleString()})`,
  };
}

/** D-13 · D-14 · D-15: 게스트 중립 군벌 외교 카드 (군량 1,000 헌납 → 식량 -1,000 · 신뢰도 +20 · 동맹 기여도 +150) */
export function guestSendAiDiplomacyCard(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly aiDiplomacyState: GuestAiWarlordTrustState;
  readonly aiFactionId: string;
  readonly card: "GIFT_GRAIN" | "PROPOSE_NAP" | "REQUEST_JOINT_RALLY" | "SOW_DISCORD";
  readonly contributionPoints: number;
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly aiDiplomacyState: GuestAiWarlordTrustState;
  readonly contributionPoints: number;
  readonly accepted: boolean;
  readonly nextTrust: number;
  readonly letter: string;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const rawPlayer = params.snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };
  const target = DEFAULT_GUEST_AI_WARLORDS.find((w) => w.id === params.aiFactionId);
  if (!target) return { ok: false, error: "대상 AI 군벌을 찾을 수 없습니다." };
  if (target.tier !== "L2_WARLORD") {
    return { ok: false, error: "역사 대적 AI는 외교 협상이 불가능합니다." };
  }

  const nowMs = params.nowMs ?? Date.now();
  const player = syncGuestPlayerResources(rawPlayer, nowMs);
  const curTrust = params.aiDiplomacyState.trustByFactionId[target.id] ?? target.trustScore;
  const curPact = params.aiDiplomacyState.pactByFactionId[target.id] ?? target.activePactCode;

  if (params.card === "GIFT_GRAIN") {
    const grainCost = 1000;
    if (player.resources.food < grainCost) {
      return { ok: false, error: `군량 헌납에 식량 ${grainCost.toLocaleString()}이 필요합니다 (현재 ${player.resources.food.toLocaleString()}).` };
    }
    const nextTrust = Math.min(100, curTrust + 20);
    const gainContrib = 150;
    const nextPlayer: PlayerEntity = {
      ...player,
      resources: {
        ...player.resources,
        food: player.resources.food - grainCost,
      },
    };
    const nextDiplomacy: GuestAiWarlordTrustState = {
      trustByFactionId: { ...params.aiDiplomacyState.trustByFactionId, [target.id]: nextTrust },
      pactByFactionId: { ...params.aiDiplomacyState.pactByFactionId },
    };
    return {
      ok: true,
      snapshot: {
        ...params.snapshot,
        myPlayer: nextPlayer,
        players: [...params.snapshot.players.filter((p) => p.id !== player.id), nextPlayer],
      },
      aiDiplomacyState: nextDiplomacy,
      contributionPoints: params.contributionPoints + gainContrib,
      accepted: true,
      nextTrust,
      letter: `보내준 군량 1,000석은 고맙게 받겠소! 신뢰도가 ${curTrust}→${nextTrust}로 올랐으며, 동맹 기여도 +${gainContrib}이 인정되었소.`,
      message: `🌾 [${target.displayTitle}] 군량 1,000 헌납 완료! 식량 -1,000 · 신뢰도 ${curTrust}→${nextTrust} · 동맹 기여도 +${gainContrib}`,
    };
  }

  if (params.card === "PROPOSE_NAP") {
    if (curTrust < 30) {
      return {
        ok: true,
        snapshot: params.snapshot,
        aiDiplomacyState: params.aiDiplomacyState,
        contributionPoints: params.contributionPoints,
        accepted: false,
        nextTrust: curTrust,
        letter: `신뢰도 30 이상이어야 24시간 불가침을 약조할 수 있소 (현재 신뢰도 ${curTrust}). 먼저 군량을 헌납해 성의를 보이시오.`,
        message: `📜 불가침 제안 보류 (신뢰도 ${curTrust}/30 필요)`,
      };
    }
    const nextTrust = Math.min(100, curTrust + 5);
    return {
      ok: true,
      snapshot: params.snapshot,
      aiDiplomacyState: {
        trustByFactionId: { ...params.aiDiplomacyState.trustByFactionId, [target.id]: nextTrust },
        pactByFactionId: { ...params.aiDiplomacyState.pactByFactionId, [target.id]: "NAP_24H" },
      },
      contributionPoints: params.contributionPoints + 60,
      accepted: true,
      nextTrust,
      letter: "좋소! 앞으로 24시간 동안 귀하의 영지를 침범하지 않겠소.",
      message: `🤝 [${target.displayTitle}] 24h 불가침 체결! (동맹 기여도 +60)`,
    };
  }

  if (params.card === "REQUEST_JOINT_RALLY") {
    if (curTrust < 60) {
      return {
        ok: true,
        snapshot: params.snapshot,
        aiDiplomacyState: params.aiDiplomacyState,
        contributionPoints: params.contributionPoints,
        accepted: false,
        nextTrust: curTrust,
        letter: `공동 공성은 신뢰도 60 이상에서 응할 수 있소 (현재 신뢰도 ${curTrust}).`,
        message: `⚔️ 공동 공성 보류 (신뢰도 ${curTrust}/60 필요)`,
      };
    }
    return {
      ok: true,
      snapshot: params.snapshot,
      aiDiplomacyState: {
        trustByFactionId: { ...params.aiDiplomacyState.trustByFactionId, [target.id]: curTrust },
        pactByFactionId: { ...params.aiDiplomacyState.pactByFactionId, [target.id]: "JOINT_RALLY" },
      },
      contributionPoints: params.contributionPoints + 80,
      accepted: true,
      nextTrust: curTrust,
      letter: "공동 공성 맹약을 수락하오! 단 성벽 35% 이상은 넘보지 않겠으며 기부 확정 주체는 귀하의 동맹이오.",
      message: `🚩 [${target.displayTitle}] 공동 공성 맹약 체결! (동맹 기여도 +80)`,
    };
  }

  // SOW_DISCORD
  if (curTrust < 20) {
    return {
      ok: true,
      snapshot: params.snapshot,
      aiDiplomacyState: params.aiDiplomacyState,
      contributionPoints: params.contributionPoints,
      accepted: false,
      nextTrust: curTrust,
      letter: `이간계는 신뢰도 20 이상에서 은밀히 협조할 수 있소 (현재 신뢰도 ${curTrust}).`,
      message: `🔥 이간계 보류 (신뢰도 ${curTrust}/20 필요)`,
    };
  }
  return {
    ok: true,
    snapshot: params.snapshot,
    aiDiplomacyState: {
      trustByFactionId: { ...params.aiDiplomacyState.trustByFactionId, [target.id]: Math.max(0, curTrust - 5) },
      pactByFactionId: { ...params.aiDiplomacyState.pactByFactionId, [target.id]: curPact },
    },
    contributionPoints: params.contributionPoints + 50,
    accepted: true,
    nextTrust: Math.max(0, curTrust - 5),
    letter: "적 진영에 이간 서신을 흘렸소. 잠시 적의 공세가 둔화될 것이오.",
    message: `🔥 [${target.displayTitle}] 이간계 실행 완료! (동맹 기여도 +50)`,
  };
}

/* ===================== E-14~15. 동맹계책 4종 (기여도 200 · 30분 공유 쿨다운 · 중복 차단) ===================== */
export function guestUseAllianceStratagem(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly stratagemId: AllianceStratagemId;
  readonly targetKey: string;
  readonly targetLabel: string;
  readonly contributionPoints: number;
  readonly lastUsedAtMs: number | null;
  readonly activeStratagems: ReadonlyArray<ActiveStratagemEffect>;
  readonly incomingEnemyMarches: ReadonlyArray<IncomingEnemyMarch>;
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly contributionPoints: number;
  readonly lastUsedAtMs: number;
  readonly activeStratagems: ActiveStratagemEffect[];
  readonly incomingEnemyMarches: IncomingEnemyMarch[];
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const player = params.snapshot.myPlayer;
  if (!player) return { ok: false, error: "플레이어 정보가 없습니다." };
  if (!player.allianceId) {
    return { ok: false, error: "동맹에 가입해야 동맹 계책을 발동할 수 있습니다." };
  }

  const nowMs = params.nowMs ?? Date.now();
  const cdSec = getStratagemSharedCooldownSec(params.lastUsedAtMs, nowMs);
  if (cdSec > 0) {
    const mm = Math.floor(cdSec / 60);
    const ss = cdSec % 60;
    return {
      ok: false,
      error: `동맹 공유 계책 쿨다운이 ${mm}분 ${ss}초 남았습니다 (30분 공유 쿨다운).`,
    };
  }

  if (params.contributionPoints < ALLIANCE_STRATAGEM_CONTRIBUTION_COST) {
    return {
      ok: false,
      error: `동맹 기여도가 부족합니다 (필요 ${ALLIANCE_STRATAGEM_CONTRIBUTION_COST} · 보유 ${params.contributionPoints}).`,
    };
  }

  const spec = ALLIANCE_STRATAGEMS.find((s) => s.id === params.stratagemId);
  if (!spec) return { ok: false, error: "알 수 없는 계책입니다." };

  const liveEffects = params.activeStratagems.filter((e) => e.expiresAtMs > nowMs);
  const alreadyOnTarget = liveEffects.some(
    (e) => e.stratagemId === params.stratagemId && e.targetKey === params.targetKey
  );
  if (alreadyOnTarget) {
    return {
      ok: false,
      error: `[${params.targetLabel}]에는 이미 [${spec.name}] 계책이 적용 중입니다 (중복 적용 불가).`,
    };
  }

  const newEffect: ActiveStratagemEffect = {
    id: `strat-${spec.id}-${nowMs}`,
    stratagemId: spec.id,
    targetKey: params.targetKey,
    targetLabel: params.targetLabel,
    appliedAtMs: nowMs,
    expiresAtMs: nowMs + spec.durationSec * 1000,
  };

  // 군량차단(CUT_SUPPLY): 접근 중인 적 행군 도착 시간 +20% 실제 연장!
  let nextIncoming = [...params.incomingEnemyMarches];
  if (spec.id === "CUT_SUPPLY") {
    nextIncoming = nextIncoming.map((inc) => {
      if (inc.status !== "INCOMING") return inc;
      const remMs = Math.max(5000, inc.arrivesAtMs - nowMs);
      return { ...inc, arrivesAtMs: nowMs + Math.round(remMs * 1.2) };
    });
  }

  const myAlliance = params.snapshot.alliances.find((a) => a.id === player.allianceId);
  const noticeMsg: ChatMessageEntity = {
    id: `guest-strat-chat-${nowMs}`,
    seasonId: params.snapshot.season.id,
    channel: "ALLIANCE",
    allianceId: player.allianceId,
    senderPlayerId: player.id,
    senderNickname: player.nickname,
    senderTag: myAlliance?.tag ?? "동맹",
    message: `[동맹 계책 공지] [${spec.name}] 발동! 대상: ${params.targetLabel} · 효과: ${spec.effectSummary} (지속 ${Math.round(spec.durationSec / 60)}분 · 공정 상한 전력 +0%)`,
    createdAt: new Date(nowMs).toISOString(),
  };

  return {
    ok: true,
    snapshot: {
      ...params.snapshot,
      chatMessages: [...params.snapshot.chatMessages, noticeMsg],
    },
    contributionPoints: params.contributionPoints - ALLIANCE_STRATAGEM_CONTRIBUTION_COST,
    lastUsedAtMs: nowMs,
    activeStratagems: [...liveEffects, newEffect],
    incomingEnemyMarches: nextIncoming,
    message: `🔥 동맹 계책 [${spec.name}] 발동 완료! (기여도 -200 · 30분 공유 쿨다운 시작 · 동맹 채팅 공지 완료)`,
  };
}

/* ===================== E-12 ~ E-18. 부대 지령대열(Command Queue) 실행 · 순차 전진 · 중단 전보 ===================== */

/** E-12 · E-13 · E-14 · E-15: 부대 지령대열(최대 3개) 시작 */
export function guestStartCommandQueue(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly squadId: string;
  readonly commands: ReadonlyArray<SquadQueueCommandItem>;
  readonly commandQueues: Record<string, SquadActiveCommandQueue>;
  readonly marchQueueMeta: Record<string, GuestMarchQueueMeta>;
  readonly activeStratagems?: ReadonlyArray<ActiveStratagemEffect>;
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly commandQueues: Record<string, SquadActiveCommandQueue>;
  readonly marchQueueMeta: Record<string, GuestMarchQueueMeta>;
  readonly march: MarchEntity;
  readonly durationSec: number;
  readonly endedOnFinal: boolean;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const { snapshot, squadId, commands } = params;
  const seqCheck = validateCommandQueueSequence(commands);
  if (!seqCheck.ok) return { ok: false, error: seqCheck.reason };

  if (params.commandQueues[squadId]?.status === "RUNNING") {
    return {
      ok: false,
      error: "이미 실행 중인 지령대열이 있습니다(실행 중 편집 불가). 다른 단독 명령을 내리면 기존 대열이 중단됩니다.",
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const first = commands[0]!;
  const dispatched = guestDispatchMarch(snapshot, {
    squadId,
    targetQ: first.targetQ,
    targetR: first.targetR,
    autoReturn: false,
    onRoadOverride: first.onRoad,
    commandType: first.type,
    activeStratagems: params.activeStratagems,
    nowMs,
  });
  if (!dispatched.ok) return dispatched;

  const nextMeta: Record<string, GuestMarchQueueMeta> = {
    ...params.marchQueueMeta,
    [dispatched.march.id]: {
      commandType: first.type,
      targetLabel: first.targetLabel,
    },
  };

  // E-15: 마지막 명령(1개짜리 대열 포함)이 시작되면 대열 상태 즉시 종료, 그 명령은 계속 실행!
  const endedOnFinal = isFinalQueueStep(commands, 0);
  const nextQueues: Record<string, SquadActiveCommandQueue> = { ...params.commandQueues };
  if (endedOnFinal) {
    delete nextQueues[squadId];
  } else {
    nextQueues[squadId] = {
      squadId,
      status: "RUNNING",
      commands: [...commands],
      currentIndex: 0,
      activeMarchId: dispatched.march.id,
      startedAtMs: nowMs,
    };
  }

  const firstLabel = SQUAD_QUEUE_COMMAND_SPECS[first.type].label;
  return {
    ok: true,
    snapshot: dispatched.snapshot,
    commandQueues: nextQueues,
    marchQueueMeta: nextMeta,
    march: dispatched.march,
    durationSec: dispatched.durationSec,
    endedOnFinal,
    message: endedOnFinal
      ? `🧭 [지령대열] 최종 명령 [${firstLabel}] (${first.targetQ},${first.targetR}) 시작 (${dispatched.durationSec}초) · 대열 상태 종료`
      : `🧭 [지령대열 개시] 총 ${commands.length}단계 예약! 1단계 [${firstLabel}] (${first.targetQ},${first.targetR}) 출발 (${dispatched.durationSec}초 · 실행 중 편집 불가)`,
  };
}

/** E-15 · E-18: 경유지 도착 후 실행 중인 지령대열 다음 명령 자동 실행 (실패 시 대열 중단 + 사유를 전보에 기록!) */
export function guestAdvanceCommandQueues(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly arrivedSquadIds: ReadonlyArray<string>;
  readonly resolvedMarchIds: ReadonlyArray<string>;
  readonly commandQueues: Record<string, SquadActiveCommandQueue>;
  readonly marchQueueMeta: Record<string, GuestMarchQueueMeta>;
  readonly activeStratagems?: ReadonlyArray<ActiveStratagemEffect>;
  readonly nowMs?: number;
}): {
  readonly snapshot: WorldSnapshotDto;
  readonly commandQueues: Record<string, SquadActiveCommandQueue>;
  readonly marchQueueMeta: Record<string, GuestMarchQueueMeta>;
  readonly messages: string[];
  readonly failureReports: BattleReportEntity[];
  readonly changed: boolean;
} {
  let curSnap = params.snapshot;
  const nextQueues: Record<string, SquadActiveCommandQueue> = { ...params.commandQueues };
  const nextMeta: Record<string, GuestMarchQueueMeta> = { ...params.marchQueueMeta };
  for (const mid of params.resolvedMarchIds) {
    delete nextMeta[mid];
  }

  const nowMs = params.nowMs ?? Date.now();
  const messages: string[] = [];
  const failureReports: BattleReportEntity[] = [];
  let changed = params.resolvedMarchIds.length > 0;

  for (const squadId of params.arrivedSquadIds) {
    const q = nextQueues[squadId];
    if (!q || q.status !== "RUNNING") continue;

    const nextIdx = q.currentIndex + 1;
    if (nextIdx >= q.commands.length) {
      delete nextQueues[squadId];
      changed = true;
      continue;
    }

    const nextCmd = q.commands[nextIdx]!;
    const cmdLabel = SQUAD_QUEUE_COMMAND_SPECS[nextCmd.type].label;
    const dispatched = guestDispatchMarch(curSnap, {
      squadId,
      targetQ: nextCmd.targetQ,
      targetR: nextCmd.targetR,
      autoReturn: false,
      onRoadOverride: nextCmd.onRoad,
      commandType: nextCmd.type,
      activeStratagems: params.activeStratagems,
      nowMs,
    });

    if (!dispatched.ok) {
      // E-18 · 19차 #18: 대열 중간 명령 실패 → 대열 즉시 중단 + 실패 단계·사유·미실행 남은 명령 수를 전보(myBattleReports)에 기록!
      const unexecutedCount = Math.max(0, q.commands.length - nextIdx - 1);
      delete nextQueues[squadId];
      const sq = curSnap.mySquads.find((s) => s.id === squadId);
      const player = curSnap.myPlayer;
      const failReport: BattleReportEntity = {
        id: `guest-queue-abort-${squadId}-${nowMs}`,
        attackerPlayerId: player?.id ?? "guest",
        defenderPlayerId: null,
        targetQ: nextCmd.targetQ,
        targetR: nextCmd.targetR,
        cityId: null,
        outcome: "DRAW",
        attackerLosses: 0,
        defenderLosses: 0,
        siegeDamage: 0,
        rounds: [],
        summary: `[지령대열 중단] ${sq?.name ?? squadId} · ${nextIdx + 1}/${q.commands.length}단계 [${cmdLabel} (${nextCmd.targetQ},${nextCmd.targetR})] 실패: ${dispatched.error} (남은 명령 ${unexecutedCount}건 미실행 · 대열 종료)`,
        createdAt: new Date(nowMs).toISOString(),
      };
      curSnap = {
        ...curSnap,
        myBattleReports: [failReport, ...curSnap.myBattleReports].slice(0, 30),
      };
      failureReports.push(failReport);
      messages.push(`⚠️ ${failReport.summary}`);
      changed = true;
      continue;
    }

    curSnap = dispatched.snapshot;
    nextMeta[dispatched.march.id] = {
      commandType: nextCmd.type,
      targetLabel: nextCmd.targetLabel,
    };

    // E-15: 마지막 명령이 시작되면 대열 상태 즉시 종료, 그 명령은 계속 실행!
    if (isFinalQueueStep(q.commands, nextIdx)) {
      delete nextQueues[squadId];
      messages.push(
        `🧭 [지령대열 최종 단계] ${nextIdx + 1}/${q.commands.length} [${cmdLabel}] (${nextCmd.targetQ},${nextCmd.targetR}) 시작 (${dispatched.durationSec}초) · 대열 상태 종료(명령은 계속 진행)`
      );
    } else {
      nextQueues[squadId] = {
        ...q,
        currentIndex: nextIdx,
        activeMarchId: dispatched.march.id,
      };
      messages.push(
        `🧭 [지령대열 자동 연결] ${nextIdx + 1}/${q.commands.length} [${cmdLabel}] (${nextCmd.targetQ},${nextCmd.targetR}) 출발 (${dispatched.durationSec}초)`
      );
    }
    changed = true;
  }

  return {
    snapshot: curSnap,
    commandQueues: nextQueues,
    marchQueueMeta: nextMeta,
    messages,
    failureReports,
    changed,
  };
}

/** 19차 #17: 지령대열 수동 중단 — 부대 위치·체력·미실행 명령 수를 전보에 일관되게 기록 */
export function guestAbortCommandQueue(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly squadId: string;
  readonly commandQueues: Record<string, SquadActiveCommandQueue>;
  readonly reason?: string;
  readonly nowMs?: number;
}): {
  readonly ok: true;
  readonly snapshot: WorldSnapshotDto;
  readonly commandQueues: Record<string, SquadActiveCommandQueue>;
  readonly report: BattleReportEntity;
  readonly message: string;
} | { readonly ok: false; readonly error: string } {
  const q = params.commandQueues[params.squadId];
  if (!q) return { ok: false, error: "중단할 실행 중인 지령대열이 없습니다." };

  const nowMs = params.nowMs ?? Date.now();
  const player = params.snapshot.myPlayer;
  const sq = params.snapshot.mySquads.find((s) => s.id === params.squadId);
  const cmdPg = sq?.commanderPgId
    ? params.snapshot.myGenerals.find((g) => g.id === sq.commanderPgId)
    : null;
  const curStamina = cmdPg?.stamina ?? PLAYER_LOOP_NUMBERS.MAX_STAMINA;
  const posQ = sq?.currentQ ?? player?.homeQ ?? 0;
  const posR = sq?.currentR ?? player?.homeR ?? 0;
  const remainingUnstarted = Math.max(0, q.commands.length - q.currentIndex - 1);

  const nextQueues: Record<string, SquadActiveCommandQueue> = { ...params.commandQueues };
  delete nextQueues[params.squadId];

  const report: BattleReportEntity = {
    id: `guest-queue-manual-abort-${params.squadId}-${nowMs}`,
    attackerPlayerId: player?.id ?? "guest",
    defenderPlayerId: null,
    targetQ: posQ,
    targetR: posR,
    cityId: null,
    outcome: "DRAW",
    attackerLosses: 0,
    defenderLosses: 0,
    siegeDamage: 0,
    rounds: [],
    summary: `[지령대열 수동 중단] ${sq?.name ?? params.squadId} · ${params.reason ?? "사용자 중단 요청"} · 현재 위치 (${posQ},${posR}) · 체력 ${curStamina}/100 · 미실행 남은 명령 ${remainingUnstarted}건 취소`,
    createdAt: new Date(nowMs).toISOString(),
  };

  return {
    ok: true,
    snapshot: {
      ...params.snapshot,
      myBattleReports: [report, ...params.snapshot.myBattleReports].slice(0, 30),
    },
    commandQueues: nextQueues,
    report,
    message: `🛑 ${report.summary}`,
  };
}

export type Day2SiegePrepAction =
  | {
      readonly kind: "ROAD_TILE";
      readonly tileCount?: number;
      readonly planId?: "SMALL_ENG" | "MASS_ENG";
      readonly targetQ?: number;
      readonly targetR?: number;
    }
  | {
      readonly kind: "CRAFT_RAM";
      readonly count?: number;
    }
  | {
      readonly kind: "ESCORT_SUPPLY";
      readonly optionId?: "NO_ESCORT" | "LIGHT_ESCORT" | "HEAVY_ESCORT";
      readonly cityId?: string;
    };

/**
 * #2 Day 2 공성 준비 자원 싱크(도로 건설 · 충차 제작 · 호위 보급) 단일 실행 엔진
 * - SIEGE_DAY2_SINK_COSTS 상수 기준으로 실행 전 비용과 실제 차감량을 100% 일치시킴
 */
export function guestExecuteDay2SiegePrepAction(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches: Record<string, GuestTilePatch>;
  readonly cityPatches: Record<string, GuestCityPatch>;
  readonly action: Day2SiegePrepAction;
  readonly nowMs?: number;
}):
  | {
      readonly ok: true;
      readonly snapshot: WorldSnapshotDto;
      readonly tilePatches: Record<string, GuestTilePatch>;
      readonly cityPatches: Record<string, GuestCityPatch>;
      readonly cost: { readonly food: number; readonly wood: number; readonly iron: number; readonly stone: number };
      readonly before: { readonly food: number; readonly wood: number; readonly iron: number; readonly stone: number };
      readonly after: { readonly food: number; readonly wood: number; readonly iron: number; readonly stone: number };
      readonly roadsAdded: number;
      readonly convoysAdded: number;
      readonly message: string;
    }
  | { readonly ok: false; readonly error: string } {
  const rawPlayer = params.snapshot.myPlayer;
  if (!rawPlayer) return { ok: false, error: "플레이어 정보가 없습니다." };

  const nowMs = params.nowMs ?? Date.now();
  const speed = Math.max(1, params.snapshot.season.speedMultiplier ?? 1);
  const syncedCap = resolveStorageCapBreakdown(rawPlayer.buildings?.warehouse ?? 2).totalCap;
  const syncedPlayer: PlayerEntity = {
    ...syncGuestPlayerResources({ ...rawPlayer, storageCap: syncedCap }, nowMs, speed),
    storageCap: syncedCap,
  };

  const before = {
    food: syncedPlayer.resources.food,
    wood: syncedPlayer.resources.wood,
    iron: syncedPlayer.resources.iron,
    stone: syncedPlayer.resources.stone,
  };

  let cost = { food: 0, wood: 0, iron: 0, stone: 0 };
  let label = "";
  let roadsAdded = 0;
  let convoysAdded = 0;

  if (params.action.kind === "ROAD_TILE") {
    const cnt = Math.max(1, Math.round(params.action.tileCount ?? 1));
    const unit =
      params.action.planId === "MASS_ENG"
        ? SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_MASS
        : SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL;
    cost = { food: 0, wood: unit.wood * cnt, iron: unit.iron * cnt, stone: unit.stone * cnt };
    label = `공성 도로 ${cnt}칸 건설`;
    roadsAdded = cnt;
  } else if (params.action.kind === "CRAFT_RAM") {
    const cnt = Math.max(1, Math.round(params.action.count ?? 1));
    const unit = SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT;
    cost = {
      food: unit.food * cnt,
      wood: unit.wood * cnt,
      iron: unit.iron * cnt,
      stone: unit.stone * cnt,
    };
    label = `보강 충차 ${cnt}대 제작`;
  } else {
    const optId = params.action.optionId ?? "LIGHT_ESCORT";
    const unit = SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY[optId];
    cost = { food: unit.food, wood: unit.wood, iron: unit.iron, stone: 0 };
    label =
      optId === "HEAVY_ESCORT"
        ? "충차 철벽 호위 보급"
        : optId === "NO_ESCORT"
          ? "충차 무호위 보급"
          : "충차 균형 호위 보급";
    convoysAdded = 1;
  }

  if (
    before.food < cost.food ||
    before.wood < cost.wood ||
    before.iron < cost.iron ||
    before.stone < cost.stone
  ) {
    return {
      ok: false,
      error: `[${label}] 자원이 부족합니다 (필요: 식${cost.food.toLocaleString()}·목${cost.wood.toLocaleString()}·철${cost.iron.toLocaleString()}·석${cost.stone.toLocaleString()}).`,
    };
  }

  const after = {
    food: before.food - cost.food,
    wood: before.wood - cost.wood,
    iron: before.iron - cost.iron,
    stone: before.stone - cost.stone,
  };

  const nextPlayer: PlayerEntity = {
    ...syncedPlayer,
    resources: {
      ...syncedPlayer.resources,
      ...after,
    },
    lastSyncedAt: new Date(nowMs).toISOString(),
  };

  let nextTiles = params.snapshot.tiles;
  let nextTilePatches = { ...params.tilePatches };
  let nextCities = params.snapshot.cities;
  let nextCityPatches = { ...params.cityPatches };

  const action = params.action;
  if (action.kind === "ROAD_TILE") {
    const { targetQ, targetR } = action;
    if (targetQ !== undefined && targetR !== undefined) {
      const k = `${targetQ},${targetR}`;
      nextTiles = params.snapshot.tiles.map((t) =>
        t.q === targetQ && t.r === targetR
          ? { ...t, isRoad: true, ownerPlayerId: t.ownerPlayerId ?? nextPlayer.id }
          : t
      );
      nextTilePatches[k] = {
        ...(nextTilePatches[k] ?? {}),
        isRoad: true,
        ownerPlayerId: nextPlayer.id,
      };
    } else {
      const marked = guestMarkRoadTilesNearHome(
        { ...params.snapshot, myPlayer: nextPlayer },
        nextTilePatches,
        roadsAdded
      );
      nextTiles = marked.snapshot.tiles;
      nextTilePatches = marked.tilePatches;
    }
  } else if (action.kind === "ESCORT_SUPPLY") {
    const { cityId } = action;
    const targetCity =
      (cityId
        ? params.snapshot.cities.find((c) => c.id === cityId)
        : params.snapshot.cities[0]) ?? null;
    if (targetCity) {
      const nextTarget = targetCity.convoyTarget ?? 100;
      const nextProgress = Math.min(nextTarget, (targetCity.convoyProgress ?? 0) + 35);
      const nextOneTick = nextProgress >= nextTarget;
      nextCities = params.snapshot.cities.map((c) =>
        c.id === targetCity.id
          ? { ...c, convoyProgress: nextProgress, convoyTarget: nextTarget, oneTickReady: nextOneTick }
          : c
      );
      nextCityPatches[targetCity.id] = {
        ...(nextCityPatches[targetCity.id] ?? {}),
        convoyProgress: nextProgress,
        convoyTarget: nextTarget,
        oneTickReady: nextOneTick,
      };
    }
  }

  const nextSnapshot: WorldSnapshotDto = {
    ...params.snapshot,
    tiles: nextTiles,
    cities: nextCities,
    myPlayer: nextPlayer,
    players: [...params.snapshot.players.filter((p) => p.id !== nextPlayer.id), nextPlayer],
  };

  const parts: string[] = [];
  if (cost.food > 0) parts.push(`식량 -${cost.food.toLocaleString()}(${before.food.toLocaleString()}→${after.food.toLocaleString()})`);
  if (cost.wood > 0) parts.push(`목재 -${cost.wood.toLocaleString()}(${before.wood.toLocaleString()}→${after.wood.toLocaleString()})`);
  if (cost.iron > 0) parts.push(`철광 -${cost.iron.toLocaleString()}(${before.iron.toLocaleString()}→${after.iron.toLocaleString()})`);
  if (cost.stone > 0) parts.push(`석재 -${cost.stone.toLocaleString()}(${before.stone.toLocaleString()}→${after.stone.toLocaleString()})`);

  return {
    ok: true,
    snapshot: nextSnapshot,
    tilePatches: nextTilePatches,
    cityPatches: nextCityPatches,
    cost,
    before,
    after,
    roadsAdded,
    convoysAdded,
    message: `✓ [${label}] 완료! ${parts.join(" · ")}`,
  };
}

/**
 * 자동 도로 연결 · 1칸씩 순차 점령 계획 수립
 * - 현재 아군 영토/본성/주둔지/점령중 타일에서 목표 좌표까지 최단 BFS 경로 계산
 * - 인접(거리 1)이면 steps = [목표], 원거리(최대 maxRoadSteps칸)이면 steps = [...중간타일들, 목표]
 */
export interface SequentialAutoRoadPlan {
  readonly reachable: boolean;
  readonly isAdjacent: boolean;
  readonly steps: ReadonlyArray<{ readonly q: number; readonly r: number }>;
  readonly intermediateCount: number;
}

export function planSequentialAutoRoadSteps(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly targetQ: number;
  readonly targetR: number;
  readonly extraAllTiles?: ReadonlyArray<HexTileEntity>;
  readonly capturingTiles?: Record<string, TileCaptureProgressEntity>;
  readonly overrideHomeCoord?: { readonly q: number; readonly r: number } | null;
  readonly maxRoadSteps?: number;
}): SequentialAutoRoadPlan {
  const friendlyKeys = buildFriendlyFrontierKeySet(
    params.snapshot,
    params.capturingTiles,
    params.overrideHomeCoord
  );
  const mergedTileMap = new Map<string, HexTileEntity>();
  if (params.extraAllTiles) {
    for (const t of params.extraAllTiles) {
      mergedTileMap.set(`${t.q},${t.r}`, t);
    }
  }
  for (const t of params.snapshot.tiles) {
    mergedTileMap.set(`${t.q},${t.r}`, t);
  }
  for (const fk of friendlyKeys) {
    if (!mergedTileMap.has(fk)) {
      const [qs, rs] = fk.split(",");
      const fq = Number(qs);
      const fr = Number(rs);
      if (Number.isFinite(fq) && Number.isFinite(fr)) {
        mergedTileMap.set(fk, {
          seasonId: params.snapshot.season.id,
          q: fq,
          r: fr,
          terrain: "PLAIN",
          resourceType: null,
          resourceLevel: 1,
          ownerPlayerId: params.snapshot.myPlayer?.id ?? null,
          ownerAllianceId: params.snapshot.myPlayer?.allianceId ?? null,
          cityId: null,
          garrisonPower: 0,
          isRoad: false,
        });
      }
    }
  }

  const roadRes = findAutoRoadPath({
    allTiles: Array.from(mergedTileMap.values()),
    friendlyTileKeys: friendlyKeys,
    targetQ: params.targetQ,
    targetR: params.targetR,
    maxRoadSteps: params.maxRoadSteps ?? 12,
  });

  if (!roadRes.reachable) {
    return {
      reachable: false,
      isAdjacent: false,
      steps: [],
      intermediateCount: 0,
    };
  }
  if (roadRes.isAdjacent || roadRes.roadSteps.length === 0) {
    return {
      reachable: true,
      isAdjacent: true,
      steps: [{ q: params.targetQ, r: params.targetR }],
      intermediateCount: 0,
    };
  }
  return {
    reachable: true,
    isAdjacent: false,
    steps: [...roadRes.roadSteps, { q: params.targetQ, r: params.targetR }],
    intermediateCount: roadRes.roadSteps.length,
  };
}

/**
 * 토지로 점령한 뒤 가장 저레벨인 내 소유 토지부터 자동으로 도로(isRoad: true)로 전환
 * - 본성 2×2 영역, 성채, 건물 보유 타일, 이미 도로인 타일, excludeKeys(목표 타일·점령중 타일) 제외
 * - resourceLevel 오름차순(Lv.1 → Lv.2 → ...) 정렬, 동레벨이면 방금 점령한 경유지(preferredKey) 우선
 */
export function convertLowestLevelTileToRoad(params: {
  readonly snapshot: WorldSnapshotDto;
  readonly tilePatches?: Record<string, GuestTilePatch>;
  readonly excludeKeys?: ReadonlySet<string>;
  readonly preferredKey?: string | null;
  readonly overrideHomeCoord?: { readonly q: number; readonly r: number } | null;
  /**
   * 《삼국지: 천하결전》 정본 도로 자동 전환 조건:
   * - 지정 시: (1) 영토 상한(fameMaxTiles)에 도달했거나, (2) 이 값(목표 토지 등급)보다 낮은 등급의 토지가 있을 때만 도로로 자동 전환!
   * - 영토 상한에 여유가 있고 더 높은 등급의 목표 토지도 없다면 자원지를 그대로 유지합니다.
   */
  readonly onlyWhenCapFullOrLowerThanLevel?: number;
}):
  | {
      readonly converted: true;
      readonly tile: HexTileEntity;
      readonly tileKey: string;
      readonly patch: GuestTilePatch;
      readonly snapshot: WorldSnapshotDto;
      readonly tilePatches: Record<string, GuestTilePatch>;
      readonly message: string;
    }
  | {
      readonly converted: false;
      readonly snapshot: WorldSnapshotDto;
      readonly tilePatches: Record<string, GuestTilePatch>;
    } {
  const player = params.snapshot.myPlayer;
  const basePatches: Record<string, GuestTilePatch> = { ...(params.tilePatches ?? {}) };
  if (!player) {
    return { converted: false, snapshot: params.snapshot, tilePatches: basePatches };
  }

  const homeQ = params.overrideHomeCoord?.q ?? player.homeQ;
  const homeR = params.overrideHomeCoord?.r ?? player.homeR;
  const excluded = new Set<string>(params.excludeKeys ?? []);
  for (const pt of getMainCastleFootprintCoords(homeQ, homeR)) {
    excluded.add(`${pt.q},${pt.r}`);
  }
  if (homeQ !== player.homeQ || homeR !== player.homeR) {
    for (const pt of getMainCastleFootprintCoords(player.homeQ, player.homeR)) {
      excluded.add(`${pt.q},${pt.r}`);
    }
  }

  const { territoryCount } = countOwnedTilesAndRoads(params.snapshot.tiles, player.id);
  const isCapFull = territoryCount >= player.fameMaxTiles;
  const targetLevelGate = params.onlyWhenCapFullOrLowerThanLevel;

  let candidates = params.snapshot.tiles.filter((t) => {
    if (t.ownerPlayerId !== player.id) return false;
    if (t.isRoad) return false;
    if (t.cityId !== null) return false;
    if (t.buildingType && t.buildingType !== "NONE") return false;
    if (excluded.has(`${t.q},${t.r}`)) return false;
    return true;
  });

  // 영토 상한에 여유가 있을 때는 목표 토지보다 낮은 등급의 토지만 도로로 전환 (동급/고급 자원지 보존!)
  if (targetLevelGate !== undefined && !isCapFull) {
    candidates = candidates.filter((t) => t.resourceLevel < targetLevelGate);
  }

  if (candidates.length === 0) {
    return { converted: false, snapshot: params.snapshot, tilePatches: basePatches };
  }

  candidates.sort((a, b) => {
    if (a.resourceLevel !== b.resourceLevel) return a.resourceLevel - b.resourceLevel;
    const ak = `${a.q},${a.r}`;
    const bk = `${b.q},${b.r}`;
    if (params.preferredKey) {
      if (ak === params.preferredKey) return -1;
      if (bk === params.preferredKey) return 1;
    }
    const distA = Math.abs(a.q - homeQ) + Math.abs(a.r - homeR);
    const distB = Math.abs(b.q - homeQ) + Math.abs(b.r - homeR);
    return distA - distB;
  });

  const victim = candidates[0]!;
  const victimKey = `${victim.q},${victim.r}`;
  const updatedTile: HexTileEntity = { ...victim, isRoad: true };
  const nextTiles = params.snapshot.tiles.map((t) =>
    t.q === victim.q && t.r === victim.r ? updatedTile : t
  );
  const patch: GuestTilePatch = {
    ...(basePatches[victimKey] ?? {}),
    ownerPlayerId: player.id,
    ownerAllianceId: player.allianceId,
    isRoad: true,
  };
  basePatches[victimKey] = patch;

  return {
    converted: true,
    tile: updatedTile,
    tileKey: victimKey,
    patch,
    snapshot: {
      ...params.snapshot,
      tiles: nextTiles,
    },
    tilePatches: basePatches,
    message: `🛤️ 저레벨 토지 (${victim.q}, ${victim.r}) Lv.${victim.resourceLevel} → 도로 자동 전환!`,
  };
}
