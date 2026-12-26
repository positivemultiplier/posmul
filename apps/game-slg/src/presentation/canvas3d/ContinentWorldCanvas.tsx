"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AllianceRallyEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
  ScoutReportEntry,
  SquadEntity,
  TileCaptureProgressEntity,
  WorldFloatingTextEvent,
} from "@/domain/entities/game-models";
import type { TacticalStructureEntity } from "@/domain/services/battlefield-structures";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import type { AtmosphereMode, MapZoomTier } from "../canvas/HexMapCanvas";
import type { LiveClashBurstEvent } from "../canvas/live-battle-march-overlay";
import type { ZoomCommand } from "../components/MapControlWidget";
import { ContinentResourceSearchPopover } from "./ContinentResourceSearchPopover";
import {
  ContinentStrategicOverlay,
  type ProjectedGateOverlay,
  type ProjectedRallyOverlay,
} from "./ContinentStrategicOverlay";
import {
  buildMarchContinentRoute,
  continentToGameCoord,
  gameCoordToContinent,
  interpolateMarchAlongPath,
  smoothContinentPath,
} from "./continent-game-bridge";
import {
  cycleGraphicsQuality,
  GRAPHICS_QUALITY_STORAGE_KEY,
  type GraphicsQualityLevel,
} from "./pbr-detail-textures";
import {
  computeUnlockedZoneSummary,
  createS1CheongyeolGateStates,
  getSeason1BorderPoints,
  type SeasonGateState,
} from "./season-gate-unlock";
import {
  diamondClickToTile,
  renderDiamondWorldMap,
  type DiamondMapFilters,
} from "./diamond-world-map";
import {
  CONTINENT_LANDMARKS,
  getTileInfo,
  SEASON_BIOMES,
  type AllianceOwner,
  type SeasonBiomeId,
} from "./heightmap-generator";
import {
  buildHybridReservedTileSet,
  findNearestHybridResourceTile,
  sampleHybridResourceAtTile,
  type HybridFootprintAnchor,
  type HybridResourceKind,
} from "./hybrid-sprite-policy";
import {
  HYBRID_SUPPLY_RADIUS,
  type HybridTileSelectionMeta,
} from "./hybrid-tactical-policy";
import {
  ContinentBanditAndCutinOverlay,
  type ProjectedBanditOverlay,
} from "./ContinentBanditAndCutinOverlay";
import {
  buildGeneralSkillCutin,
  buildSurroundingBanditPatrols,
  resolveBanditRaidOutcome,
  sampleBanditPatrolPosition,
  type GeneralSkillCutin,
  type HybridBanditReward,
} from "./hybrid-bandit-patrol";
import {
  preloadHybridSprites,
  renderHybridSpriteLayer,
  type HybridGateInput,
  type HybridMarchRenderInput,
  type HybridOwnedTileInput,
  type HybridPlayerCastleInput,
  type HybridSiegeVolleyEffect,
} from "./hybrid-sprite-renderer";
import { deriveAiFormationTroops } from "./march-formation-layout";
import { Isometric25DEngine } from "./isometric-25d-engine";
import type { EngineTelemetry, ScreenLabelProjection } from "./webgl2-terrain-engine";

export interface BanditRaidRewardPayload {
  readonly banditName: string;
  readonly banditLevel: number;
  readonly q: number;
  readonly r: number;
  readonly victory: boolean;
  readonly estimatedLoss: number;
  readonly reward: HybridBanditReward | null;
}

export interface ContinentGarrisonInput {
  readonly id: string;
  readonly name: string;
  readonly q: number;
  readonly r: number;
  readonly troopsCount: number;
  readonly troopType?: TroopType;
  readonly commanderName?: string | null;
  readonly side?: "FRIENDLY" | "ENEMY";
  readonly stackCount?: number;
}

export interface ContinentWorldCanvasProps {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly mapSize?: number;
  readonly activeMarches: ReadonlyArray<MarchEntity>;
  readonly squadTroopById?: ReadonlyMap<string, TroopType>;
  readonly squadFormationTroopsById?: ReadonlyMap<string, ReadonlyArray<TroopType>>;
  readonly garrisonedSquads?: ReadonlyArray<ContinentGarrisonInput>;
  readonly mySquads?: ReadonlyArray<SquadEntity>;
  readonly activeRallies?: ReadonlyArray<AllianceRallyEntity>;
  readonly seasonGates?: ReadonlyArray<SeasonGateState>;
  readonly coreDurabilityPct?: number;
  readonly coreCapturedBySide?: "BLUE" | "RED" | null;
  readonly liveClashBursts?: ReadonlyArray<LiveClashBurstEvent>;
  readonly floatingTexts?: ReadonlyArray<WorldFloatingTextEvent>;
  readonly capturingTiles?: Readonly<Record<string, TileCaptureProgressEntity>>;
  readonly selectedTargetCoord?: { readonly q: number; readonly r: number } | null;
  readonly scoutedTiles?: Readonly<Record<string, ScoutReportEntry>>;
  readonly tacticalStructures?: ReadonlyArray<TacticalStructureEntity>;
  readonly builtSiegeGateDirs?: ReadonlyArray<string>;
  readonly declaredSiegeGateDirs?: ReadonlyArray<string>;
  readonly activeSiegeVolleys?: ReadonlyArray<HybridSiegeVolleyEffect>;
  readonly focusCoord?: { readonly q: number; readonly r: number; readonly nonce: number } | null;
  readonly atmosphere?: AtmosphereMode;
  readonly zoomCommand?: ZoomCommand | null;
  readonly biomeId?: SeasonBiomeId;
  readonly onSelectTile: (q: number, r: number, hybridMeta?: HybridTileSelectionMeta) => void;
  readonly onSelectTacticalStructure?: (structure: TacticalStructureEntity) => void;
  readonly onCameraCoordChange?: (q: number, r: number) => void;
  readonly onBanditRaidReward?: (payload: BanditRaidRewardPayload) => void;
  readonly onSiegeGate?: (gateId: string, damage: number) => void;
  readonly onDeclareGateRally?: (gate: SeasonGateState) => void;
  readonly onSelectRally?: (rally: AllianceRallyEntity) => void;
  readonly onOpenSeason3DayWar?: (tab: "TIMELINE" | "DONATION") => void;
  readonly onStrategicZoomChange?: (isStrategic: boolean) => void;
  readonly onZoomTierChange?: (tier: MapZoomTier, zoom: number) => void;
  readonly onFallbackTo2D?: () => void;
}


interface ProjectedGarrisonOverlay {
  readonly id: string;
  readonly q: number;
  readonly r: number;
  readonly label: string;
  readonly troopsCount: number;
  readonly troopSpriteUrl: string;
  readonly side: "FRIENDLY" | "ENEMY";
  readonly stackCount: number;
  readonly spriteSizePx: number;
  readonly x: number;
  readonly y: number;
}

interface ProjectedClashOverlay {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly label: string;
}

interface ProjectedFloatingTextOverlay {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  readonly opacity: number;
}

interface ProjectedCaptureOverlay {
  readonly tileKey: string;
  readonly x: number;
  readonly y: number;
  readonly commanderName: string;
  readonly squadName: string;
  readonly troopSpriteUrl: string;
  readonly spriteSizePx: number;
  readonly progressPct: number;
  readonly remainingSeconds: number;
}

interface ProjectedScoutOverlay {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly counterLabel: string;
}

const EMPTY_CAPTURING_TILES: Readonly<Record<string, TileCaptureProgressEntity>> = {};
const EMPTY_SCOUTED_TILES: Readonly<Record<string, ScoutReportEntry>> = {};
const EMPTY_TACTICAL_STRUCTURES: ReadonlyArray<TacticalStructureEntity> = [];

function resolveSquadSpriteUrl(troopType?: TroopType | null): string {
  if (troopType === "CAVALRY") return "/assets/hybrid-25d/squad-cavalry.png";
  if (troopType === "ARCHER") return "/assets/hybrid-25d/squad-archer.png";
  if (troopType === "SPEAR") return "/assets/hybrid-25d/squad-spear.png";
  if (troopType === "SHIELD") return "/assets/hybrid-25d/squad-shield.png";
  if (troopType === "SIEGE") return "/assets/hybrid-25d/squad-siege.png";
  return "/assets/hybrid-25d/squad-infantry.png";
}

const DEFAULT_DIAMOND_FILTERS: DiamondMapFilters = {
  showCapitals: true,
  showGates: true,
  showBridges: true,
  showAllianceColor: true,
  showRoads: true,
};

const OWNER_DOT: Record<AllianceOwner, string> = {
  0: "bg-stone-400",
  1: "bg-amber-400",
  2: "bg-violet-400",
  3: "bg-sky-400",
};

function zoomDistToTier(dist: number): { readonly tier: MapZoomTier; readonly zoom: number } {
  if (dist >= 73) return { tier: "WORLD_ATLAS", zoom: 0.30 };
  if (dist >= 56) return { tier: "STRATEGIC", zoom: 0.50 };
  if (dist >= 34) return { tier: "DEFAULT", zoom: 1.0 };
  return { tier: "CLOSE", zoom: 1.55 };
}

const SEASON1_BORDER_SAMPLES = getSeason1BorderPoints(12);
const FALLBACK_SEASON_GATES = createS1CheongyeolGateStates();

