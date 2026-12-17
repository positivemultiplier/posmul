"use client";

import { useMemo, useState } from "react";
import { Castle, Compass, Flame, Flag, RotateCcw, ShieldAlert, Sprout, Swords, Trash2, X } from "lucide-react";
import type {
  BookmarkKind,
  CityEntity,
  HexTileEntity,
  MapBookmark,
  PlayerEntity,
  PlayerGeneralEntity,
  SeasonConfig,
  SharedRoadProjectEntity,
  SquadEntity,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { TROOP_LABELS } from "@/domain/value-objects/troop-type";
import {
  estimateCommandQueuePlan,
  isTerminalQueueCommand,
  MAX_COMMAND_QUEUE_LENGTH,
  SQUAD_QUEUE_COMMAND_SPECS,
  type SquadActiveCommandQueue,
  type SquadQueueCommandItem,
  type SquadQueueCommandType,
} from "@/domain/services/command-queue-policy";
import { evaluateMainCastleEligibility } from "@/domain/services/map-footprint-policy";
import type { TileGarrisonStack } from "@/domain/services/garrison-stack-breakthrough.service";
import {
  calculateLoopStaminaCost,
  calculateUnifiedMarchDurationSeconds,
  formatMarchSecondsLabel,
  predictMarchRoutePlans,
  resolveEffectiveDefenderPower,
  SIEGE_DAY2_SINK_COSTS,
  type MarchRouteMode,
} from "@/domain/services/player-loop-config";
import {
  compareChokepointVsDetour,
  evaluateSupplyLinePenalty,
} from "@/domain/services/strategic-terrain-policy";
import {
  calculateMarchMorale,
  getMoraleCombatMultiplier,
} from "@/domain/services/morale-and-wounded";
import { getSquadDispatchOrigin } from "@/domain/services/qol-and-rematch";
import { estimateBattleOdds, FORMATION_SPECS } from "@/domain/services/synergy-and-formation";
import { soundEngine } from "../assets/sound-engine";
import { getTerritoryStyle } from "../canvas/territory-palette";
import type { CreateRallyInput } from "./ChronicleAndBossModal";
import { TileBossCard } from "./TileBossCard";
import { FieldStructuresBar, TileBookmarkButton, TileRoadAndReplaceNotice, TileScoutCard } from "./TileScoutAndBookmarkBar";

interface TileInspectorSheetProps {
  readonly tile: HexTileEntity;
  readonly allTiles?: ReadonlyArray<HexTileEntity>;
  readonly city: CityEntity | null;
  /** 클릭한 타일이 7타일(반경 1) 유저/AI 주성 영지 내부일 때 해당 주성 군주 */
  readonly occupyingHomeOwner?: PlayerEntity | null;
  /** 타일 위 적 주둔 방어선(다부대 스택) */
  readonly enemyGarrisonStack?: TileGarrisonStack | null;
  readonly boss?: WorldBossEntity | null;
  readonly owner: PlayerEntity | null;
  readonly myPlayer: PlayerEntity | null;
  readonly mySquads: ReadonlyArray<SquadEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly season: SeasonConfig;
  readonly isPending: boolean;
  readonly roadStepCount?: number;
  readonly autoReplaceVictim?: HexTileEntity | null;
  readonly onDispatchMarch: (
    squadId: string,
    q: number,
    r: number,
    autoReturn?: boolean,
    onRoadOverride?: boolean,
    routeMeta?: { readonly distanceTiles: number; readonly routeLabel: string; readonly requiredStamina: number }
  ) => void;
  /** #5: 체력 부족 시 선택 경로 실제 필요/현재 체력과 회복 안내 토스트 발송 (무반응 0건) */
  readonly onStaminaShortToast?: (message: string) => void;
  readonly commandQueues?: Readonly<Record<string, SquadActiveCommandQueue>>;
  readonly commandQueueDrafts?: Readonly<Record<string, ReadonlyArray<SquadQueueCommandItem>>>;
  readonly onAppendQueueDraft?: (squadId: string, item: Omit<SquadQueueCommandItem, "id">) => void;
  readonly onRemoveQueueDraft?: (squadId: string, index: number) => void;
  readonly onStartCommandQueue?: (squadId: string) => void;
  readonly onAbortCommandQueue?: (squadId: string) => void;
  readonly onRecallSquad?: (squadId: string) => void;
  readonly onFieldSupply?: (squadId: string) => void;
  readonly onRelocateCapital?: (q: number, r: number) => void;
  readonly onScoutTile?: (q: number, r: number) => void;
  readonly onToggleBookmark?: (
    current: ReadonlyArray<MapBookmark>,
    target: { q: number; r: number; label: string; kind: BookmarkKind }
  ) => void;
  readonly onAttackBoss?: (bossId: string, squadId: string) => void;
  readonly onBreakthroughStack?: (squadId: string, q: number, r: number) => void;
  readonly onSpawnAiStackAtTile?: (q: number, r: number) => void;
  readonly onCreateRally?: (input: CreateRallyInput) => void;
  readonly onTileAction: (params: {
    q: number;
    r: number;
    action: "SWEEP" | "TUNTIAN" | "BUILD_FORT" | "BUILD_WATCHTOWER" | "BUILD_BARRICADE";
    squadId?: string | null;
  }) => void;
  readonly onAbandonTile: (q: number, r: number) => void;
  readonly roadProject?: SharedRoadProjectEntity | null;
  readonly onContributeRoad?: (q: number, r: number) => void;
  readonly onContributeCityConvoy?: (cityId: string) => void;
  readonly onOpenMyCastle?: () => void;
  readonly onOpenMySquad?: () => void;
  readonly onClose: () => void;
}

const TERRAIN_KR: Record<string, string> = {
  PLAIN: "중원 평야",
  FARM: "비옥한 농장",
  FOREST: "벌목림",
  IRON: "철광맥",
  QUARRY: "채석장",
  MOUNTAIN: "험준한 산맥",
  RIVER: "대하(강)",
  PASS: "전략 관문",
  CITY: "성채",
};

export function TileInspectorSheet({
  tile, allTiles = [], city, occupyingHomeOwner = null, enemyGarrisonStack = null, boss = null, owner, myPlayer, mySquads, myGenerals, season, isPending,
  roadStepCount = 0, autoReplaceVictim = null,
  onDispatchMarch, onStaminaShortToast, commandQueues, commandQueueDrafts, onAppendQueueDraft, onRemoveQueueDraft, onStartCommandQueue, onAbortCommandQueue, onRecallSquad, onFieldSupply, onRelocateCapital, onScoutTile, onToggleBookmark, onAttackBoss, onBreakthroughStack, onSpawnAiStackAtTile: _onSpawnAiStackAtTile, onCreateRally, onTileAction, onAbandonTile, roadProject = null, onContributeRoad, onContributeCityConvoy, onOpenMyCastle, onOpenMySquad, onClose,
}: TileInspectorSheetProps) {
  const dispatchableSquads = mySquads.filter(
    (s) => (s.status === "IDLE" || s.status === "GARRISONED") && s.commanderPgId && s.troopsCount >= 100
  );
  const [selectedSquadId, setSelectedSquadId] = useState<string>(dispatchableSquads[0]?.id ?? "");
  const [routeMode, setRouteMode] = useState<MarchRouteMode>("DIRECT");
  const [queueCmdType, setQueueCmdType] = useState<SquadQueueCommandType>(
    city ? "SIEGE" : "MOVE"
  );
  const [autoReturnOverride, setAutoReturnOverride] = useState<{
    readonly squadId: string;
    readonly value: boolean;
  } | null>(null);

  const activeSquad =
    dispatchableSquads.find((s) => s.id === selectedSquadId) ?? dispatchableSquads[0] ?? null;

  const autoReturn =
    activeSquad && autoReturnOverride?.squadId === activeSquad.id
      ? autoReturnOverride.value
      : (activeSquad?.autoReturn ?? true);

  const garrisonedHere = useMemo(
    () =>
      mySquads.filter(
        (s) => s.status === "GARRISONED" && s.currentQ === tile.q && s.currentR === tile.r
      ),
    [mySquads, tile.q, tile.r]
  );

  const dispatchOrigin = useMemo(() => {
    if (!myPlayer) return null;
    if (activeSquad) return getSquadDispatchOrigin(activeSquad, myPlayer);
    return { q: myPlayer.homeQ, r: myPlayer.homeR, isGarrisoned: false };
  }, [activeSquad, myPlayer]);

  const estSeconds =
    myPlayer && activeSquad && dispatchOrigin
      ? calculateUnifiedMarchDurationSeconds({
          distanceTiles: Math.max(
            1,
            new HexCoord(dispatchOrigin.q, dispatchOrigin.r).distanceTo(
              new HexCoord(tile.q, tile.r)
            )
          ),
          onRoad: Boolean(tile.isRoad || roadStepCount > 0),
          speedMultiplier: Math.max(1, season.speedMultiplier ?? 1),
        })
      : null;

  const { marchDistance, expectedMorale, moraleMultiplier } = useMemo(() => {
    if (!myPlayer || !dispatchOrigin) {
      return { marchDistance: 0, expectedMorale: 100, moraleMultiplier: 1 };
    }
    const targetCoord = new HexCoord(tile.q, tile.r);
    const originCoord = new HexCoord(dispatchOrigin.q, dispatchOrigin.r);
    const dist = originCoord.distanceTo(targetCoord);
    const hasNearbyFort = Boolean(
      allTiles?.some(
        (t) =>
          t.ownerPlayerId === myPlayer.id &&
          t.buildingType === "FORT" &&
          targetCoord.distanceTo(new HexCoord(t.q, t.r)) <= 3
      )
    );
    const morale = calculateMarchMorale(dist, hasNearbyFort);
    return {
      marchDistance: dist,
      expectedMorale: morale,
      moraleMultiplier: getMoraleCombatMultiplier(morale),
    };
  }, [myPlayer, dispatchOrigin, allTiles, tile.q, tile.r]);

  const effectiveDefenderPower = useMemo(
    () => resolveEffectiveDefenderPower(tile, city),
    [tile, city]
  );

  const scout = useMemo(() => {
    if (!activeSquad) return null;
    const pgMap = new Map(myGenerals.map((pg) => [pg.id, pg]));
    const squadGenerals = [activeSquad.commanderPgId, activeSquad.vice1PgId, activeSquad.vice2PgId]
      .map((id) => (id ? pgMap.get(id) : undefined))
      .filter((pg): pg is PlayerGeneralEntity => Boolean(pg));
    return estimateBattleOdds({
      squad: activeSquad,
      squadGenerals,
      targetTile: tile,
      targetCity: city,
      morale: expectedMorale,
    });
  }, [activeSquad, myGenerals, tile, city, expectedMorale]);

  // #8 · #11 · #12 · 23차 #2: 병목 우회 추가 칸수를 먼저 산출해 본문·우회 카드·출진 버튼 3곳이 100% 단일 출처 일치!
  const chokepointComparison = useMemo(() => {
    if (!dispatchOrigin) return null;
    return compareChokepointVsDetour({
      originQ: dispatchOrigin.q,
      originR: dispatchOrigin.r,
      targetQ: tile.q,
      targetR: tile.r,
      allTiles,
      onRoad: Boolean(tile.isRoad || roadStepCount > 0),
      speedMultiplier: Math.max(1, season.speedMultiplier ?? 1),
    });
  }, [dispatchOrigin, tile.q, tile.r, tile.isRoad, allTiles, roadStepCount, season.speedMultiplier]);

  const routePlans = useMemo(() => {
    if (!activeSquad) return null;
    return predictMarchRoutePlans({
      distanceTiles: Math.max(1, marchDistance),
      attackerTroops: activeSquad.troopsCount,
      effectiveAttackPower: scout?.effectiveAttackPower ?? activeSquad.troopsCount,
      defenderPower: effectiveDefenderPower,
      onRoad: Boolean(tile.isRoad || roadStepCount > 0),
      speedMultiplier: Math.max(1, season.speedMultiplier ?? 1),
      extraDetourTiles: chokepointComparison?.extraDetourTiles ?? 2,
    });
  }, [
    activeSquad,
    marchDistance,
    scout,
    effectiveDefenderPower,
    tile.isRoad,
    roadStepCount,
    season.speedMultiplier,
    chokepointComparison?.extraDetourTiles,
  ]);

  const activeRoutePlan = routePlans
    ? routeMode === "FLANK_DETOUR"
      ? routePlans.detour
      : routePlans.direct
    : null;

  const activeCommanderPg = useMemo(() => {
    if (!activeSquad?.commanderPgId) return null;
    return myGenerals.find((g) => g.id === activeSquad.commanderPgId) ?? null;
  }, [activeSquad, myGenerals]);

  const requiredDispatchStamina = useMemo(
    () =>
      activeRoutePlan?.staminaCost ??
      calculateLoopStaminaCost({ distanceTiles: Math.max(1, marchDistance), includeBattle: true }),
    [activeRoutePlan?.staminaCost, marchDistance]
  );

  const isStaminaShort = Boolean(
    activeCommanderPg && activeCommanderPg.stamina < requiredDispatchStamina
  );

  const supplyLine = useMemo(
    () =>
      evaluateSupplyLinePenalty({
        targetQ: tile.q,
        targetR: tile.r,
        myPlayer,
        allTiles,
        squadTroops: activeSquad?.troopsCount ?? 1000,
      }),
    [tile.q, tile.r, myPlayer, allTiles, activeSquad?.troopsCount]
  );

  const arrivalTimeLabel = activeRoutePlan
    ? new Date(activeRoutePlan.arrivalAtIso).toLocaleTimeString("ko-KR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
    : null;

  const isMyHome = Boolean(
    myPlayer &&
      ((myPlayer.homeQ === tile.q && myPlayer.homeR === tile.r) ||
        occupyingHomeOwner?.id === myPlayer.id)
  );
  const isEnemyHomeCluster = Boolean(
    occupyingHomeOwner && myPlayer && occupyingHomeOwner.id !== myPlayer.id
  );
  const isMyTile = Boolean(isMyHome || (myPlayer && tile.ownerPlayerId === myPlayer.id));
  const castleEligibility = useMemo(() => {
    if (!myPlayer || !isMyTile || isMyHome || allTiles.length === 0) return null;
    const tilesByKey = new Map(allTiles.map((t) => [`${t.q},${t.r}`, t]));
    return evaluateMainCastleEligibility({
      centerQ: tile.q,
      centerR: tile.r,
      playerId: myPlayer.id,
      tilesByKey,
      cities: city ? [city] : [],
    });
  }, [myPlayer, isMyTile, isMyHome, allTiles, tile.q, tile.r, city]);
  const territoryStyle = getTerritoryStyle({
    ownerPlayerId: occupyingHomeOwner?.id ?? tile.ownerPlayerId,
    ownerAllianceId: occupyingHomeOwner?.allianceId ?? tile.ownerAllianceId ?? owner?.allianceId,
    ownerFactionType: occupyingHomeOwner?.factionType ?? owner?.factionType,
    ownerAiTier: occupyingHomeOwner?.aiTier ?? owner?.aiTier,
    myPlayerId: myPlayer?.id,
    myAllianceId: myPlayer?.allianceId,
  });
  const isAllyTile = territoryStyle.relation === "ALLY";
  const effectiveTargetQ = occupyingHomeOwner ? occupyingHomeOwner.homeQ : tile.q;
  const effectiveTargetR = occupyingHomeOwner ? occupyingHomeOwner.homeR : tile.r;

  return (
    <div className="slg-frame pointer-events-auto w-full max-w-md rounded-[3px] border border-[#BDA06E]/55 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-sm font-bold text-[#F0D395]">
              {city
                ? `${city.name} (${city.regionName})`
                : occupyingHomeOwner
                  ? `${occupyingHomeOwner.nickname} 주성 · Lv.${occupyingHomeOwner.buildings.hall ?? 1} (7타일 본성)`
                  : `${TERRAIN_KR[tile.terrain] ?? tile.terrain} Lv.${tile.resourceLevel}`}
            </h3>
            <span className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-bold ${territoryStyle.badgeClass}`}>
              {occupyingHomeOwner ? (isMyHome ? "내 주성 7타일" : "군주 주성 7타일") : territoryStyle.label}
            </span>
            <span className="rounded-[2px] bg-[#222B36] px-1.5 py-0.5 font-mono text-[10px] text-[#C4D0DC]">
              ({effectiveTargetQ}, {effectiveTargetR})
            </span>
            {tile.isRoad && <span className="rounded-[2px] border border-[#F0D395]/65 bg-[#312816] px-1.5 py-0.5 text-[10px] font-bold text-[#FDE68A]">도로</span>}
            {tile.buildingType === "FORT" && <span className="rounded-[2px] border border-amber-400/50 bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">전진 막사</span>}
            {tile.buildingType === "WATCHTOWER" && <span className="rounded-[2px] border border-amber-400/50 bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">화살탑</span>}
            {tile.buildingType === "BARRICADE" && <span className="rounded-[2px] border border-indigo-400/50 bg-indigo-950/60 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">거마책</span>}
            {tile.buildingType === "TUNTIAN" && <span className="rounded-[2px] border border-emerald-400/50 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">둔전 활성</span>}
          </div>
          <p className="mt-0.5 text-xs text-[#AEB9C6]">
            {occupyingHomeOwner
              ? `군주: ${occupyingHomeOwner.nickname} · 본성 수비 예비병 ${occupyingHomeOwner.reserveTroops.toLocaleString()}명 · 군왕전 Lv.${occupyingHomeOwner.buildings.hall ?? 1}`
              : `소유: ${owner ? owner.nickname : "무주지 (중립)"} · 수비 병력 ${effectiveDefenderPower.toLocaleString()}`}
          </p>
        </div>
        <div className="flex items-center gap-0.5">
          {myPlayer && onToggleBookmark && (
            <TileBookmarkButton
              q={tile.q}
              r={tile.r}
              defaultLabel={city ? city.name : `${TERRAIN_KR[tile.terrain] ?? tile.terrain} Lv.${tile.resourceLevel}`}
              defaultKind={city ? "RALLY" : isMyTile ? "ALLY" : owner ? "ENEMY" : "RESOURCE"}
              bookmarks={myPlayer.bookmarks ?? []}
              isPending={isPending}
              onToggleBookmark={onToggleBookmark}
            />
          )}
          <button type="button" onClick={onClose} className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      {myPlayer && !isMyTile && !isAllyTile && tile.terrain !== "MOUNTAIN" && tile.terrain !== "RIVER" && onScoutTile && (
        <TileScoutCard tile={tile} scoutEntry={myPlayer.scoutedTiles?.[`${tile.q},${tile.r}`]} isPending={isPending} onScoutTile={onScoutTile} />
      )}

      {/* 현재 타일 현지 주둔 부대 고속 귀환 배너 */}
      {garrisonedHere.length > 0 && onRecallSquad && (
        <div className="mt-3 space-y-1.5 rounded-[2px] border border-emerald-400/50 bg-emerald-950/35 p-2.5">
          {garrisonedHere.map((sq) => (
            <div key={sq.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-emerald-200">
                [현지 주둔] {sq.name} · {sq.troopsCount.toLocaleString()}명
              </span>
              <div className="flex items-center gap-1.5">
                {onFieldSupply && sq.troopsCount < sq.maxTroops && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => onFieldSupply(sq.id)}
                    className="rounded-[2px] border border-emerald-400/60 bg-emerald-950/70 px-2 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900/70 disabled:opacity-45"
                  >
                    현지 보급 (식400)
                  </button>
                )}
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => { soundEngine.playClick(); onRecallSquad(sq.id); }}
                  className="tactics-btn-gold flex items-center gap-1 rounded-[2px] px-2.5 py-1 text-[11px] font-bold disabled:opacity-45"
                >
                  <RotateCcw className="h-3 w-3" />
                  2x 귀환
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 적 주둔 방어선(다부대 스택) 카드 — 연참 돌파 & 집으로 보내기! */}
      {enemyGarrisonStack && (
        <div className="mt-3 space-y-2 rounded-[2px] border border-orange-400/65 bg-gradient-to-b from-[#2B1310] to-[#171820] p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1 font-black text-orange-200">
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              {enemyGarrisonStack.label}
            </span>
            <span className="font-mono text-[10.5px] font-bold text-amber-200">
              {enemyGarrisonStack.units.filter((u) => u.status === "GARRISONED" && u.currentTroops > 0).length}부대 주둔 · 총{" "}
              {enemyGarrisonStack.units
                .reduce((acc, u) => acc + (u.status === "GARRISONED" ? u.currentTroops : 0), 0)
                .toLocaleString()}
              명
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {enemyGarrisonStack.units.map((u, idx) => {
              const alive = u.status === "GARRISONED" && u.currentTroops > 0;
              return (
                <span
                  key={u.id}
                  className={`rounded-[2px] border px-1.5 py-0.5 text-[9.5px] font-bold ${
                    alive
                      ? "border-rose-400/60 bg-rose-950/75 text-rose-100"
                      : "border-emerald-400/40 bg-emerald-950/50 text-emerald-300/80 line-through"
                  }`}
                >
                  {idx + 1}.{u.commanderName} {alive ? `(${u.currentTroops.toLocaleString()})` : "귀환"}
                </span>
              );
            })}
          </div>
          {onBreakthroughStack && activeSquad && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                soundEngine.playWarDrum();
                onBreakthroughStack(activeSquad.id, tile.q, tile.r);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-[2px] border border-amber-300/80 bg-gradient-to-r from-[#B83227] via-[#D94A1E] to-[#B83227] px-3 py-2 text-xs font-black text-white shadow-lg transition hover:brightness-115 disabled:opacity-45"
            >
              <Flame className="h-4 w-4 text-amber-200" />
              🔥 주둔 방어선 돌격! (연참 · 집으로 보내기)
            </button>
          )}
        </div>
      )}

      {/* 중원 월드 보스 카드 */}
      {boss && (
        <TileBossCard
          boss={boss}
          tile={tile}
          myPlayer={myPlayer}
          activeSquad={activeSquad}
          isPending={isPending}
          onAttackBoss={onAttackBoss}
          onCreateRally={onCreateRally}
        />
      )}

      {/* 아군 동맹 영토 안내 (공격·정찰 오조작 방지 + 연지 공유 안내) */}
      {isAllyTile && (
        <div className="mt-3 rounded-[2px] border border-emerald-400/50 bg-emerald-950/35 px-3 py-2 text-xs text-emerald-200">
          같은 동맹 영토입니다. 동맹원 영토와 연지가 공유되어 인접한 적·중립 타일로 바로 확장 출진할 수 있습니다.
        </div>
      )}

      {/* #14 공유 도로 건설 프로젝트 카드 (여러 플레이어 공병 기여 합산 → 완성 시 모두 공용 도로 사용!) */}
      {myPlayer && !tile.isRoad && !city && tile.terrain !== "MOUNTAIN" && tile.terrain !== "RIVER" && onContributeRoad && (
        <div className="mt-3 rounded-[2px] border border-sky-400/45 bg-sky-950/35 p-2.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-sky-200">🛣️ 공유 도로 건설</span>
            <span className="font-mono text-sky-100">
              {roadProject?.currentPoints ?? 0} / {roadProject?.requiredPoints ?? 100} pt
              {roadProject ? ` (${Object.keys(roadProject.contributors).length}명 참여)` : ""}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-sky-400 transition-all"
              style={{
                width: `${Math.min(100, Math.round(((roadProject?.currentPoints ?? 0) / Math.max(1, roadProject?.requiredPoints ?? 100)) * 100))}%`,
              }}
            />
          </div>
          <p className="mt-1 font-mono text-[9.5px] text-sky-200/90">
            1칸 비용: 목재 {SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.wood.toLocaleString()} · 석재{" "}
            {SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.stone.toLocaleString()} · 철광{" "}
            {SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.iron.toLocaleString()}
          </p>
          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              soundEngine.playClick();
              onContributeRoad(tile.q, tile.r);
            }}
            className="mt-2 w-full rounded-[2px] border border-sky-400/60 bg-sky-900/65 px-2.5 py-1.5 text-[11px] font-bold text-sky-100 hover:bg-sky-800/75 disabled:opacity-45"
          >
            공성 도로 건설 (목900·석1,250·철250 · 공병 ×1.5)
          </button>
        </div>
      )}

      {/* #15 공유 공성 충차 운송·호위 기여 카드 (성벽 체력 · 충차 진행도 · 1틱 준비 상태 모두 공유!) */}
      {myPlayer && city && onContributeCityConvoy && (
        <div className="mt-3 rounded-[2px] border border-amber-400/55 bg-amber-950/35 p-2.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-amber-200">🪵 공유 공성 · 충차 호위</span>
            <span className="font-mono text-amber-100">
              {city.convoyProgress ?? 0} / {city.convoyTarget ?? 100} ({city.oneTickReady ? "1틱 공방 준비 완료" : "호위 진행 중"})
            </span>
          </div>
          <p className="mt-1 text-[10px] text-slate-300">
            성벽 체력 {city.currentDurability.toLocaleString()}/{city.maxDurability.toLocaleString()} · 기부 확정은 시즌 종료 정산에서만 실행
          </p>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-amber-400 transition-all"
              style={{
                width: `${Math.min(100, Math.round(((city.convoyProgress ?? 0) / Math.max(1, city.convoyTarget ?? 100)) * 100))}%`,
              }}
            />
          </div>
          <p className="mt-1 font-mono text-[9.5px] text-amber-200/90">
            호위 보급 비용: 식량 {SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.food.toLocaleString()} · 목재{" "}
            {SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.wood.toLocaleString()} · 철광{" "}
            {SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.iron.toLocaleString()}
          </p>
          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              soundEngine.playWarDrum();
              onContributeCityConvoy(city.id);
            }}
            className="mt-2 w-full rounded-[2px] border border-amber-400/65 bg-amber-900/65 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-amber-800/75 disabled:opacity-45"
          >
            충차 운송·호위 보급 (식6,000·목400·철1,200 · +35pt)
          </button>
        </div>
      )}

      {/* 내 주성 7타일 영지 클릭 시 내정·수비군·부대 바로가기 (일반 농장/포기 버튼 차단!) */}
      {isMyHome && myPlayer && (onOpenMyCastle || onOpenMySquad) && (
        <div className="mt-3 space-y-2 border-t border-[#4A5B6E]/45 pt-3">
          <div className="flex items-center justify-between rounded-[2px] border border-[#BDA06E]/40 bg-[#141B24] px-3 py-2 text-[11px]">
            <span className="font-bold text-[#F0D395]">🛡️ 주성 7타일 수비 현황</span>
            <span className="font-mono text-[#D8E2EC]">
              예비병 {myPlayer.reserveTroops.toLocaleString()}명 · 대기 부대 {mySquads.filter((s) => s.status === "IDLE").length}개
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {onOpenMyCastle && (
              <button
                type="button"
                onClick={() => { soundEngine.playClick(); onOpenMyCastle(); }}
                className="tactics-btn-gold flex items-center justify-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold"
              >
                <Castle className="h-3.5 w-3.5" />
                본성 내정 · 징병
              </button>
            )}
            {onOpenMySquad && (
              <button
                type="button"
                onClick={() => { soundEngine.playClick(); onOpenMySquad(); }}
                className="flex items-center justify-center gap-1.5 rounded-[2px] border border-sky-400/60 bg-sky-950/65 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-900/70"
              >
                <Swords className="h-3.5 w-3.5" />
                부대 편성 · 출진
              </button>
            )}
          </div>
        </div>
      )}

      {/* 적/중립 타일 및 적/AI 주성 7타일 출진 */}
      {myPlayer && (isEnemyHomeCluster || (tile.terrain !== "MOUNTAIN" && tile.terrain !== "RIVER")) && !isMyTile && !isAllyTile && (
        <div className="mt-3 space-y-2 border-t border-[#4A5B6E]/45 pt-3">
          {dispatchableSquads.length > 0 ? (
            <>
              <select
                value={activeSquad?.id ?? ""}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedSquadId(nextId);
                  setAutoReturnOverride(null);
                }}
                className="w-full rounded-[2px] border border-[#536478] bg-[#141A22] px-3 py-2 text-xs text-white"
              >
                {dispatchableSquads.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.status === "GARRISONED" ? "[주둔] " : ""}
                    {s.name} ({TROOP_LABELS[s.troopType]} · {FORMATION_SPECS[s.formation ?? "BALANCED"].name} · {s.troopsCount.toLocaleString()}명)
                  </option>
                ))}
              </select>

              {scout && (
                <div className="space-y-1.5 rounded-[2px] border border-[#4A5B6E]/60 bg-[#141A22]/90 p-2.5 text-xs">
                  {/* 19차 #6: 승률 라벨 + 퍼센트 + 판정 구간(압승/우세/호각/열세) 함께 표시 */}
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 font-bold text-[#C4D0DC]">
                      <Compass className="h-3.5 w-3.5 text-[#DFC186]" />
                      승률 예측 · 판정 구간
                    </span>
                    <span
                      className={`font-black ${
                        scout.verdict === "OVERWHELMING"
                          ? "text-emerald-300"
                          : scout.verdict === "FAVORABLE"
                            ? "text-sky-300"
                            : scout.verdict === "EVEN"
                              ? "text-amber-300"
                              : "text-red-400"
                      }`}
                    >
                      승률 {scout.winRatePercent}% · {scout.verdictTierLabel} ({scout.label})
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden bg-[#222B36]">
                    <div
                      className={`h-full ${
                        scout.verdict === "OVERWHELMING"
                          ? "bg-emerald-400"
                          : scout.verdict === "FAVORABLE"
                            ? "bg-sky-400"
                            : scout.verdict === "EVEN"
                              ? "bg-amber-400"
                              : "bg-red-500"
                      }`}
                      style={{ width: `${scout.winRatePercent}%` }}
                    />
                  </div>
                  {/* 19차 #7 · #9 · #10: 아군 전력 분해 · 상성 배율 이유 및 적용 전후 · 수비 측 전력 분해 */}
                  <div className="space-y-0.5 rounded bg-[#0E131B] px-2 py-1.5 font-mono text-[9.5px] leading-relaxed text-[#C8D4E0]">
                    <p>
                      <span className="text-sky-300">아군</span> 기본전력{" "}
                      <strong className="text-white">{scout.powerBeforeCounter.toLocaleString()}</strong>{" "}
                      (병력 {scout.breakdown.troopsPower.toLocaleString()} + 무장{" "}
                      {scout.breakdown.generalBonus >= 0 ? "+" : ""}
                      {scout.breakdown.generalBonus.toLocaleString()} + 전법/진형{" "}
                      {scout.breakdown.tacticSynergyBonus >= 0 ? "+" : ""}
                      {scout.breakdown.tacticSynergyBonus.toLocaleString()})
                    </p>
                    <p className="text-amber-200">
                      상성: {scout.counterReason} · 적용 전{" "}
                      <strong>{scout.powerBeforeCounter.toLocaleString()}</strong> → 적용 후{" "}
                      <strong>{scout.powerAfterCounter.toLocaleString()}</strong>
                      {scout.moraleMultiplier < 1
                        ? ` → 사기(×${scout.moraleMultiplier.toFixed(2)}) 적용 최종 ${scout.effectiveAttackPower.toLocaleString()}`
                        : ` (최종 ${scout.effectiveAttackPower.toLocaleString()})`}
                    </p>
                    <p>
                      <span className="text-rose-300">수비</span> 총전력{" "}
                      <strong className="text-white">{scout.defenderBreakdown.totalPower.toLocaleString()}</strong>{" "}
                      = 병력 {scout.defenderBreakdown.baseTroops.toLocaleString()} + 시설(
                      {scout.defenderBreakdown.facilityLabel}) +
                      {scout.defenderBreakdown.facilityBonus.toLocaleString()} + 지형/수비장 +
                      {scout.defenderBreakdown.terrainGeneralBonus.toLocaleString()}
                    </p>
                  </div>
                  {scout.activeSynergies.length > 0 && (
                    <p className="text-[10px] text-[#F0D395]">
                      발동 인연: {scout.activeSynergies.map((s) => s.title).join(" · ")}
                    </p>
                  )}
                </div>
              )}

              {/* 19차 #11: 출진 전 예상 사기(Morale) 수치 의미와 전투 영향 한 줄 설명 (실제 정산 동일 적용) */}
              <div className="space-y-0.5 rounded-[2px] border border-[#4A5B6E]/60 bg-[#141A22]/90 px-2.5 py-1.5 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="flex items-center gap-1.5 font-semibold text-[#C8D4E0]">
                    <Flag className="h-3.5 w-3.5 text-[#DFC186]" />
                    <span>
                      예상 사기 <strong className="font-mono text-[#FFF7E2]">{expectedMorale}%</strong>
                    </span>
                    <span className="font-mono text-[10px] text-[#9EB0C4]">
                      ({dispatchOrigin?.isGarrisoned ? "주둔지 " : ""}거리 {marchDistance}칸 · ×{moraleMultiplier.toFixed(2)})
                    </span>
                  </span>
                  <span
                    className={`rounded-[2px] border px-2 py-0.5 text-[10px] font-bold ${
                      expectedMorale >= 100
                        ? "border-emerald-400/55 bg-emerald-950/65 text-emerald-200"
                        : expectedMorale < 85
                          ? "border-orange-400/55 bg-orange-950/65 text-orange-200"
                          : "border-[#DFC186]/55 bg-[#2B251A] text-[#F0D395]"
                    }`}
                  >
                    {expectedMorale >= 100
                      ? "사기 100% (페널티 없음)"
                      : expectedMorale < 85
                        ? "원거리 사기 저하 · 전진 막사 권장"
                        : `행군 사기 ${expectedMorale}%`}
                  </span>
                </div>
                {/* #8 · #11 · #12: 체력 판정 기준 · 병목 vs 우회 시간차 · 막사 보급선 거리별 사기/손실 영향 */}
                <div className="mt-1.5 space-y-1 border-t border-slate-700/70 pt-1.5 font-mono text-[10px] text-slate-200">
                  {activeCommanderPg && (
                    <p className={activeCommanderPg.stamina >= requiredDispatchStamina ? "text-emerald-200" : "text-rose-300"}>
                      ⚡ 체력 판정: 현재 {activeCommanderPg.stamina}/100 · 필요 {requiredDispatchStamina} (현재 ≥ 필요면 출진 · 별도 최소 컷 없음)
                    </p>
                  )}
                  {chokepointComparison && (
                    <p className="text-sky-200">
                      🏔️ 지형 경로: {chokepointComparison.summaryLabel}
                    </p>
                  )}
                  <p className={supplyLine.extraLossPct > 0 ? "text-amber-200" : "text-emerald-300"}>
                    🏕️ 보급선: {supplyLine.nearestBaseLabel}에서 {supplyLine.nearestBaseDistance}칸 · {supplyLine.tierLabel}
                    {supplyLine.extraLossPct > 0
                      ? ` (사기 -${supplyLine.moralePenalty} · 예상 추가 손실 +${supplyLine.extraLossPct}% / +${supplyLine.estimatedExtraLossTroops}명)`
                      : " (사기 -0 · 추가 손실 +0%)"}
                  </p>
                </div>
                {scout && (
                  <p className="text-[9.5px] text-slate-300">
                    ※ {scout.moraleImpactSummary}
                  </p>
                )}
              </div>

              {/* C-13: 출진 전 예상 손실 · 예상 도착 시각 · 직행 vs 우회 선택지 */}
              {routePlans && activeRoutePlan && (
                <div className="space-y-1.5 rounded-[2px] border border-[#BDA06E]/45 bg-[#121822]/95 p-2 text-[10.5px]">
                  <div className="grid grid-cols-2 gap-1.5">
                    {([routePlans.direct, routePlans.detour] as const).map((plan) => {
                      const active = routeMode === plan.mode;
                      return (
                        <button
                          key={plan.mode}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setRouteMode(plan.mode);
                          }}
                          className={`rounded-[2px] border px-2 py-1.5 text-left transition ${
                            active
                              ? "border-[#FACC15] bg-amber-950/55 text-[#FEF08A]"
                              : "border-slate-700 bg-slate-900/75 text-slate-300 hover:border-slate-500"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 font-black">
                            <span className="whitespace-normal break-keep">{plan.label}</span>
                            <span className="shrink-0 font-mono text-[10px]">
                              {formatMarchSecondsLabel(plan.marchSeconds)}
                            </span>
                          </div>
                          <p className="mt-0.5 whitespace-normal break-keep text-[9.5px] leading-snug opacity-90">
                            예상 손실 {plan.expectedLossMin}~{plan.expectedLossMax}명 ({plan.expectedLossPctLabel}) · 체력 -{plan.staminaCost}
                          </p>
                          {/* 19차 #5: 실제 타일 수와 구간별 시간 분해 표시 (예: 직행 5칸×8초=40초 / 도로 7칸×5초=35초) */}
                          <p className="mt-0.5 whitespace-normal break-keep font-mono text-[9px] leading-snug text-slate-300/95">
                            {plan.summary}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-300">
                    <span>
                      예상 손실({city ? city.name : `${TERRAIN_KR[tile.terrain] ?? tile.terrain} Lv.${tile.resourceLevel}`} 기준):{" "}
                      <strong className="font-mono text-rose-300">
                        {activeRoutePlan.expectedLossMin}~{activeRoutePlan.expectedLossMax}명 ({activeRoutePlan.expectedLossPctLabel})
                      </strong>
                    </span>
                    <span>
                      도착 시각: <strong className="font-mono text-sky-300">{arrivalTimeLabel}</strong>
                    </span>
                  </div>
                </div>
              )}

              {/* 점령 후 자동 귀환 / 현지 주둔 체크박스 */}
              <label className="flex cursor-pointer items-center gap-2 rounded-[2px] border border-[#435263]/70 bg-[#151C24] px-2.5 py-1.5 text-[11px] text-[#E4ECF4] hover:border-[#BDA06E]/65">
                <input
                  type="checkbox"
                  checked={autoReturn}
                  onChange={(e) => {
                    if (!activeSquad) return;
                    soundEngine.playClick();
                    setAutoReturnOverride({ squadId: activeSquad.id, value: e.target.checked });
                  }}
                  className="h-3.5 w-3.5 accent-[#DFC186]"
                />
                <span>점령 후 자동 귀환 (끄면 현지 주둔 · 연쇄 개척)</span>
              </label>

              <TileRoadAndReplaceNotice roadStepCount={roadStepCount} autoReplaceVictim={autoReplaceVictim} />

              <button
                type="button"
                disabled={isPending || !activeSquad}
                onClick={() => {
                  if (!activeSquad) return;
                  const chosenLabel = activeRoutePlan?.label ?? (routeMode === "FLANK_DETOUR" ? "도로 우회" : "직행");
                  const chosenDist = activeRoutePlan?.distanceTiles ?? Math.max(1, marchDistance);
                  if (isStaminaShort && activeCommanderPg) {
                    const msg = `[${chosenLabel}] ${activeCommanderPg.general.name}의 체력이 부족합니다 (선택 경로 필요 ${requiredDispatchStamina} · 현재 ${activeCommanderPg.stamina}/100). 막사 회복(분당 +30) 또는 정비 후 출진하세요.`;
                    if (onStaminaShortToast) {
                      onStaminaShortToast(msg);
                      return;
                    }
                  }
                  onDispatchMarch(
                    activeSquad.id,
                    effectiveTargetQ,
                    effectiveTargetR,
                    autoReturn,
                    routeMode === "FLANK_DETOUR" || Boolean(tile.isRoad || roadStepCount > 0),
                    {
                      distanceTiles: chosenDist,
                      routeLabel: chosenLabel,
                      requiredStamina: requiredDispatchStamina,
                    }
                  );
                }}
                className={`flex w-full items-center justify-center gap-2 rounded-[2px] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50 ${
                  isStaminaShort
                    ? "border border-rose-400/70 bg-rose-950/85 text-rose-100 hover:bg-rose-900/90"
                    : "bg-[#A3362C] hover:bg-[#BE3E32]"
                }`}
              >
                <Swords className="h-4 w-4" />
                {isStaminaShort && activeCommanderPg
                  ? `⚡ 체력 부족 (${activeCommanderPg.stamina}/${requiredDispatchStamina}) — 클릭 시 회복 안내`
                  : (
                    <>
                      {city
                        ? "기부 성채 공성 출진"
                        : isEnemyHomeCluster
                          ? `${occupyingHomeOwner?.nickname ?? "적"} 주성 공성 출진`
                          : roadStepCount > 0
                            ? `도로 ${roadStepCount}칸 자동 연결 + 개척 출진`
                            : dispatchOrigin?.isGarrisoned
                              ? "주둔지 연쇄 개척 출진"
                              : "인접 영토 개척 출진"}
                      {activeRoutePlan
                        ? ` (${activeRoutePlan.distanceTiles}칸 · ${formatMarchSecondsLabel(activeRoutePlan.marchSeconds)} · 체력 -${activeRoutePlan.staminaCost})`
                        : estSeconds !== null
                          ? ` (${formatMarchSecondsLabel(estSeconds)})`
                          : ""}
                    </>
                  )}
              </button>

              {/* E-12 ~ E-17: 부대 지령대열 편성 (최대 3개 · 초안 유지 · 1번 삭제 불가 · 실행 중 편집 불가) */}
              {activeSquad && onAppendQueueDraft && onRemoveQueueDraft && onStartCommandQueue && (() => {
                const runningQ = commandQueues?.[activeSquad.id];
                const draft = commandQueueDrafts?.[activeSquad.id] ?? [];
                const isRunning = runningQ?.status === "RUNNING";
                const lastInDraft = draft[draft.length - 1];
                const draftClosedByTerminal = Boolean(
                  lastInDraft && isTerminalQueueCommand(lastInDraft.type)
                );
                const queueFull = draft.length >= MAX_COMMAND_QUEUE_LENGTH;
                const tileLabel = city
                  ? `${city.name} (${effectiveTargetQ},${effectiveTargetR})`
                  : `${TERRAIN_KR[tile.terrain] ?? tile.terrain} (${effectiveTargetQ},${effectiveTargetR})`;

                return (
                  <div className="space-y-1.5 rounded-[2px] border border-sky-400/45 bg-[#101824] p-2 text-[10.5px]">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-black text-sky-200">
                        🧭 지령대열 ({draft.length}/{MAX_COMMAND_QUEUE_LENGTH} · 초안 유지)
                      </span>
                      <span className="text-[9.5px] text-slate-400">
                        {isRunning ? "실행 중 · 편집 불가" : "1번 삭제 불가 · 종결명령은 마지막만"}
                      </span>
                    </div>

                    {isRunning && runningQ ? (
                      <div className="space-y-1 rounded border border-amber-400/45 bg-amber-950/35 px-2 py-1.5 text-[10px] text-amber-100">
                        <p className="font-bold">
                          실행 중 ({runningQ.currentIndex + 1}/{runningQ.commands.length}) — 편집 불가 · 다른 단독 명령 시 중단
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {runningQ.commands.map((c, idx) => (
                            <span
                              key={c.id}
                              className={`rounded px-1.5 py-px font-mono text-[9.5px] ${
                                idx === runningQ.currentIndex
                                  ? "bg-amber-400 font-black text-ink-950"
                                  : "bg-slate-800 text-slate-300"
                              }`}
                            >
                              {idx + 1}.{SQUAD_QUEUE_COMMAND_SPECS[c.type].label}({c.targetQ},{c.targetR})
                            </span>
                          ))}
                        </div>
                        {onAbortCommandQueue && (
                          <button
                            type="button"
                            onClick={() => onAbortCommandQueue(activeSquad.id)}
                            className="rounded border border-rose-400/60 bg-rose-950/60 px-2 py-0.5 text-[9.5px] font-bold text-rose-200 hover:bg-rose-900/70"
                          >
                            대열 예약 중단
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-1">
                          {(["MOVE", "OCCUPY", "GARRISON", "SIEGE", "MINE", "MOBILIZE"] as const).map(
                            (ct) => (
                              <button
                                key={ct}
                                type="button"
                                onClick={() => setQueueCmdType(ct)}
                                title={SQUAD_QUEUE_COMMAND_SPECS[ct].hint}
                                className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${
                                  queueCmdType === ct
                                    ? "border-sky-300 bg-sky-900/70 text-white"
                                    : "border-slate-700 bg-slate-900 text-slate-300"
                                }`}
                              >
                                {SQUAD_QUEUE_COMMAND_SPECS[ct].label}
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            disabled={queueFull || draftClosedByTerminal}
                            onClick={() =>
                              onAppendQueueDraft(activeSquad.id, {
                                type: queueCmdType,
                                targetQ: effectiveTargetQ,
                                targetR: effectiveTargetR,
                                targetLabel: tileLabel,
                                onRoad: Boolean(tile.isRoad || roadStepCount > 0),
                              })
                            }
                            className="ml-auto rounded border border-sky-400/70 bg-sky-700/80 px-2 py-0.5 text-[10px] font-black text-white hover:bg-sky-600 disabled:opacity-40"
                          >
                            + 이 타일 대열 추가
                          </button>
                        </div>
                        {draft.length > 0 && (() => {
                          const qOriginQ = dispatchOrigin?.q ?? myPlayer.homeQ;
                          const qOriginR = dispatchOrigin?.r ?? myPlayer.homeR;
                          const planPreview = estimateCommandQueuePlan({
                            originQ: qOriginQ,
                            originR: qOriginR,
                            commands: draft,
                            speedMultiplier: Math.max(1, season.speedMultiplier ?? 1),
                          });
                          return (
                            <div className="space-y-1">
                              {planPreview.steps.map((st, idx) => (
                                <div
                                  key={st.command.id}
                                  className="flex items-center justify-between gap-1 rounded border border-slate-700/80 bg-slate-900/80 px-2 py-1 text-[10px]"
                                >
                                  <span className="font-mono text-slate-200">
                                    {idx + 1}. [{SQUAD_QUEUE_COMMAND_SPECS[st.command.type].label}]{" "}
                                    {st.command.targetLabel}{" "}
                                    <span className="text-sky-300">
                                      ({st.distanceTiles}칸·{formatMarchSecondsLabel(st.durationSec)}·체력-{st.staminaCost})
                                    </span>
                                  </span>
                                  {idx === 0 ? (
                                    <span className="shrink-0 text-[9px] text-slate-400">1번 삭제불가</span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => onRemoveQueueDraft(activeSquad.id, idx)}
                                      className="shrink-0 rounded border border-rose-400/50 px-1.5 py-px text-[9px] text-rose-300 hover:bg-rose-950/60"
                                    >
                                      삭제
                                    </button>
                                  )}
                                </div>
                              ))}
                              <p className="font-mono text-[9.5px] text-amber-200">
                                총 예상 소요 {formatMarchSecondsLabel(planPreview.totalDurationSec)} · 총 예상 체력 소모{" "}
                                <strong>-{planPreview.totalStaminaCost}</strong> (실제 단계별 차감 합계와 동일 · 중복 예약 차단)
                              </p>
                              <button
                                type="button"
                                onClick={() => onStartCommandQueue(activeSquad.id)}
                                className="tactics-btn-gold w-full rounded py-1.5 text-[11px] font-black"
                              >
                                🧭 지령대열 {draft.length}단계 순차 실행 (총 체력 -{planPreview.totalStaminaCost})
                              </button>
                            </div>
                          );
                        })()}
                      </>
                    )}
                  </div>
                );
              })()}

              {city && myPlayer.allianceId && onCreateRally && activeSquad && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    onCreateRally({
                      squadId: activeSquad.id,
                      targetQ: tile.q,
                      targetR: tile.r,
                      targetName: city.name,
                      targetCityId: city.id,
                    })
                  }
                  className="tactics-btn-gold flex w-full items-center justify-center gap-1.5 rounded-[2px] px-4 py-2 text-xs font-bold disabled:opacity-45"
                >
                  <Flag className="h-3.5 w-3.5" />
                  연맹 공성 집결 소집 (+15% 합동 공격)
                </button>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2 rounded-[2px] bg-[#141A22] p-2.5 text-xs text-amber-300">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              출진 가능한 대기·주둔 부대가 없습니다. [군영]에서 병력을 배치해 주세요.
            </div>
          )}
        </div>
      )}

      {/* 내 점령 영토 4대 정통 전술 명령 */}
      {isMyTile && !tile.cityId && !isMyHome && (
        <div className="mt-3 space-y-2.5 border-t border-[#4A5B6E]/45 pt-3">
          {dispatchableSquads.length > 0 && (
            <select
              value={activeSquad?.id ?? ""}
              onChange={(e) => setSelectedSquadId(e.target.value)}
              className="w-full rounded-[2px] border border-[#536478] bg-[#141A22] px-2.5 py-1.5 text-xs text-white"
            >
              {dispatchableSquads.map((s) => (
                <option key={s.id} value={s.id}>
                  소탕 부대: {s.status === "GARRISONED" ? "[주둔] " : ""}{s.name} ({s.troopsCount.toLocaleString()}명)
                </option>
              ))}
            </select>
          )}

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={isPending || !activeSquad}
              onClick={() =>
                activeSquad &&
                onTileAction({ q: tile.q, r: tile.r, action: "SWEEP", squadId: activeSquad.id })
              }
              className="flex flex-col items-center gap-1 rounded-[2px] border border-[#DFC186]/55 bg-[#2A2418] px-2 py-2 text-[11px] font-bold text-[#F0D395] hover:bg-[#383020] disabled:opacity-40"
            >
              <Swords className="h-4 w-4" />
              <span>소탕 (EXP)</span>
              <span className="text-[9px] font-normal text-[#C4D0DC]">전법점+{tile.resourceLevel * 15}</span>
            </button>

            <button
              type="button"
              disabled={isPending}
              onClick={() => onTileAction({ q: tile.q, r: tile.r, action: "TUNTIAN" })}
              className="flex flex-col items-center gap-1 rounded-[2px] border border-emerald-400/50 bg-emerald-950/50 px-2 py-2 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-40"
            >
              <Sprout className="h-4 w-4" />
              <span>둔전 수확</span>
              <span className="text-[9px] font-normal text-emerald-300/80">금화 40</span>
            </button>

            <button
              type="button"
              disabled={isPending || tile.buildingType === "FORT"}
              onClick={() => onTileAction({ q: tile.q, r: tile.r, action: "BUILD_FORT" })}
              className="flex flex-col items-center gap-1 rounded-[2px] border border-sky-400/50 bg-sky-950/50 px-2 py-2 text-[11px] font-bold text-sky-200 hover:bg-sky-900/50 disabled:opacity-40"
            >
              <Castle className="h-4 w-4" />
              <span>{tile.buildingType === "FORT" ? "막사 완공" : "전진 막사"}</span>
              <span className="text-[9px] font-normal text-sky-300/80">출진 1.65배</span>
            </button>
          </div>
          <FieldStructuresBar
            tile={tile}
            isPending={isPending}
            castleEligibility={castleEligibility}
            onBuildStructure={(action) => onTileAction({ q: tile.q, r: tile.r, action })}
            onRelocateCapital={onRelocateCapital}
          />

          {/* E-12 ~ E-17: 아군 영토에서도 이동·주둔·채굴·동원 지령대열 추가 지원 */}
          {activeSquad && onAppendQueueDraft && onStartCommandQueue && (
            <div className="flex flex-wrap items-center gap-1 rounded-[2px] border border-sky-400/40 bg-[#101824] px-2 py-1.5 text-[10px]">
              <span className="font-bold text-sky-200">🧭 대열 추가:</span>
              {(["MOVE", "GARRISON", "MINE", "MOBILIZE"] as const).map((ct) => (
                <button
                  key={ct}
                  type="button"
                  onClick={() =>
                    onAppendQueueDraft(activeSquad.id, {
                      type: ct,
                      targetQ: tile.q,
                      targetR: tile.r,
                      targetLabel: `${TERRAIN_KR[tile.terrain] ?? tile.terrain} (${tile.q},${tile.r})`,
                      onRoad: Boolean(tile.isRoad),
                    })
                  }
                  className="rounded border border-sky-400/50 bg-sky-950/60 px-1.5 py-0.5 font-bold text-sky-100 hover:bg-sky-800/70"
                >
                  +{SQUAD_QUEUE_COMMAND_SPECS[ct].label}
                </button>
              ))}
              {(commandQueueDrafts?.[activeSquad.id]?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => onStartCommandQueue(activeSquad.id)}
                  className="tactics-btn-gold ml-auto rounded px-2 py-0.5 font-black"
                >
                  실행({commandQueueDrafts?.[activeSquad.id]?.length})
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={isPending}
            onClick={() => onAbandonTile(tile.q, tile.r)}
            className="flex w-full items-center justify-center gap-1.5 rounded-[2px] border border-red-400/35 bg-red-950/35 px-3 py-1.5 text-[11px] font-semibold text-red-300 hover:bg-red-900/45 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            영토 포기 (상한 확보)
          </button>
        </div>
      )}
    </div>
  );
}
