import type { AllianceCityBuildingId } from "./cheongyeol-alliance-buildings";
import {
  createAllianceForwardCamp,
  createFourGateCitySiege,
  type AllianceForwardCampEntity,
  type CityGateSiegeState,
  type GateDirection,
  type SiegeCampEntity,
} from "./cheongyeol-siege-camp";

/**
 * MOD-25: 《삼국지: 천하결전》 낙양 4성문 공성 대영 · 전진 동맹 주둔지 · 성지 건물 실서버 DB 영속화 정책
 * - buildings_json.luoyang_siege_ops 에 영속화 + 실서버 정철(iron) 차감 검증
 */

export interface LuoyangSiegeOpsState {
  readonly tick: number;
  readonly gates: ReadonlyArray<CityGateSiegeState>;
  readonly campByDir: Partial<Record<GateDirection, SiegeCampEntity>>;
  readonly allianceCamps: ReadonlyArray<AllianceForwardCampEntity>;
  readonly builtCityBuildings: ReadonlyArray<AllianceCityBuildingId>;
  readonly battleLog: ReadonlyArray<string>;
}

export function createInitialLuoyangSiegeOpsState(): LuoyangSiegeOpsState {
  return {
    tick: 10,
    gates: createFourGateCitySiege(512, 512, "LUOYANG"),
    campByDir: {},
    allianceCamps: [
      createAllianceForwardCamp({
        id: "ally-camp-dongguan",
        allianceSide: "BLUE",
        name: "동관 전진 동맹 주둔지",
        gx: 486,
        gz: 512,
      }),
      createAllianceForwardCamp({
        id: "ally-camp-hulao",
        allianceSide: "BLUE",
        name: "호로관 전진 동맹 주둔지",
        gx: 536,
        gz: 518,
      }),
    ],
    builtCityBuildings: [],
    battleLog: [
      "낙양 4성문(북·남·서·동문) 외곽 공성 대영 지기가 탐지되었습니다. 지기를 점령해 공성 주둔지를 건설하세요.",
    ],
  };
}

export function hydrateLuoyangSiegeOpsState(raw: unknown): LuoyangSiegeOpsState {
  const fallback = createInitialLuoyangSiegeOpsState();
  if (!raw || typeof raw !== "object") return fallback;
  const obj = raw as Record<string, unknown>;
  const rawTick = Number(obj.tick ?? fallback.tick);
  const tick = Number.isFinite(rawTick) && rawTick >= 1 ? Math.floor(rawTick) : fallback.tick;
  const gates =
    Array.isArray(obj.gates) && obj.gates.length > 0
      ? (obj.gates as ReadonlyArray<CityGateSiegeState>)
      : fallback.gates;
  const campByDir =
    obj.campByDir && typeof obj.campByDir === "object"
      ? (obj.campByDir as Partial<Record<GateDirection, SiegeCampEntity>>)
      : {};
  const allianceCamps =
    Array.isArray(obj.allianceCamps) && obj.allianceCamps.length > 0
      ? (obj.allianceCamps as ReadonlyArray<AllianceForwardCampEntity>)
      : fallback.allianceCamps;
  const builtCityBuildings = Array.isArray(obj.builtCityBuildings)
    ? Array.from(
        new Set(obj.builtCityBuildings.filter((v): v is AllianceCityBuildingId => typeof v === "string"))
      )
    : [];
  const battleLog =
    Array.isArray(obj.battleLog) && obj.battleLog.length > 0
      ? obj.battleLog.filter((v): v is string => typeof v === "string").slice(0, 10)
      : fallback.battleLog;

  return {
    tick,
    gates,
    campByDir,
    allianceCamps,
    builtCityBuildings,
    battleLog,
  };
}

export function evaluateLuoyangSiegeOpsSave(params: {
  readonly nextState: unknown;
  readonly currentIron: number;
  readonly ironCost?: number;
}):
  | { readonly ok: false; readonly reason: string }
  | {
      readonly ok: true;
      readonly nextIron: number;
      readonly sanitizedState: LuoyangSiegeOpsState;
    } {
  const cost = Math.max(0, Math.floor(Number(params.ironCost ?? 0) || 0));
  if (params.currentIron < cost) {
    return {
      ok: false,
      reason: `정철이 부족합니다. (필요 ${cost.toLocaleString()} / 보유 ${params.currentIron.toLocaleString()})`,
    };
  }
  const sanitizedState = hydrateLuoyangSiegeOpsState(params.nextState);
  return {
    ok: true,
    nextIron: Math.max(0, params.currentIron - cost),
    sanitizedState,
  };
}