export function ContinentWorldCanvas({
  tiles,
  players,
  myPlayerId,
  mapSize = 120,
  activeMarches,
  squadTroopById,
  squadFormationTroopsById,
  garrisonedSquads = [],
  mySquads = [],
  activeRallies = [],
  seasonGates = FALLBACK_SEASON_GATES,
  coreDurabilityPct = 100,
  coreCapturedBySide = null,
  liveClashBursts = [],
  floatingTexts = [],
  capturingTiles = EMPTY_CAPTURING_TILES,
  selectedTargetCoord = null,
  scoutedTiles = EMPTY_SCOUTED_TILES,
  tacticalStructures = EMPTY_TACTICAL_STRUCTURES,
  builtSiegeGateDirs,
  declaredSiegeGateDirs,
  activeSiegeVolleys,
  focusCoord,
  atmosphere = "DAY",
  zoomCommand,
  biomeId = "zhongyuan",
  onSelectTile,
  onSelectTacticalStructure,
  onCameraCoordChange,
  onBanditRaidReward,
  onSiegeGate,
  onDeclareGateRally,
  onSelectRally,
  onOpenSeason3DayWar,
  onStrategicZoomChange,
  onZoomTierChange,
  onFallbackTo2D,
}: ContinentWorldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const diamondRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<Isometric25DEngine | null>(null);
  const routeCacheRef = useRef<Map<string, ReadonlyArray<readonly [number, number]>>>(new Map());

  const builtSiegeGateDirsRef = useRef(builtSiegeGateDirs);
  builtSiegeGateDirsRef.current = builtSiegeGateDirs;
  const declaredSiegeGateDirsRef = useRef(declaredSiegeGateDirs);
  declaredSiegeGateDirsRef.current = declaredSiegeGateDirs;
  const activeSiegeVolleysRef = useRef(activeSiegeVolleys);
  activeSiegeVolleysRef.current = activeSiegeVolleys;

  const onSelectTileRef = useRef(onSelectTile);
  onSelectTileRef.current = onSelectTile;
  const onSelectTacticalStructureRef = useRef(onSelectTacticalStructure);
  onSelectTacticalStructureRef.current = onSelectTacticalStructure;
  const onCameraCoordChangeRef = useRef(onCameraCoordChange);
  onCameraCoordChangeRef.current = onCameraCoordChange;
  const onBanditRaidRewardRef = useRef(onBanditRaidReward);
  onBanditRaidRewardRef.current = onBanditRaidReward;
  const onFallbackRef = useRef(onFallbackTo2D);
  onFallbackRef.current = onFallbackTo2D;
  const onStrategicRef = useRef(onStrategicZoomChange);
  onStrategicRef.current = onStrategicZoomChange;
  const onZoomTierRef = useRef(onZoomTierChange);
  onZoomTierRef.current = onZoomTierChange;

  const [labels, setLabels] = useState<ScreenLabelProjection[]>([]);
  const [cameraCoord, setCameraCoord] = useState<[number, number]>([512, 512]);
  const [telemetry, setTelemetry] = useState<EngineTelemetry>({
    fps: 60,
    triangles: 0,
    drawCalls: 0,
    treeCount: 0,
    zoomDistance: 32,
    zoomStage: 1,
    cameraGx: 512,
    cameraGz: 512,
    lodMode: "HIGH",
  });
  const [garrisonOverlays, setGarrisonOverlays] = useState<ReadonlyArray<ProjectedGarrisonOverlay>>([]);
  const [banditOverlays, setBanditOverlays] = useState<ReadonlyArray<ProjectedBanditOverlay>>([]);
  const [selectedBandit, setSelectedBandit] = useState<ProjectedBanditOverlay | null>(null);
  const [activeCutin, setActiveCutin] = useState<GeneralSkillCutin | null>(null);
  const [clashOverlays, setClashOverlays] = useState<ReadonlyArray<ProjectedClashOverlay>>([]);
  const [floatingTextOverlays, setFloatingTextOverlays] = useState<
    ReadonlyArray<ProjectedFloatingTextOverlay>
  >([]);
  const [captureOverlays, setCaptureOverlays] = useState<ReadonlyArray<ProjectedCaptureOverlay>>([]);
  const [scoutOverlays, setScoutOverlays] = useState<ReadonlyArray<ProjectedScoutOverlay>>([]);
  const [borderPolyline, setBorderPolyline] = useState<string>("");
  const [projectedGates, setProjectedGates] = useState<ReadonlyArray<ProjectedGateOverlay>>([]);
  const [projectedRallies, setProjectedRallies] = useState<ReadonlyArray<ProjectedRallyOverlay>>([]);
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQualityLevel>(() => {
    if (typeof window === "undefined") return "MEDIUM";
    const saved = window.localStorage.getItem(GRAPHICS_QUALITY_STORAGE_KEY);
    if (saved === "LOW" || saved === "MEDIUM" || saved === "HIGH") return saved;
    return "MEDIUM";
  });
  const lowFpsStreakRef = useRef<number>(0);
  const swBootLockedRef = useRef<boolean>(false);
  const defeatedBanditUntilRef = useRef<Map<string, number>>(new Map());
  const activeBanditRaidsRef = useRef<
    Array<{
      readonly id: string;
      readonly squad: SquadEntity;
      readonly bandit: ProjectedBanditOverlay["bandit"];
      readonly originGx: number;
      readonly originGz: number;
      readonly targetGx: number;
      readonly targetGz: number;
      readonly forwardPath: ReadonlyArray<readonly [number, number]>;
      readonly returnPath: ReadonlyArray<readonly [number, number]>;
      readonly supplyDistance: number;
      readonly startMs: number;
      readonly arriveMs: number;
      readonly clashEndMs: number;
      readonly returnEndMs: number;
      resolved: boolean;
      defeated?: boolean;
    }>
  >([]);
  // 천하결전 공성 벤치마크: 관문/도시 공성 시 주변 동탁 야전 수비군이 성문으로 붉은 단방향 화살표로 합류
  const activeSiegeReinforcementsRef = useRef<
    Array<{
      readonly id: string;
      readonly label: string;
      readonly path: ReadonlyArray<readonly [number, number]>;
      readonly startMs: number;
      readonly endMs: number;
    }>
  >([]);
  const triggeredCutinIdsRef = useRef<Set<string>>(new Set());
  const activeCutinRef = useRef<GeneralSkillCutin | null>(null);
  activeCutinRef.current = activeCutin;

  const activeMarchesRef = useRef(activeMarches);
  activeMarchesRef.current = activeMarches;
  const squadTroopByIdRef = useRef(squadTroopById);
  squadTroopByIdRef.current = squadTroopById;
  const squadFormationTroopsByIdRef = useRef(squadFormationTroopsById);
  squadFormationTroopsByIdRef.current = squadFormationTroopsById;
  const garrisonedSquadsRef = useRef(garrisonedSquads);
  garrisonedSquadsRef.current = garrisonedSquads;
  const mySquadsRef = useRef(mySquads);
  mySquadsRef.current = mySquads;
  const activeRalliesRef = useRef(activeRallies);
  activeRalliesRef.current = activeRallies;
  const seasonGatesRef = useRef(seasonGates);
  seasonGatesRef.current = seasonGates;
  const liveClashRef = useRef(liveClashBursts);
  liveClashRef.current = liveClashBursts;
  const floatingTextsRef = useRef(floatingTexts);
  floatingTextsRef.current = floatingTexts;
  const capturingTilesRef = useRef(capturingTiles);
  capturingTilesRef.current = capturingTiles;
  const selectedTargetCoordRef = useRef(selectedTargetCoord);
  selectedTargetCoordRef.current = selectedTargetCoord;
  const scoutedTilesRef = useRef(scoutedTiles);
  scoutedTilesRef.current = scoutedTiles;
  const tacticalStructuresRef = useRef(tacticalStructures);
  tacticalStructuresRef.current = tacticalStructures;
  useEffect(() => {
    engineRef.current?.requestRedraw();
  }, [tacticalStructures]);
  const myPlayerIdRef = useRef(myPlayerId);
  myPlayerIdRef.current = myPlayerId;
  const playersRef = useRef(players);
  playersRef.current = players;
  const hybridPlayerCastles = useMemo<ReadonlyArray<HybridPlayerCastleInput>>(() => {
    const now = Date.now();
    return players.map((p) => {
      const [gx, gz] = gameCoordToContinent(p.homeQ, p.homeR, mapSize);
      const shieldUntilMs = p.peaceShieldUntil ? Date.parse(p.peaceShieldUntil) : NaN;
      return {
        id: p.id,
        nickname: p.nickname,
        isMine: p.id === myPlayerId,
        gx,
        gz,
        hallLevel: p.buildings?.hall ?? 1,
        peaceShieldActive: Number.isFinite(shieldUntilMs) && shieldUntilMs > now,
      };
    });
  }, [players, myPlayerId, mapSize]);
  const hybridPlayerCastlesRef = useRef(hybridPlayerCastles);
  hybridPlayerCastlesRef.current = hybridPlayerCastles;
  const banditPatrols = useMemo(() => {
    const biomeConfig = SEASON_BIOMES[biomeId];
    const myCastle = hybridPlayerCastles.find((c) => c.isMine);
    const homeGx = myCastle?.gx ?? 512;
    const homeGz = myCastle?.gz ?? 512;
    const anchors: HybridFootprintAnchor[] = [
      ...CONTINENT_LANDMARKS.map((lm) => ({
        gx: lm.gx,
        gz: lm.gz,
        kind: (lm.kind === "CAPITAL" ? "CAPITAL" : "FORTRESS") as HybridFootprintAnchor["kind"],
      })),
      ...hybridPlayerCastles.map((c) => ({
        gx: c.gx,
        gz: c.gz,
        kind: "PLAYER_CASTLE" as const,
      })),
      ...seasonGates.map((g) => ({
        gx: g.gx,
        gz: g.gz,
        kind: "GATE" as const,
      })),
    ];
    const reserved = buildHybridReservedTileSet(anchors);
    const castleTiles = new Set<string>();
    for (const c of hybridPlayerCastles) {
      for (let dz = -1; dz <= 2; dz++) {
        for (let dx = -1; dx <= 2; dx++) {
          castleTiles.add(`${c.gx + dx},${c.gz + dz}`);
        }
      }
    }
    return buildSurroundingBanditPatrols(homeGx, homeGz, (gx, gz) => {
      if (castleTiles.has(`${gx},${gz}`)) return false;
      const tileInfo = getTileInfo(gx, gz, biomeConfig, new Map());
      if (!tileInfo.passable || tileInfo.isRoad || tileInfo.isBridge || tileInfo.slope >= 0.14) {
        return false;
      }
      const nearHome = Math.hypot(gx - homeGx, gz - homeGz) <= 4.5;
      return sampleHybridResourceAtTile(tileInfo, biomeConfig, reserved, nearHome) === null;
    });
  }, [hybridPlayerCastles, seasonGates, biomeId]);
  const banditPatrolsRef = useRef(banditPatrols);
  banditPatrolsRef.current = banditPatrols;
  const hybridGates = useMemo<ReadonlyArray<HybridGateInput>>(() => {
    return seasonGates.map((g) => ({
      id: g.id,
      name: g.name,
      gx: g.gx,
      gz: g.gz,
      unlocked: g.status === "UNLOCKED",
    }));
  }, [seasonGates]);
  const hybridGatesRef = useRef(hybridGates);
  hybridGatesRef.current = hybridGates;
  const [activeFilterKinds, setActiveFilterKinds] = useState<ReadonlyArray<HybridResourceKind>>([]);
  const [activeFilterLevels, setActiveFilterLevels] = useState<ReadonlyArray<number>>([]);
  const [showResourceLevels, setShowResourceLevels] = useState(false);
  const [showSupplyRange, setShowSupplyRange] = useState(true);
  const [highlightedTile, setHighlightedTile] = useState<{ readonly gx: number; readonly gz: number } | null>(null);
  const activeFilterKindsRef = useRef(activeFilterKinds);
  activeFilterKindsRef.current = activeFilterKinds;
  const activeFilterLevelsRef = useRef(activeFilterLevels);
  activeFilterLevelsRef.current = activeFilterLevels;
  const showResourceLevelsRef = useRef(showResourceLevels);
  showResourceLevelsRef.current = showResourceLevels;
  const showSupplyRangeRef = useRef(showSupplyRange);
  showSupplyRangeRef.current = showSupplyRange;
  const highlightedTileRef = useRef(highlightedTile);
  highlightedTileRef.current = highlightedTile;
  const lastSearchCursorRef = useRef<{ key: string; index: number }>({ key: "", index: 0 });
  const zoneSummary = useMemo(() => computeUnlockedZoneSummary(seasonGates), [seasonGates]);

  const myAllianceId = useMemo(() => {
    if (!myPlayerId) return null;
    return players.find((p) => p.id === myPlayerId)?.allianceId ?? null;
  }, [players, myPlayerId]);

  const allianceByPlayerId = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const p of players) map.set(p.id, p.allianceId ?? null);
    return map;
  }, [players]);

  const hybridOwnedTiles = useMemo<ReadonlyArray<HybridOwnedTileInput>>(() => {
    const byKey = new Map<string, HybridOwnedTileInput>();
    for (const t of tiles) {
      if (!t.ownerPlayerId) continue;
      const [gx, gz] = gameCoordToContinent(t.q, t.r, mapSize);
      const relation: HybridOwnedTileInput["relation"] =
        t.ownerPlayerId === myPlayerId
          ? "MINE"
          : myAllianceId &&
              (t.ownerAllianceId === myAllianceId ||
                allianceByPlayerId.get(t.ownerPlayerId) === myAllianceId)
            ? "ALLY"
            : "ENEMY";
      byKey.set(`${gx},${gz}`, { gx, gz, relation });
    }
    // 주성 2x2 시각 풋프린트 전체를 소유 영지 색상으로 통일
    for (const pc of hybridPlayerCastles) {
      const relation: HybridOwnedTileInput["relation"] = pc.isMine
        ? "MINE"
        : myAllianceId && allianceByPlayerId.get(pc.id) === myAllianceId
          ? "ALLY"
          : "ENEMY";
      for (let dz = 0; dz <= 1; dz++) {
        for (let dx = 0; dx <= 1; dx++) {
          const key = `${pc.gx + dx},${pc.gz + dz}`;
          if (!byKey.has(key)) {
            byKey.set(key, { gx: pc.gx + dx, gz: pc.gz + dz, relation });
          }
        }
      }
    }
    return Array.from(byKey.values());
  }, [tiles, myPlayerId, myAllianceId, allianceByPlayerId, mapSize, hybridPlayerCastles]);
  const hybridOwnedTilesRef = useRef(hybridOwnedTiles);
  hybridOwnedTilesRef.current = hybridOwnedTiles;
  useEffect(() => {
    engineRef.current?.requestRedraw();
  }, [hybridOwnedTiles]);

  // 1) Boot WebGL2 2.5D Isometric Continent Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const biomeConfig = SEASON_BIOMES[biomeId];
      preloadHybridSprites(() => {
        engineRef.current?.requestRedraw();
      });
      const engine = new Isometric25DEngine(canvas, biomeId, {
        onSelectTile: (tile) => {
          if (!tile) return;
          const nowMs = Date.now();
          const castles = hybridPlayerCastlesRef.current;
          const myCastle = castles.find((c) => c.isMine) ?? null;
          let supplyDistance = myCastle
            ? Math.hypot(tile.gx - myCastle.gx, tile.gz - myCastle.gz)
            : 99;
          for (const st of tacticalStructuresRef.current) {
            if (st.owner === "MINE" && st.supplyRadius > 0) {
              supplyDistance = Math.min(supplyDistance, Math.hypot(tile.gx - st.gx, tile.gz - st.gz));
            }
          }

          // 전술 구조물([요충지/화살탑/거마/전진 부지]) 클릭 시 전술 작전 카드 오픈
          const hitStructure = tacticalStructuresRef.current.find(
            (st) => st.gx === tile.gx && st.gz === tile.gz
          );
          if (hitStructure) {
            setSelectedBandit(null);
            onSelectTacticalStructureRef.current?.(hitStructure);
            return;
          }

          // 황건적 고정 타일 클릭 시 바로 토벌 전술 카드 오픈
          const hitBandit = banditPatrolsRef.current.find((b) => {
            const defeatedUntil = defeatedBanditUntilRef.current.get(b.id) ?? 0;
            return nowMs >= defeatedUntil && b.anchorGx === tile.gx && b.anchorGz === tile.gz;
          });
          // 일반 클릭 시 노란 하이라이트 덧칠 대신 커서 호버 색상을 그대로 유지
          if (highlightedTileRef.current) {
            setHighlightedTile(null);
            highlightedTileRef.current = null;
            engineRef.current?.requestRedraw();
          }

          if (hitBandit) {
            setSelectedBandit({
              bandit: hitBandit,
              x: 0,
              y: 0,
              facingLeft: hitBandit.phaseOffset % 2 >= 1,
              bobOffsetPx: 0,
              spriteSizePx: 64,
              troopSpriteUrl: resolveSquadSpriteUrl(hitBandit.troopType),
              supplyDistance: Math.round(supplyDistance * 10) / 10,
            });
            return;
          }
          setSelectedBandit(null);

          // 주성 2x2 시각 풋프린트와 게임 좌표 100% 일치 보정
          const hitCastle = castles.find(
            (c) =>
              tile.gx >= c.gx &&
              tile.gx <= c.gx + 1 &&
              tile.gz >= c.gz &&
              tile.gz <= c.gz + 1
          );
          let { q, r } = continentToGameCoord(tile.gx, tile.gz, mapSize);
          if (hitCastle) {
            const ownerPlayer = playersRef.current.find((p) => p.id === hitCastle.id);
            if (ownerPlayer) {
              q = ownerPlayer.homeQ;
              r = ownerPlayer.homeR;
            }
          } else {
            // 256->120 축소 반올림으로 성 바깥 빈 땅이 주성 좌표로 오인되는 현상 방지
            const aliasedPlayer = playersRef.current.find((p) => p.homeQ === q && p.homeR === r);
            if (aliasedPlayer) {
              const aliasedCastle = castles.find((c) => c.id === aliasedPlayer.id);
              if (aliasedCastle) {
                const dx = tile.gx - (aliasedCastle.gx + 0.5);
                const dz = tile.gz - (aliasedCastle.gz + 0.5);
                const maxIdx = Math.max(1, mapSize - 1);
                if (Math.abs(dx) >= Math.abs(dz)) {
                  q = Math.max(0, Math.min(maxIdx, q + (dx < 0 ? -1 : 1)));
                } else {
                  r = Math.max(0, Math.min(maxIdx, r + (dz < 0 ? -1 : 1)));
                }
              }
            }
          }
          // 2.5D 맵에 실제 렌더링된 자원지·레벨·주성 보급권 거리를 계산해 게임플레이와 100% 동기화
          const gates = hybridGatesRef.current;
          const anchors: HybridFootprintAnchor[] = [
            ...CONTINENT_LANDMARKS.map((lm) => ({
              gx: lm.gx,
              gz: lm.gz,
              kind: (lm.kind === "CAPITAL" ? "CAPITAL" : "FORTRESS") as HybridFootprintAnchor["kind"],
            })),
            ...castles.map((c) => ({
              gx: c.gx,
              gz: c.gz,
              kind: "PLAYER_CASTLE" as const,
            })),
            ...gates.map((g) => ({
              gx: g.gx,
              gz: g.gz,
              kind: "GATE" as const,
            })),
          ];
          const reserved = buildHybridReservedTileSet(anchors);
          const tileInfo = getTileInfo(tile.gx, tile.gz, biomeConfig, new Map());
          const nearHome = supplyDistance <= 4.5;
          const res = sampleHybridResourceAtTile(tileInfo, biomeConfig, reserved, nearHome);
          onSelectTileRef.current(q, r, {
            gx: tile.gx,
            gz: tile.gz,
            resourceKind: res?.kind ?? null,
            resourceLevel: res?.level ?? 1,
            inSupplyRange: supplyDistance <= HYBRID_SUPPLY_RADIUS,
            supplyDistance: Math.round(supplyDistance * 10) / 10,
          });
        },
        onLabelsUpdate: (next) => setLabels(next.filter((lbl) => lbl.kind !== "RESOURCE")),
        onCameraMove: (gx, gz) => {
          setCameraCoord([gx, gz]);
          const { q, r } = continentToGameCoord(gx, gz, mapSize);
          onCameraCoordChangeRef.current?.(q, r);
        },
        onFrameRendered: () => {
          const spriteCanvas = spriteCanvasRef.current;
          const activeEngine = engineRef.current;
          if (!spriteCanvas || !activeEngine) return;
          const nowMs = Date.now();
          const aliveBanditCamps = banditPatrolsRef.current
            .filter((b) => nowMs >= (defeatedBanditUntilRef.current.get(b.id) ?? 0))
            .map((b) => ({
              id: b.id,
              name: b.name,
              level: b.level,
              troopsCount: b.troopsCount,
              troopType: b.troopType,
              gx: b.anchorGx,
              gz: b.anchorGz,
              flipX: b.phaseOffset % 2 >= 1,
            }));

          // 지형지물(거마·적 요충지) + 타 세력 주성(2×2 주성 길막 바리케이드) 장애물 셋 구축 → A* 우회 경로 탐색
          const blockedTileKeys = new Set<string>();
          const obstacleSigParts: string[] = [];
          for (const st of tacticalStructuresRef.current) {
            if (st.kind === "CHEVAUX" || (st.kind === "KEYPOINT" && st.owner === "ENEMY")) {
              const [ogx, ogz] = gameCoordToContinent(st.q, st.r, mapSize);
              const tileKey = `${Math.round(ogx)},${Math.round(ogz)}`;
              blockedTileKeys.add(tileKey);
              obstacleSigParts.push(tileKey);
            }
          }
          // 주성으로 길막기(바리케이드): 타 세력 2×2 주성 풋프린트를 통행 차단 장애물로 등록 (단, 해당 주성을 직접 공성하는 목표 좌표는 A*에서 자동 허용)
          for (const pc of hybridPlayerCastlesRef.current) {
            if (pc.isMine) continue;
            for (let dz = 0; dz <= 1; dz++) {
              for (let dx = 0; dx <= 1; dx++) {
                const tileKey = `${pc.gx + dx},${pc.gz + dz}`;
                blockedTileKeys.add(tileKey);
                obstacleSigParts.push(tileKey);
              }
            }
          }
          const obstacleSig = obstacleSigParts.length > 0 ? obstacleSigParts.sort().join("|") : "0";

          // 60fps Ground-Locked Marches & Bandit Raids (exact same frame & viewProj as WebGL2 terrain!)
          const liveMarches: HybridMarchRenderInput[] = [];
          for (const m of activeMarchesRef.current) {
            if (m.status !== "MARCHING") continue;
            const key = `smooth:${biomeId}:${obstacleSig}:${m.originQ},${m.originR}->${m.targetQ},${m.targetR}`;
            let path = routeCacheRef.current.get(key);
            if (!path) {
              const built = buildMarchContinentRoute(
                m.originQ,
                m.originR,
                m.targetQ,
                m.targetR,
                biomeConfig,
                mapSize,
                blockedTileKeys.size > 0 ? blockedTileKeys : undefined
              );
              path = smoothContinentPath(built.path);
              if (routeCacheRef.current.size > 160) routeCacheRef.current.clear();
              routeCacheRef.current.set(key, path);
            }
            const pos = interpolateMarchAlongPath(path, m, nowMs);
            const troopType =
              squadTroopByIdRef.current?.get(m.squadId) ??
              squadTroopByIdRef.current?.get(m.id) ??
              "CAVALRY";
            const unitTroopTypes =
              squadFormationTroopsByIdRef.current?.get(m.squadId) ??
              squadFormationTroopsByIdRef.current?.get(m.id) ??
              deriveAiFormationTroops(troopType, m.id);
            liveMarches.push({
              id: m.id,
              isMine: m.playerId === myPlayerIdRef.current,
              commanderName: m.commanderName ?? "출진 부대",
              troopType,
              unitTroopTypes,
              gx: pos.gx,
              gz: pos.gz,
              nextGx: pos.nextGx,
              nextGz: pos.nextGz,
              traveledPath: pos.traveledPath,
              remainingPath: pos.remainingPath,
              progress: pos.progress,
              isBattling: pos.isBattling,
              isReturn: m.actionType === "RETURN",
              isRetreating: m.actionType === "RETURN" && m.battleOutcome === "DEFEAT",
              skillCallout: m.battlePreview?.skillCallout ?? null,
              remainingSeconds: pos.remainingSeconds,
            });
          }

          for (const raid of activeBanditRaidsRef.current) {
            if (nowMs >= raid.returnEndMs) continue;
            const isReturning = nowMs >= raid.clashEndMs;
            const activePath = isReturning ? raid.returnPath : raid.forwardPath;
            const fakeMarch = isReturning
              ? {
                  departedAt: new Date(raid.clashEndMs).toISOString(),
                  arrivesAt: new Date(raid.returnEndMs).toISOString(),
                  battleEndsAt: new Date(raid.returnEndMs).toISOString(),
                }
              : {
                  departedAt: new Date(raid.startMs).toISOString(),
                  arrivesAt: new Date(raid.arriveMs).toISOString(),
                  battleEndsAt: new Date(raid.clashEndMs).toISOString(),
                };
            const pos = interpolateMarchAlongPath(activePath, fakeMarch, nowMs);
            const raidUnitTroops =
              squadFormationTroopsByIdRef.current?.get(raid.squad.id) ??
              deriveAiFormationTroops(raid.squad.troopType, raid.id);
            liveMarches.push({
              id: raid.id,
              isMine: true,
              commanderName: isReturning ? `${raid.squad.name} (귀환)` : `${raid.squad.name} · 토벌`,
              troopType: raid.squad.troopType,
              unitTroopTypes: raidUnitTroops,
              gx: pos.gx,
              gz: pos.gz,
              nextGx: pos.nextGx,
              nextGz: pos.nextGz,
              traveledPath: pos.traveledPath,
              remainingPath: pos.remainingPath,
              progress: pos.progress,
              isBattling: pos.isBattling,
              isReturn: isReturning,
              isRetreating: isReturning && Boolean(raid.defeated),
              skillCallout: pos.isBattling ? `${raid.bandit.name} 교전!` : null,
              remainingSeconds: Math.max(1, pos.remainingSeconds),
            });
          }

          // 동탁 공성 수비군 합류 (붉은 단방향 화살표로 성문 집결)
          if (activeSiegeReinforcementsRef.current.length > 0) {
            const aliveReinforcements = activeSiegeReinforcementsRef.current.filter((r) => nowMs < r.endMs);
            activeSiegeReinforcementsRef.current = aliveReinforcements;
            for (const reinf of aliveReinforcements) {
              const pos = interpolateMarchAlongPath(
                reinf.path,
                {
                  departedAt: new Date(reinf.startMs).toISOString(),
                  arrivesAt: new Date(reinf.endMs).toISOString(),
                  battleEndsAt: new Date(reinf.endMs).toISOString(),
                },
                nowMs
              );
              liveMarches.push({
                id: reinf.id,
                isMine: false,
                commanderName: reinf.label,
                troopType: "SHIELD",
                gx: pos.gx,
                gz: pos.gz,
                nextGx: pos.nextGx,
                nextGz: pos.nextGz,
                traveledPath: pos.traveledPath,
                remainingPath: pos.remainingPath,
                progress: pos.progress,
                isBattling: false,
                skillCallout: null,
                remainingSeconds: Math.max(1, pos.remainingSeconds),
              });
            }
          }

          // 60fps Actual A* Preview Path for selected target tile (obstacle-avoiding single-direction arrow)
          let livePreviewPath: ReadonlyArray<readonly [number, number]> | undefined;
          const selTarget = selectedTargetCoordRef.current;
          if (selTarget) {
            const [tgx, tgz] = gameCoordToContinent(selTarget.q, selTarget.r, mapSize);
            const myOwned = hybridOwnedTilesRef.current.filter((ot) => ot.relation === "MINE");
            let bestOrigin: readonly [number, number] | null = null;
            let bestDist = Infinity;
            for (const ot of myOwned) {
              const d = Math.hypot(ot.gx - tgx, ot.gz - tgz);
              if (d < bestDist) {
                bestDist = d;
                bestOrigin = [ot.gx, ot.gz];
              }
            }
            if (bestOrigin && bestDist > 0.5) {
              const origCoord = continentToGameCoord(bestOrigin[0], bestOrigin[1], mapSize);
              const pKey = `preview:${biomeId}:${obstacleSig}:${origCoord.q},${origCoord.r}->${selTarget.q},${selTarget.r}`;
              let cachedPrev = routeCacheRef.current.get(pKey);
              if (!cachedPrev) {
                const builtPrev = buildMarchContinentRoute(
                  origCoord.q,
                  origCoord.r,
                  selTarget.q,
                  selTarget.r,
                  biomeConfig,
                  mapSize,
                  blockedTileKeys.size > 0 ? blockedTileKeys : undefined
                );
                cachedPrev = smoothContinentPath(builtPrev.path);
                if (routeCacheRef.current.size > 160) routeCacheRef.current.clear();
                routeCacheRef.current.set(pKey, cachedPrev);
              }
              livePreviewPath = cachedPrev;
            }
          }

          renderHybridSpriteLayer(spriteCanvas, activeEngine, {
            biome: biomeConfig,
            playerCastles: hybridPlayerCastlesRef.current,
            gates: hybridGatesRef.current,
            ownedTiles: hybridOwnedTilesRef.current,
            banditCamps: aliveBanditCamps,
            tacticalStructures: tacticalStructuresRef.current,
            marches: liveMarches,
            previewPath: livePreviewPath,
            nowMs,
            showResourceLevels: showResourceLevelsRef.current,
            showSupplyRange: showSupplyRangeRef.current,
            filterKinds: activeFilterKindsRef.current,
            filterLevels: activeFilterLevelsRef.current,
            highlightedTile: highlightedTileRef.current,
            builtSiegeGateDirs: builtSiegeGateDirsRef.current,
            declaredSiegeGateDirs: declaredSiegeGateDirsRef.current,
            activeSiegeVolleys: activeSiegeVolleysRef.current,
          });
        },
        onTelemetry: (t) => {
          setTelemetry(t);
          onStrategicRef.current?.(t.zoomStage >= 4);
          const { tier, zoom } = zoomDistToTier(t.zoomDistance);
          onZoomTierRef.current?.(tier, zoom);
          // P3.6: 저사양/내장 GPU 자동 FPS 보호 (12 FPS 미만 시 즉시, 18 FPS 미만 2회 연속 시 자동 하향)
          if (t.fps > 0 && t.fps < 12) {
            lowFpsStreakRef.current = 0;
            setGraphicsQuality((curr) => (curr === "HIGH" ? "MEDIUM" : curr === "MEDIUM" ? "LOW" : curr));
          } else if (t.fps > 0 && t.fps < 18) {
            lowFpsStreakRef.current += 1;
            if (lowFpsStreakRef.current >= 2) {
              lowFpsStreakRef.current = 0;
              setGraphicsQuality((curr) => (curr === "HIGH" ? "MEDIUM" : curr === "MEDIUM" ? "LOW" : curr));
            }
          } else {
            lowFpsStreakRef.current = 0;
          }
        },
      });
      engine.setHideProceduralBuildings(true);
      engineRef.current = engine;
      if (engine.isSoftwareRenderer()) {
        swBootLockedRef.current = true;
        setGraphicsQuality("LOW");
      } else {
        engine.setGraphicsQuality(graphicsQuality);
      }
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      onFallbackRef.current?.();
      return undefined;
    }
  }, [biomeId, mapSize]);

  // 2) Sync player-owned & enemy-owned tiles into WebGL2 territory overlay + hydrate Sparse Deltas
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const deltas: Array<{ gx: number; gz: number; owner: AllianceOwner }> = [];
    for (const t of tiles) {
      if (!t.ownerPlayerId) continue;
      let owner: AllianceOwner = 2;
      if (t.ownerPlayerId === myPlayerId) {
        owner = 1;
      } else if (myAllianceId && allianceByPlayerId.get(t.ownerPlayerId) === myAllianceId) {
        owner = 3;
      }
      const [gx, gz] = gameCoordToContinent(t.q, t.r, mapSize);
      deltas.push({ gx, gz, owner });
    }
    if (deltas.length > 0) {
      engine.applyServerDeltas(deltas);
    }
  }, [tiles, myPlayerId, myAllianceId, allianceByPlayerId, mapSize]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/world/continent-delta?biome=${biomeId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { ok?: boolean; deltas?: Array<{ gx: number; gz: number; owner: AllianceOwner }> } | null) => {
        if (!cancelled && json?.ok && Array.isArray(json.deltas) && json.deltas.length > 0) {
          engineRef.current?.applyServerDeltas(json.deltas);
        }
      })
      .catch(() => {
        // Optional delta hydration; main game state remains authoritative
      });
    return () => {
      cancelled = true;
    };
  }, [biomeId]);

  // 3) Sync focusCoord, atmosphere lighting, and MapControlWidget zoom commands
  useEffect(() => {
    if (!focusCoord || !engineRef.current) return;
    const engine = engineRef.current;
    const [gx, gz] = gameCoordToContinent(focusCoord.q, focusCoord.r, mapSize);
    const isInitialMount = focusCoord.nonce === 1;
    engine.jumpToTile(gx, gz, isInitialMount);
    if (engine.getZoomDistance() > 48) {
      engine.setZoomDistance(34);
    }
    const nextHl = { gx, gz };
    highlightedTileRef.current = nextHl;
    setHighlightedTile(nextHl);
    engine.requestRedraw();
    const clearTimer = window.setTimeout(() => {
      if (highlightedTileRef.current?.gx === gx && highlightedTileRef.current?.gz === gz) {
        highlightedTileRef.current = null;
        setHighlightedTile(null);
        engineRef.current?.requestRedraw();
      }
    }, 4500);
    return () => window.clearTimeout(clearTimer);
  }, [focusCoord, mapSize]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (swBootLockedRef.current && graphicsQuality !== "LOW") {
      return;
    }
    swBootLockedRef.current = false;
    engine.setGraphicsQuality(graphicsQuality);
    try {
      window.localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, graphicsQuality);
    } catch {
      // ignore storage quota errors
    }
  }, [graphicsQuality]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (atmosphere === "DUSK") {
      engine.setSunAngle(78, 24);
    } else if (atmosphere === "NIGHT") {
      engine.setSunAngle(-65, 36);
    } else {
      engine.setSunAngle(42, 34);
    }
  }, [atmosphere]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!zoomCommand || !engine) return;
    const cur = engine.getZoomDistance();
    if (zoomCommand.toggleStrategic) {
      engine.setZoomDistance(cur >= 56 ? 28 : 64);
    } else if (zoomCommand.delta && zoomCommand.delta > 1) {
      engine.setZoomDistance(cur * 0.78);
    } else if (zoomCommand.delta && zoomCommand.delta < 1) {
      engine.setZoomDistance(cur * 1.28);
    } else if (zoomCommand.targetZoom) {
      const targetDist = Math.max(18, Math.min(78, 34 / Math.max(0.25, zoomCommand.targetZoom)));
      engine.setZoomDistance(targetDist);
    }
  }, [zoomCommand]);

  // 4) Render Stage 6 Seamless 45-Degree Diamond World Map when fully zoomed out
  useEffect(() => {
    if (telemetry.zoomStage === 6 && diamondRef.current) {
      renderDiamondWorldMap(
        diamondRef.current,
        SEASON_BIOMES[biomeId],
        cameraCoord[0],
        cameraCoord[1],
        DEFAULT_DIAMOND_FILTERS
      );
    }
  }, [telemetry.zoomStage, biomeId, cameraCoord]);

  // 5) Real-time 2.5D A* March Animation & combat-v3 Clash Burst Projector (idle-aware ~8 Hz sync)
  // Dedicated 60fps animation driver: keeps marching squads, single-direction arrows, siege recalls, & A* preview silky-smooth
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const engine = engineRef.current;
      if (engine) {
        const hasActiveMarch = activeMarchesRef.current.some((m) => m.status === "MARCHING");
        const hasActiveRaid = activeBanditRaidsRef.current.length > 0;
        const hasSiegeRecall = activeSiegeReinforcementsRef.current.length > 0;
        const hasPreview = selectedTargetCoordRef.current !== null;
        if (hasActiveMarch || hasActiveRaid || hasSiegeRecall || hasPreview) {
          engine.requestRedraw();
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    let lastCamVer = -1;
    let lastGateCount = -1;
    let lastCaptureCount = 0;
    let hadDynamicOverlays = true;
    const timer = window.setInterval(() => {
      const engine = engineRef.current;
      if (!engine) return;
      const now = Date.now();
      const marches = activeMarchesRef.current.filter((m) => m.status === "MARCHING");
      const activeCaptures = Object.values(capturingTilesRef.current).filter(
        (c) => now < c.completesAtMs
      );
      if (activeCaptures.length === 0 && lastCaptureCount > 0) {
        engine.requestRedraw();
      }
      lastCaptureCount = activeCaptures.length;
      const hasActiveClashes = liveClashRef.current.some((b) => now >= b.startMs && now <= b.endMs);
      const hasActiveFloats = floatingTextsRef.current.some((f) => now >= f.startMs && now <= f.endMs);
      const hasActiveRallies = activeRalliesRef.current.some(
        (r) => r.status === "GATHERING" || r.status === "LAUNCHED"
      );
      const camVer = engine.getCameraVersion();
      const gateCount = seasonGatesRef.current.length;
      const garrisonList = garrisonedSquadsRef.current;
      const hasActiveBandits = banditPatrolsRef.current.length > 0;
      const hasDynamic =
        marches.length > 0 ||
        activeBanditRaidsRef.current.length > 0 ||
        activeCaptures.length > 0 ||
        hasActiveClashes ||
        hasActiveFloats ||
        hasActiveRallies ||
        garrisonList.length > 0 ||
        hasActiveBandits;
      if (!hasDynamic && !hadDynamicOverlays && camVer === lastCamVer && gateCount === lastGateCount) {
        return;
      }
      lastCamVer = camVer;
      lastGateCount = gateCount;
      hadDynamicOverlays = hasDynamic;
      const tileMetrics = engine.getIsometricTileMetrics();
      const baseSquadSize = Math.max(46, Math.min(118, Math.round(tileMetrics.tileW * 1.12)));

      // Project explicitly stationed/garrisoned field squads only (IDLE squads stay hidden inside Main Castle until dispatched)
      const nextGarrisons: ProjectedGarrisonOverlay[] = [];
      const seenSquadIds = new Set<string>(marches.map((m) => m.squadId));
      for (const g of garrisonList) {
        if (seenSquadIds.has(g.id)) continue;
        const [gx, gz] = gameCoordToContinent(g.q, g.r, mapSize);
        const gp = engine.projectTilePoint(gx, gz, 0.15);
        if (!gp.visible) continue;
        seenSquadIds.add(g.id);
        nextGarrisons.push({
          id: g.id,
          q: g.q,
          r: g.r,
          label: g.commanderName || g.name,
          troopsCount: g.troopsCount,
          troopSpriteUrl: resolveSquadSpriteUrl(g.troopType),
          side: g.side ?? "FRIENDLY",
          stackCount: g.stackCount ?? 1,
          spriteSizePx: Math.round(baseSquadSize * 0.94),
          x: gp.x,
          y: gp.y,
        });
      }

      const nextClashes: ProjectedClashOverlay[] = [];
      for (const burst of liveClashRef.current) {
        if (now < burst.startMs || now > burst.endMs) continue;
        const [gx, gz] = gameCoordToContinent(burst.q, burst.r, mapSize);
        const p = engine.projectTilePoint(gx, gz, 1.15);
        if (!p.visible) continue;
        nextClashes.push({
          id: burst.id,
          x: p.x,
          y: p.y,
          label: burst.streakText || burst.damageText || "교전 발생!",
        });
      }

      const nextFloats: ProjectedFloatingTextOverlay[] = [];
      for (const ft of floatingTextsRef.current) {
        if (now < ft.startMs || now > ft.endMs) continue;
        const [gx, gz] = gameCoordToContinent(ft.q, ft.r, mapSize);
        const p = engine.projectTilePoint(gx, gz, 1.0);
        if (!p.visible) continue;
        const span = Math.max(1, ft.endMs - ft.startMs);
        const progress = Math.max(0, Math.min(1, (now - ft.startMs) / span));
        nextFloats.push({
          id: ft.id,
          x: p.x,
          y: p.y - progress * 46,
          text: ft.text,
          color: ft.color || "#fde68a",
          opacity: progress > 0.7 ? Math.max(0, 1 - (progress - 0.7) / 0.3) : 1,
        });
      }

      const borderPts: string[] = [];
      for (const [bx, bz] of SEASON1_BORDER_SAMPLES) {
        const bp = engine.projectTilePoint(bx, bz, 0.35);
        if (bp.visible) borderPts.push(`${bp.x.toFixed(1)},${bp.y.toFixed(1)}`);
      }

      const nextGates: ProjectedGateOverlay[] = [];
      for (const gate of seasonGatesRef.current) {
        const gp = engine.projectTilePoint(gate.gx, gate.gz, 1.35);
        if (gp.visible) nextGates.push({ gate, x: gp.x, y: gp.y });
      }

      const nextRallies: ProjectedRallyOverlay[] = [];
      for (const rally of activeRalliesRef.current) {
        if (rally.status !== "GATHERING" && rally.status !== "LAUNCHED") continue;
        const [rgx, rgz] = gameCoordToContinent(rally.targetQ, rally.targetR, mapSize);
        const rp = engine.projectTilePoint(rgx, rgz, 1.25);
        if (rp.visible) nextRallies.push({ rally, x: rp.x, y: rp.y });
      }

      // 야외 순찰 황건적·산적 2.5D 투영
      const myHomeCastle = hybridPlayerCastlesRef.current.find((c) => c.isMine) ?? null;
      const nextBandits: ProjectedBanditOverlay[] = [];
      for (const b of banditPatrolsRef.current) {
        const defeatedUntil = defeatedBanditUntilRef.current.get(b.id) ?? 0;
        if (now < defeatedUntil) continue;
        const pos = sampleBanditPatrolPosition(b, now);
        const bp = engine.projectTilePoint(pos.gx, pos.gz, 0.22);
        if (!bp.visible) continue;
        const supplyDistance = myHomeCastle
          ? Math.round(Math.hypot(pos.gx - myHomeCastle.gx, pos.gz - myHomeCastle.gz) * 10) / 10
          : 99;
        nextBandits.push({
          bandit: b,
          x: bp.x,
          y: bp.y,
          facingLeft: pos.movingLeft,
          bobOffsetPx: 0,
          spriteSizePx: Math.round(baseSquadSize * 0.92),
          troopSpriteUrl: resolveSquadSpriteUrl(b.troopType),
          supplyDistance,
        });
      }

      // 교전 중인 아군 행군 부대가 있으면 자동으로 장수 필살기 컷인 발동
      for (const m of marches) {
        const arrivesMs = Date.parse(m.arrivesAt);
        const battleEndsMs = m.battleEndsAt ? Date.parse(m.battleEndsAt) : arrivesMs;
        const isBattling = Number.isFinite(arrivesMs) && now >= arrivesMs && now < battleEndsMs;
        if (m.playerId === myPlayerIdRef.current && isBattling && !triggeredCutinIdsRef.current.has(m.id)) {
          triggeredCutinIdsRef.current.add(m.id);
          const troopType = squadTroopByIdRef.current?.get(m.squadId) ?? "CAVALRY";
          setActiveCutin(
            buildGeneralSkillCutin({
              id: `cutin-${m.id}-${now}`,
              commanderName: m.commanderName ?? "출진 부대",
              troopType,
              damageAmount: 420,
              nowMs: now,
            })
          );
          break;
        }
      }
      // 야외 황건적 토벌 충돌 순간 필살기 컷인 & 전리품 판정 (이동 렌더링은 60fps Canvas에서 처리)
      const survivingRaids: typeof activeBanditRaidsRef.current = [];
      for (const raid of activeBanditRaidsRef.current) {
        if (now >= raid.returnEndMs) continue;
        survivingRaids.push(raid);
        if (now >= raid.arriveMs && now < raid.clashEndMs && !raid.resolved) {
          raid.resolved = true;
          const outcome = resolveBanditRaidOutcome(
            raid.squad,
            raid.bandit,
            raid.supplyDistance
          );
          const { q, r } = continentToGameCoord(
            Math.round(raid.targetGx),
            Math.round(raid.targetGz),
            mapSize
          );
          setActiveCutin(
            buildGeneralSkillCutin({
              id: `bandit-cutin-${raid.id}-${now}`,
              commanderName: raid.squad.name,
              troopType: raid.squad.troopType,
              damageAmount: outcome.damageDealt,
              nowMs: now,
            })
          );
          if (outcome.victory) {
            defeatedBanditUntilRef.current.set(raid.bandit.id, now + 45_000);
            engineRef.current?.requestRedraw();
          }
          onBanditRaidRewardRef.current?.({
            banditName: raid.bandit.name,
            banditLevel: raid.bandit.level,
            q,
            r,
            victory: outcome.victory,
            estimatedLoss: outcome.estimatedLoss,
            reward: outcome.reward,
          });
        }
      }
      activeBanditRaidsRef.current = survivingRaids;

      if (activeCutinRef.current && now >= activeCutinRef.current.expiresAtMs) {
        setActiveCutin(null);
      }

      const nextCaptures: ProjectedCaptureOverlay[] = [];
      for (const cap of activeCaptures) {
        const [gx, gz] = gameCoordToContinent(cap.q, cap.r, mapSize);
        const cp = engine.projectTilePoint(gx, gz, 0.2);
        if (!cp.visible) continue;
        const totalMs = Math.max(1000, cap.totalDurationMs || cap.completesAtMs - cap.startedAtMs);
        const elapsedMs = Math.max(0, now - cap.startedAtMs);
        const progressPct = Math.min(99, Math.max(2, Math.round((elapsedMs / totalMs) * 100)));
        const remainingSeconds = Math.max(1, Math.ceil((cap.completesAtMs - now) / 1000));
        nextCaptures.push({
          tileKey: cap.tileKey,
          x: cp.x,
          y: cp.y,
          commanderName: cap.commanderName,
          squadName: cap.squadName,
          troopSpriteUrl: resolveSquadSpriteUrl(cap.troopType),
          spriteSizePx: Math.round(baseSquadSize * 0.96),
          progressPct,
          remainingSeconds,
        });
      }

      // 정찰 완료 타일 약점 병종 맵 인텔 뱃지 투영
      const nextScouts: ProjectedScoutOverlay[] = [];
      const scoutEntries = Object.entries(scoutedTilesRef.current);
      for (const [key, entry] of scoutEntries) {
        const [qs, rs] = key.split(",");
        const sq = Number(qs);
        const sr = Number(rs);
        if (!Number.isFinite(sq) || !Number.isFinite(sr)) continue;
        const [sgx, sgz] = gameCoordToContinent(sq, sr, mapSize);
        const sp = engine.projectTilePoint(sgx, sgz, 0.45);
        if (!sp.visible) continue;
        nextScouts.push({
          key,
          x: sp.x,
          y: sp.y,
          counterLabel: `${TROOP_LABELS[entry.counterTroop]} 유리`,
        });
      }

      setGarrisonOverlays(nextGarrisons);
      setBanditOverlays(nextBandits);
      setClashOverlays(nextClashes);
      setFloatingTextOverlays(nextFloats);
      setCaptureOverlays(nextCaptures);
      setScoutOverlays(nextScouts);
      setBorderPolyline(borderPts.length >= 2 ? borderPts.join(" ") : "");
      setProjectedGates(nextGates);
      setProjectedRallies(nextRallies);
    }, 60);

    return () => window.clearInterval(timer);
  }, [biomeId, mapSize]);

  const handleDispatchBanditRaid = (squad: SquadEntity, overlay: ProjectedBanditOverlay) => {
    const now = Date.now();
    const myCastle = hybridPlayerCastlesRef.current.find((c) => c.isMine);
    const [sqGx, sqGz] = gameCoordToContinent(squad.currentQ, squad.currentR, mapSize);
    const originGx = myCastle?.gx ?? sqGx;
    const originGz = myCastle?.gz ?? sqGz;
    const pos = sampleBanditPatrolPosition(overlay.bandit, now);
    const origCoord = continentToGameCoord(originGx, originGz, mapSize);
    const targCoord = continentToGameCoord(pos.gx, pos.gz, mapSize);
    const built = buildMarchContinentRoute(
      origCoord.q,
      origCoord.r,
      targCoord.q,
      targCoord.r,
      SEASON_BIOMES[biomeId],
      mapSize
    );
    const forwardPath = smoothContinentPath(built.path);
    const returnPath = [...forwardPath].reverse();
    const dist = Math.hypot(pos.gx - originGx, pos.gz - originGz);
    const travelMs = Math.max(2000, Math.min(3800, Math.round(dist * 340)));
    const arriveMs = now + travelMs;
    const clashEndMs = arriveMs + 850;
    const returnEndMs = clashEndMs + Math.round(travelMs * 0.65);

    activeBanditRaidsRef.current.push({
      id: `raid-${overlay.bandit.id}-${now}`,
      squad,
      bandit: overlay.bandit,
      originGx,
      originGz,
      targetGx: pos.gx,
      targetGz: pos.gz,
      forwardPath,
      returnPath,
      supplyDistance: overlay.supplyDistance,
      startMs: now,
      arriveMs,
      clashEndMs,
      returnEndMs,
      resolved: false,
    });
    engineRef.current?.requestRedraw();
    setSelectedBandit(null);
  };

  const handleDiamondClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const hit = diamondClickToTile(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    if (!hit) return;
    engineRef.current?.jumpToTile(hit[0], hit[1], false);
    engineRef.current?.setZoomDistance(32);
  };

  const handleDiamondWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (e.deltaY < 0) {
      engineRef.current?.setZoomDistance(66);
    }
  };

  // 공성 시 동탁 야전 수비군이 4성문으로 붉은 단방향 화살표로 합류하는 연출 (천하결전 벤치마크)
  const handleSiegeGateWithReinforcements = (gateId: string, damage: number) => {
    const targetGate = seasonGatesRef.current.find((g) => g.id === gateId);
    if (targetGate) {
      const now = Date.now();
      const biomeConfig = SEASON_BIOMES[biomeId];
      const blocked = new Set<string>();
      for (const st of tacticalStructuresRef.current) {
        if (st.kind === "CHEVAUX") {
          const [ogx, ogz] = gameCoordToContinent(st.q, st.r, mapSize);
          blocked.add(`${Math.round(ogx)},${Math.round(ogz)}`);
        }
      }
      const offsets: ReadonlyArray<readonly [number, number, string]> = [
        [-7, -5, "동탁 서북 수비군 합류"],
        [8, -4, "동탁 동북 수비군 합류"],
        [-5, 7, "동탁 남측 수비군 합류"],
      ];
      const targetGame = continentToGameCoord(targetGate.gx, targetGate.gz, mapSize);
      const spawned = offsets.map(([dx, dz, label], idx) => {
        const origGame = continentToGameCoord(targetGate.gx + dx, targetGate.gz + dz, mapSize);
        const built = buildMarchContinentRoute(
          origGame.q,
          origGame.r,
          targetGame.q,
          targetGame.r,
          biomeConfig,
          mapSize,
          blocked.size > 0 ? blocked : undefined
        );
        return {
          id: `siege-reinf-${gateId}-${now}-${idx}`,
          label,
          path: smoothContinentPath(built.path),
          startMs: now + idx * 220,
          endMs: now + 4200 + idx * 220,
        };
      });
      activeSiegeReinforcementsRef.current = [
        ...activeSiegeReinforcementsRef.current.filter((r) => now < r.endMs),
        ...spawned,
      ];
      engineRef.current?.requestRedraw();
    }
    onSiegeGate?.(gateId, damage);
  };

  const handleToggleFilterKind = (kind: HybridResourceKind) => {
    setActiveFilterKinds((prev) => {
      const next = prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind];
      activeFilterKindsRef.current = next;
      lastSearchCursorRef.current = { key: "", index: 0 };
      engineRef.current?.requestRedraw();
      return next;
    });
  };

  const handleToggleFilterLevel = (level: number) => {
    setActiveFilterLevels((prev) => {
      const next = prev.includes(level) ? prev.filter((l) => l !== level) : [...prev, level];
      activeFilterLevelsRef.current = next;
      lastSearchCursorRef.current = { key: "", index: 0 };
      engineRef.current?.requestRedraw();
      return next;
    });
  };

  const handleClearFilters = () => {
    setActiveFilterKinds([]);
    setActiveFilterLevels([]);
    setHighlightedTile(null);
    activeFilterKindsRef.current = [];
    activeFilterLevelsRef.current = [];
    highlightedTileRef.current = null;
    lastSearchCursorRef.current = { key: "", index: 0 };
    engineRef.current?.requestRedraw();
  };

  const handleJumpNearestFiltered = (): string | null => {
    const engine = engineRef.current;
    if (!engine) return null;
    const kinds = activeFilterKindsRef.current;
    const levels = activeFilterLevelsRef.current;
    const biomeConfig = SEASON_BIOMES[biomeId];
    const myCastle = hybridPlayerCastlesRef.current.find((pc) => pc.isMine);
    const originGx = myCastle ? myCastle.gx : cameraCoord[0];
    const originGz = myCastle ? myCastle.gz : cameraCoord[1];
    const anchors: HybridFootprintAnchor[] = [
      ...CONTINENT_LANDMARKS.map((lm) => ({
        gx: lm.gx,
        gz: lm.gz,
        kind: (lm.kind === "CAPITAL" ? "CAPITAL" : lm.kind === "BRIDGE" ? "BRIDGE" : "FORTRESS") as HybridFootprintAnchor["kind"],
      })),
      ...hybridPlayerCastlesRef.current.map((pc) => ({ gx: pc.gx, gz: pc.gz, kind: "PLAYER_CASTLE" as const })),
      ...hybridGatesRef.current.map((g) => ({ gx: g.gx, gz: g.gz, kind: "GATE" as const })),
    ];
    const reserved = buildHybridReservedTileSet(anchors);
    const emptyOwners = new Map<number, AllianceOwner>();
    const searchKey = `${[...kinds].sort().join(",")}|${[...levels].sort((a, b) => a - b).join(",")}`;
    const nextIdx = lastSearchCursorRef.current.key === searchKey ? lastSearchCursorRef.current.index + 1 : 0;
    const found = findNearestHybridResourceTile({
      originGx,
      originGz,
      kinds,
      levels,
      maxRadius: 110,
      matchIndex: nextIdx,
      sampleTile: (gx, gz) => {
        const tile = getTileInfo(gx, gz, biomeConfig, emptyOwners);
        const nearHome = hybridPlayerCastlesRef.current.some(
          (pc) => Math.abs(pc.gx - gx) <= 4 && Math.abs(pc.gz - gz) <= 4
        );
        return sampleHybridResourceAtTile(tile, biomeConfig, reserved, nearHome);
      },
    });
    if (!found) {
      return "주변 110칸 안에서 일치하는 자원지를 찾지 못했습니다.";
    }
    const kindName = found.kind === "GRAIN" ? "식량" : found.kind === "TIMBER" ? "목재" : found.kind === "STONE" ? "석재" : "철광";
    lastSearchCursorRef.current = { key: searchKey, index: nextIdx };
    setHighlightedTile({ gx: found.gx, gz: found.gz });
    highlightedTileRef.current = { gx: found.gx, gz: found.gz };
    engine.jumpToTile(found.gx, found.gz, true);
    engine.setZoomDistance(30);
    engine.requestRedraw();
    return `${kindName} Lv.${found.level} (${found.gx}, ${found.gz}) · 거리 ${Math.round(found.distance)}칸`;
  };

  return (
    <div className="relative z-0 isolate h-full w-full overflow-hidden bg-stone-950 select-none">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab active:cursor-grabbing"
      />
      <canvas
        ref={spriteCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Stage 6 Seamless 45-Degree Diamond World Map */}
      {telemetry.zoomStage === 6 && (
        <canvas
          ref={diamondRef}
          onClick={handleDiamondClick}
          onWheel={handleDiamondWheel}
          title="대륙 아무 곳이나 클릭하면 해당 좌표로 즉시 2.5D 줌인"
          className="absolute inset-0 z-10 block h-full w-full cursor-crosshair"
        />
      )}


      {/* Projected 2.5D Landmark & Resource Labels */}
      {telemetry.zoomStage < 6 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {labels.map((lbl) => (
            <div
              key={lbl.id}
              style={{
                transform: `translate3d(${lbl.x}px, ${lbl.y}px, 0) translate(-50%, -50%) scale(${lbl.scale})`,
              }}
              className="absolute left-0 top-0 will-change-transform"
            >
              {lbl.kind === "RESOURCE" ? (
                <span
                  className="font-serif text-base font-black tracking-tight text-amber-100"
                  style={{
                    textShadow: "0 2px 4px rgba(0,0,0,0.95), 0 0 8px rgba(0,0,0,0.85)",
                  }}
                >
                  {lbl.text}
                </span>
              ) : (
                <div className="flex items-center gap-1.5 rounded-full border border-amber-300/75 bg-stone-950/88 px-2 py-0.5 shadow-lg backdrop-blur-sm">
                  <span className={`h-2 w-2 rounded-full ${OWNER_DOT[lbl.owner]}`} />
                  <span className="text-[11px] font-bold text-amber-100">{lbl.text}</span>
                  <span className="text-[10px] font-semibold text-amber-300/90">
                    Lv.{lbl.level}
                  </span>
                </div>
              )}
            </div>
          ))}

          {/* Stationed & Home-Guard 2.5D Squad Formations */}
          {garrisonOverlays.map((g) => (
            <button
              key={`garrison-${g.id}`}
              type="button"
              onClick={() => onSelectTileRef.current(g.q, g.r)}
              style={{
                transform: `translate3d(${g.x}px, ${g.y}px, 0) translate(-50%, -72%)`,
              }}
              className="pointer-events-auto absolute left-0 top-0 flex flex-col items-center will-change-transform transition-transform hover:brightness-110"
            >
              <div className="relative flex items-center justify-center">
                {g.side === "FRIENDLY" && (
                  <div
                    className="pointer-events-none absolute bottom-0 rounded-full border border-sky-400/80 bg-sky-500/18 shadow-[0_0_12px_rgba(56,189,248,0.45)]"
                    style={{
                      width: `${Math.round(g.spriteSizePx * 1.06)}px`,
                      height: `${Math.round(g.spriteSizePx * 0.42)}px`,
                    }}
                  />
                )}
                <div
                  className="pointer-events-none absolute bottom-1 rounded-full bg-black/40 blur-[2px]"
                  style={{
                    width: `${Math.round(g.spriteSizePx * 0.72)}px`,
                    height: `${Math.round(g.spriteSizePx * 0.24)}px`,
                  }}
                />
                <img
                  src={g.troopSpriteUrl}
                  alt={g.label}
                  draggable={false}
                  style={{ width: `${g.spriteSizePx}px`, height: `${g.spriteSizePx}px` }}
                  className="relative object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.55)]"
                />
              </div>
              <div
                className={`-mt-2 flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold shadow-md backdrop-blur-sm whitespace-nowrap ${
                  g.side === "FRIENDLY"
                    ? "border-sky-300/85 bg-stone-950/90 text-sky-100"
                    : "border-rose-400/80 bg-rose-950/90 text-rose-100"
                }`}
              >
                {g.side === "FRIENDLY" && (
                  <span className="text-[9px] text-sky-300" aria-label="주둔방어">
                    🛡️
                  </span>
                )}
                <span>{g.label}</span>
                <span className="font-mono text-[9px] text-amber-300">
                  {g.troopsCount.toLocaleString()}
                </span>
                {g.stackCount > 1 && (
                  <span className="rounded bg-rose-700 px-1 text-[8px] text-white">
                    x{g.stackCount}
                  </span>
                )}
              </div>
            </button>
          ))}


          {/* Cheonha-style Active 2.5D Tile Capture Progress Rings & Flags */}
          {captureOverlays.map((cap) => (
            <div
              key={`cap-${cap.tileKey}`}
              style={{
                transform: `translate3d(${cap.x}px, ${cap.y}px, 0) translate(-50%, -72%)`,
              }}
              className="absolute left-0 top-0 flex flex-col items-center will-change-transform"
            >
              <div className="relative flex items-center justify-center">
                <div
                  className="pointer-events-none absolute -inset-2 animate-ping rounded-full border-2 border-sky-400/80 bg-sky-400/15"
                />
                <div
                  className="pointer-events-none absolute bottom-1 rounded-full border border-sky-300/85 bg-sky-500/25"
                  style={{
                    width: `${Math.round(cap.spriteSizePx * 0.92)}px`,
                    height: `${Math.round(cap.spriteSizePx * 0.34)}px`,
                  }}
                />
                <img
                  src={cap.troopSpriteUrl}
                  alt={cap.commanderName}
                  draggable={false}
                  style={{ width: `${cap.spriteSizePx}px`, height: `${cap.spriteSizePx}px` }}
                  className="relative object-contain drop-shadow-[0_5px_8px_rgba(0,0,0,0.65)]"
                />
              </div>
              <div className="-mt-2 flex flex-col items-center rounded-md border border-sky-300/90 bg-slate-950/92 px-2.5 py-1 shadow-xl backdrop-blur-sm">
                <div className="flex items-center gap-1 whitespace-nowrap text-[10px] font-black text-sky-200">
                  <span>🚩 점령 중 {cap.progressPct}%</span>
                  <span className="font-mono text-[9px] text-amber-300">{cap.remainingSeconds}초</span>
                </div>
                <div className="mt-0.5 h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-all duration-100"
                    style={{ width: `${cap.progressPct}%` }}
                  />
                </div>
                <div className="mt-0.5 whitespace-nowrap text-[9px] font-bold text-slate-300">
                  {cap.commanderName} · {cap.squadName}
                </div>
              </div>
            </div>
          ))}

          {/* 정찰 완료 타일 인텔 맵 뱃지 */}
          {scoutOverlays.map((sc) => (
            <div
              key={`scout-${sc.key}`}
              style={{
                transform: `translate3d(${sc.x}px, ${sc.y}px, 0) translate(-50%, -100%)`,
              }}
              className="absolute left-0 top-0 whitespace-nowrap rounded-full border border-sky-300/85 bg-sky-950/92 px-2 py-0.5 text-[9.5px] font-black text-sky-100 shadow-md will-change-transform"
            >
              🦅 {sc.counterLabel}
            </div>
          ))}

          {/* Live Clash Bursts */}
          {clashOverlays.map((c) => (
            <div
              key={c.id}
              style={{
                transform: `translate3d(${c.x}px, ${c.y}px, 0) translate(-50%, -50%)`,
              }}
              className="absolute left-0 top-0 animate-bounce will-change-transform"
            >
              <div className="rounded-full border border-amber-300 bg-rose-900/95 px-2.5 py-0.5 text-[11px] font-black text-amber-100 shadow-lg whitespace-nowrap">
                ⚔️ {c.label}
              </div>
            </div>
          ))}

          {/* In-World 2.5D Floating Capture & Combat Feedback Texts */}
          {floatingTextOverlays.map((ft) => (
            <div
              key={ft.id}
              style={{
                transform: `translate3d(${ft.x}px, ${ft.y}px, 0) translate(-50%, -50%)`,
                opacity: ft.opacity,
                color: ft.color,
                textShadow: "0 2px 6px rgba(0,0,0,0.95), 0 0 10px rgba(0,0,0,0.85)",
              }}
              className="absolute left-0 top-0 whitespace-nowrap text-xs font-black tracking-tight will-change-transform"
            >
              {ft.text}
            </div>
          ))}
        </div>
      )}

      {/* 2.5D 야외 황건적·산적 순찰 토벌 & 장수 필살기 컷인 오버레이 */}
      {telemetry.zoomStage < 6 && (
        <ContinentBanditAndCutinOverlay
          banditOverlays={banditOverlays}
          selectedBandit={selectedBandit}
          mySquads={mySquads}
          activeCutin={activeCutin}
          onSelectBandit={setSelectedBandit}
          onDispatchBanditRaid={handleDispatchBanditRaid}
        />
      )}

      {/* Cheonha-style Multi-Select Filter Highlight & Nearest Jump Popover */}
      {telemetry.zoomStage < 6 && (
        <ContinentResourceSearchPopover
          activeKinds={activeFilterKinds}
          activeLevels={activeFilterLevels}
          showResourceLevels={showResourceLevels}
          showSupplyRange={showSupplyRange}
          onToggleKind={handleToggleFilterKind}
          onToggleLevel={handleToggleFilterLevel}
          onClearFilters={handleClearFilters}
          onToggleResourceLevels={(next) => {
            setShowResourceLevels(next);
            showResourceLevelsRef.current = next;
            engineRef.current?.requestRedraw();
          }}
          onToggleSupplyRange={(next) => {
            setShowSupplyRange(next);
            showSupplyRangeRef.current = next;
            engineRef.current?.requestRedraw();
          }}
          onJumpNearestFiltered={handleJumpNearestFiltered}
        />
      )}

      {/* 영토 소유 색상 범례 (내 영지 / 아군 / 적군) */}
      {telemetry.zoomStage < 6 && (
        <div className="pointer-events-none absolute left-16 top-[56px] z-20 flex items-center gap-2.5 rounded-full border border-amber-300/35 bg-stone-950/82 px-3 py-1 text-[10.5px] font-bold text-stone-200 shadow-lg backdrop-blur-sm">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border border-sky-300 bg-blue-500/80" />
            내 영지
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border border-emerald-300 bg-emerald-500/80" />
            아군
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border border-rose-300 bg-red-500/80" />
            적군
          </span>
        </div>
      )}

      {/* P2 & P3: Season 1 256x256 Border, Gate/Bridge Siege, Alliance Rally, 3-Day Donation Trigger & Graphics Quality */}
      <ContinentStrategicOverlay
        zoomStage={telemetry.zoomStage}
        borderPolyline={borderPolyline}
        projectedGates={projectedGates}
        projectedRallies={projectedRallies}
        zoneSummary={zoneSummary}
        coreDurabilityPct={coreDurabilityPct}
        coreCapturedBySide={coreCapturedBySide}
        graphicsQuality={graphicsQuality}
        onCycleGraphicsQuality={() => setGraphicsQuality((prev) => cycleGraphicsQuality(prev))}
        onSiegeGate={handleSiegeGateWithReinforcements}
        onDeclareGateRally={onDeclareGateRally}
        onSelectRally={onSelectRally}
        onOpenSeason3DayWar={onOpenSeason3DayWar}
      />
    </div>
  );
}
