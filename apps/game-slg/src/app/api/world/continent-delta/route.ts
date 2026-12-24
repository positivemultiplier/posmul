import { NextResponse, type NextRequest } from "next/server";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import {
  findContinentPath,
  validateCastlePlacement,
} from "@/presentation/canvas3d/continent-pathfinder";
import {
  CONTINENT_GRID_COUNT,
  getTileInfo,
  SEASON_BIOMES,
  tileKey,
  type AllianceOwner,
  type SeasonBiomeId,
} from "@/presentation/canvas3d/heightmap-generator";

interface TileDeltaRecord {
  readonly biomeId: SeasonBiomeId;
  readonly gx: number;
  readonly gz: number;
  readonly owner: AllianceOwner;
  readonly updatedAt: string;
}

// Graceful process-level fallback when vertical_game.continent_tile_deltas migration is not yet applied
const memoryDeltaStore = new Map<string, TileDeltaRecord>();

function memKey(biomeId: SeasonBiomeId, gx: number, gz: number): string {
  return `${biomeId}:${tileKey(gx, gz)}`;
}

function parseBiomeId(raw: unknown): SeasonBiomeId {
  if (raw === "chibi" || raw === "northern") return raw;
  return "zhongyuan";
}

function isValidCoord(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < CONTINENT_GRID_COUNT;
}

function isValidOwner(v: unknown): v is AllianceOwner {
  return v === 0 || v === 1 || v === 2 || v === 3;
}

async function readDeltasFromDb(
  biomeId: SeasonBiomeId,
  minGx: number,
  maxGx: number,
  minGz: number,
  maxGz: number
): Promise<{ source: "supabase" | "memory"; deltas: TileDeltaRecord[] }> {
  try {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("continent_tile_deltas")
      .select("biome_id, gx, gz, owner, updated_at")
      .eq("biome_id", biomeId)
      .gte("gx", minGx)
      .lte("gx", maxGx)
      .gte("gz", minGz)
      .lte("gz", maxGz)
      .limit(2000);

    if (!error && Array.isArray(data)) {
      const deltas: TileDeltaRecord[] = data.map((row) => ({
        biomeId: parseBiomeId(row.biome_id),
        gx: Number(row.gx),
        gz: Number(row.gz),
        owner: (isValidOwner(Number(row.owner)) ? Number(row.owner) : 0) as AllianceOwner,
        updatedAt: String(row.updated_at ?? new Date().toISOString()),
      }));
      return { source: "supabase", deltas };
    }
  } catch {
    // Fall back gracefully to server memory store
  }

  const deltas: TileDeltaRecord[] = [];
  for (const rec of memoryDeltaStore.values()) {
    if (
      rec.biomeId === biomeId &&
      rec.gx >= minGx &&
      rec.gx <= maxGx &&
      rec.gz >= minGz &&
      rec.gz <= maxGz
    ) {
      deltas.push(rec);
    }
  }
  return { source: "memory", deltas };
}

async function persistDeltaToDb(
  record: TileDeltaRecord
): Promise<"supabase" | "memory"> {
  memoryDeltaStore.set(memKey(record.biomeId, record.gx, record.gz), record);
  try {
    const db = getGameAdminClient();
    const { error } = await db
      .schema("vertical_game")
      .from("continent_tile_deltas")
      .upsert(
        {
          biome_id: record.biomeId,
          gx: record.gx,
          gz: record.gz,
          owner: record.owner,
          updated_at: record.updatedAt,
        },
        { onConflict: "biome_id,gx,gz" }
      );
    if (!error) return "supabase";
  } catch {
    // Keep in-memory fallback without throwing
  }
  return "memory";
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const biomeId = parseBiomeId(searchParams.get("biome"));
  const minGx = Math.max(0, Number(searchParams.get("minGx") ?? 0));
  const maxGx = Math.min(CONTINENT_GRID_COUNT - 1, Number(searchParams.get("maxGx") ?? CONTINENT_GRID_COUNT - 1));
  const minGz = Math.max(0, Number(searchParams.get("minGz") ?? 0));
  const maxGz = Math.min(CONTINENT_GRID_COUNT - 1, Number(searchParams.get("maxGz") ?? CONTINENT_GRID_COUNT - 1));

  const result = await readDeltasFromDb(biomeId, minGx, maxGx, minGz, maxGz);
  return NextResponse.json({
    ok: true,
    biomeId,
    source: result.source,
    count: result.deltas.length,
    deltas: result.deltas,
  });
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "잘못된 JSON 요청입니다." }, { status: 400 });
  }

  const action = String(body.action ?? "capture");
  const biomeId = parseBiomeId(body.biome);
  const biome = SEASON_BIOMES[biomeId];
  const gx = Number(body.gx);
  const gz = Number(body.gz);

  if (!isValidCoord(gx) || !isValidCoord(gz)) {
    return NextResponse.json({ ok: false, error: "유효하지 않은 대륙 좌표입니다." }, { status: 400 });
  }

  if (action === "validate_castle") {
    const verdict = validateCastlePlacement(gx, gz, biome, {
      season1Only: body.season1Only !== false,
    });
    return NextResponse.json({ ok: verdict.ok, verdict });
  }

  if (action === "pathfind") {
    const fromGx = Number(body.fromGx);
    const fromGz = Number(body.fromGz);
    if (!isValidCoord(fromGx) || !isValidCoord(fromGz)) {
      return NextResponse.json({ ok: false, error: "유효하지 않은 출발 좌표입니다." }, { status: 400 });
    }
    const route = findContinentPath(fromGx, fromGz, gx, gz, biome);
    return NextResponse.json({ ok: route.ok, route });
  }

  // Default action: server-authoritative tile capture (Sparse Delta persistence)
  const owner = Number(body.owner);
  if (!isValidOwner(owner)) {
    return NextResponse.json({ ok: false, error: "유효하지 않은 연맹 소유자 코드입니다." }, { status: 400 });
  }

  const tile = getTileInfo(gx, gz, biome, new Map());
  if (!tile.passable) {
    return NextResponse.json(
      {
        ok: false,
        error: tile.isWater
          ? "강물 타일은 점령할 수 없습니다. 교량/나루터를 통해 도하하세요."
          : "연결 산맥 타일은 점령할 수 없습니다. 관문을 통해 돌파하세요.",
      },
      { status: 400 }
    );
  }

  const record: TileDeltaRecord = {
    biomeId,
    gx,
    gz,
    owner,
    updatedAt: new Date().toISOString(),
  };
  const source = await persistDeltaToDb(record);

  return NextResponse.json({
    ok: true,
    source,
    delta: record,
  });
}
