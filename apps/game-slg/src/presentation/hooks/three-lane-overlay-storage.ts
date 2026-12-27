import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import { recalculateSquadsMaxTroops } from "@/domain/services/troop-capacity-policy";
import type { BattleReportEntity, HexTileEntity } from "@/domain/entities/game-models";

export interface PersistedGeneralProgress {
  readonly level: number;
  readonly exp: number;
}

export interface PersistedThreeLaneOverlay {
  readonly tilesByKey: Record<string, HexTileEntity>;
  readonly squadTroopsById: Record<string, number>;
  readonly generalProgressById?: Record<string, PersistedGeneralProgress>;
  readonly battleReports?: ReadonlyArray<BattleReportEntity>;
  readonly loopBuiltRoadCount: number;
  readonly updatedAt: number;
}

const STORAGE_PREFIX = "posmul_slg_three_lane_overlay_v1";
const MAX_PERSISTED_TILES = 400;

export function buildThreeLaneOverlayStorageKey(
  seasonId: string,
  playerId: string | null | undefined
): string {
  const safeSeason = seasonId || "default";
  const safePlayer = playerId || "guest";
  return `${STORAGE_PREFIX}_${safeSeason}_${safePlayer}`;
}

export function loadThreeLaneOverlayState(
  seasonId: string,
  playerId: string | null | undefined,
  storage?: Pick<Storage, "getItem"> | null
): PersistedThreeLaneOverlay | null {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return null;
  try {
    const raw = store.getItem(buildThreeLaneOverlayStorageKey(seasonId, playerId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedThreeLaneOverlay> | null;
    if (!parsed || typeof parsed !== "object") return null;
    const tilesByKey: Record<string, HexTileEntity> = {};
    if (parsed.tilesByKey && typeof parsed.tilesByKey === "object") {
      for (const [key, tile] of Object.entries(parsed.tilesByKey)) {
        if (
          tile &&
          typeof tile === "object" &&
          typeof tile.q === "number" &&
          typeof tile.r === "number"
        ) {
          tilesByKey[key] = tile as HexTileEntity;
        }
      }
    }
    const squadTroopsById: Record<string, number> = {};
    if (parsed.squadTroopsById && typeof parsed.squadTroopsById === "object") {
      for (const [sqId, count] of Object.entries(parsed.squadTroopsById)) {
        if (typeof count === "number" && Number.isFinite(count) && count >= 0) {
          squadTroopsById[sqId] = Math.round(count);
        }
      }
    }
    const generalProgressById: Record<string, PersistedGeneralProgress> = {};
    if (parsed.generalProgressById && typeof parsed.generalProgressById === "object") {
      for (const [pgId, prog] of Object.entries(parsed.generalProgressById)) {
        if (
          prog &&
          typeof prog === "object" &&
          typeof prog.level === "number" &&
          typeof prog.exp === "number" &&
          Number.isFinite(prog.level) &&
          Number.isFinite(prog.exp)
        ) {
          generalProgressById[pgId] = {
            level: Math.max(1, Math.min(50, Math.round(prog.level))),
            exp: Math.max(0, Math.round(prog.exp)),
          };
        }
      }
    }
    const battleReports: BattleReportEntity[] = Array.isArray(parsed.battleReports)
      ? parsed.battleReports
          .filter(
            (r): r is BattleReportEntity =>
              Boolean(r && typeof r === "object" && typeof r.id === "string" && typeof r.targetQ === "number")
          )
          .slice(0, 30)
      : [];
    const loopBuiltRoadCount =
      typeof parsed.loopBuiltRoadCount === "number" && Number.isFinite(parsed.loopBuiltRoadCount)
        ? Math.max(0, Math.round(parsed.loopBuiltRoadCount))
        : 0;
    const updatedAt =
      typeof parsed.updatedAt === "number" && Number.isFinite(parsed.updatedAt)
        ? parsed.updatedAt
        : Date.now();
    return {
      tilesByKey,
      squadTroopsById,
      generalProgressById,
      battleReports,
      loopBuiltRoadCount,
      updatedAt,
    };
  } catch {
    return null;
  }
}

export function saveThreeLaneOverlayState(
  seasonId: string,
  playerId: string | null | undefined,
  state: PersistedThreeLaneOverlay,
  storage?: Pick<Storage, "setItem"> | null
): void {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return;
  try {
    const entries = Object.entries(state.tilesByKey);
    const trimmedTilesByKey =
      entries.length > MAX_PERSISTED_TILES
        ? Object.fromEntries(entries.slice(entries.length - MAX_PERSISTED_TILES))
        : state.tilesByKey;
    const payload: PersistedThreeLaneOverlay = {
      tilesByKey: trimmedTilesByKey,
      squadTroopsById: state.squadTroopsById,
      generalProgressById: state.generalProgressById ?? {},
      battleReports: (state.battleReports ?? []).slice(0, 30),
      loopBuiltRoadCount: Math.max(0, Math.round(state.loopBuiltRoadCount)),
      updatedAt: state.updatedAt || Date.now(),
    };
    store.setItem(
      buildThreeLaneOverlayStorageKey(seasonId, playerId),
      JSON.stringify(payload)
    );
  } catch {
    // localStorage quota exceeded or unavailable — ignore safely
  }
}

/**
 * 새로고침 복원 시 로컬 점령 타일·도로·병력 오버레이를 서버 스냅샷에 안전하게 병합합니다.
 */
export function mergePersistedOverlayIntoSnapshot(
  snapshot: WorldSnapshotDto,
  overlay: PersistedThreeLaneOverlay
): WorldSnapshotDto {
  const tileEntries = Object.entries(overlay.tilesByKey);
  const troopEntries = Object.entries(overlay.squadTroopsById);
  const genProgress = overlay.generalProgressById ?? {};
  const genEntries = Object.entries(genProgress);
  const savedReports = overlay.battleReports ?? [];
  if (
    tileEntries.length === 0 &&
    troopEntries.length === 0 &&
    genEntries.length === 0 &&
    savedReports.length === 0
  ) {
    return snapshot;
  }
  const mergedTileMap = new Map(snapshot.tiles.map((t) => [`${t.q},${t.r}`, t]));
  for (const [k, tile] of tileEntries) {
    mergedTileMap.set(k, tile);
  }
  const mergedSquads = snapshot.mySquads.map((sq) => {
    const savedTroops = overlay.squadTroopsById[sq.id];
    if (typeof savedTroops === "number") {
      return { ...sq, troopsCount: Math.min(sq.maxTroops, Math.max(0, savedTroops)) };
    }
    return sq;
  });
  const mergedGenerals = (snapshot.myGenerals ?? []).map((pg) => {
    const saved = genProgress[pg.id];
    if (!saved) return pg;
    if (saved.level > pg.level || (saved.level === pg.level && saved.exp > pg.exp)) {
      return { ...pg, level: saved.level, exp: saved.exp };
    }
    return pg;
  });
  const syncedSquads =
    snapshot.myPlayer && mergedGenerals.length > 0
      ? recalculateSquadsMaxTroops({
          squads: mergedSquads,
          generals: mergedGenerals,
          barracksLevel: snapshot.myPlayer.buildings?.barracks ?? 1,
        })
      : mergedSquads;
  const seenReportIds = new Set<string>();
  const mergedReports: BattleReportEntity[] = [];
  for (const r of [...savedReports, ...(snapshot.myBattleReports ?? [])]) {
    if (!seenReportIds.has(r.id)) {
      seenReportIds.add(r.id);
      mergedReports.push(r);
    }
  }
  return {
    ...snapshot,
    tiles: Array.from(mergedTileMap.values()),
    mySquads: syncedSquads,
    myGenerals: mergedGenerals,
    myBattleReports: mergedReports.slice(0, 60),
  };
}
