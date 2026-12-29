import type { HexTileEntity, PlayerEntity, SeasonConfig, TerrainType } from "../entities/game-models";
import { HexCoord } from "../value-objects/hex-coord";
import { TROOP_SPEED_FACTOR, type TroopType } from "../value-objects/troop-type";
import {
  calculateLoopMarchDurationSeconds,
  calculateLoopStaminaCost,
  PLAYER_LOOP_NUMBERS,
} from "./player-loop-config";

/** 통행 가능 지형 여부 (산맥·강은 장애물, 관문·성채·자원지는 통행 가능) */
export function isPassableTerrain(terrain: TerrainType): boolean {
  return terrain !== "MOUNTAIN" && terrain !== "RIVER";
}

/** 한국 표준시(KST, UTC+9) 기준 야간 보호 시간대 여부 판정 */
export function isNightShieldActive(season: SeasonConfig, now: Date): boolean {
  const kstHour = (now.getUTCHours() + 9) % 24;
  const start = season.nightShieldStartHour;
  const end = season.nightShieldEndHour;

  if (start === end) return false;
  if (start < end) {
    return kstHour >= start && kstHour < end;
  }
  return kstHour >= start || kstHour < end;
}

/**
 * 인접 타일 개척(연지) 및 영토 상한·보호막 검증
 * - 본인 또는 자속 연맹이 점령한 타일에 인접(거리 1)한 타일만 출진 가능
 */
export function validateMarchTarget(params: {
  readonly player: PlayerEntity;
  readonly targetTile: HexTileEntity;
  readonly friendlyTileKeys: ReadonlySet<string>;
  readonly ownedTileCount: number;
  readonly allowAutoRoad?: boolean;
  readonly canAutoReplaceLowest?: boolean;
  readonly isEnemyHomeCastle?: boolean;
  readonly defenderPlayer?: PlayerEntity | null;
  readonly distanceTiles?: number;
  readonly season: SeasonConfig;
  readonly now: Date;
}): { readonly ok: true; readonly staminaCost: number } | { readonly ok: false; readonly reason: string } {
  const {
    player,
    targetTile,
    friendlyTileKeys,
    ownedTileCount,
    allowAutoRoad = false,
    canAutoReplaceLowest = false,
    isEnemyHomeCastle = false,
    defenderPlayer,
    distanceTiles = 1,
    season,
    now,
  } = params;

  // 이미 타 군주/AI가 소유한 적군 타일은 구버전 DB 지형 불일치여도 공격·점령 허용
  if (!isEnemyHomeCastle && !targetTile.ownerPlayerId && !isPassableTerrain(targetTile.terrain)) {
    return { ok: false, reason: "산맥이나 강은 행군할 수 없습니다. 관문을 통해 우회하세요." };
  }

  // 아군 일반 영토는 재점령 불가 (단, 자동 도로(isRoad=true) 타일은 자원지로 정식 점령 허용)
  if (!isEnemyHomeCastle && targetTile.ownerPlayerId === player.id && !targetTile.isRoad) {
    return { ok: false, reason: "이미 아군이 점령한 영토입니다." };
  }

  if (!isEnemyHomeCastle && player.allianceId && targetTile.ownerAllianceId === player.allianceId) {
    return { ok: false, reason: "같은 연맹의 영토는 공격할 수 없습니다." };
  }

  // 연지(인접 타일) 체크
  const targetCoord = new HexCoord(targetTile.q, targetTile.r);
  const hasAdjacentFriendly = targetCoord
    .neighbors()
    .some((neighbor) => friendlyTileKeys.has(neighbor.key()));

  if (!hasAdjacentFriendly && !allowAutoRoad) {
    return {
      ok: false,
      reason: "인접 영토(연지) 규칙: 본인 또는 연맹 영토와 맞닿은 타일에만 출진할 수 있습니다.",
    };
  }

  // 일반 자원지 점령 시 영토 상한(명성) 체크 (성채·적 주성 공성 또는 자동 저레벨 교체가 가능하면 출진 허용!)
  if (!targetTile.cityId && !isEnemyHomeCastle && ownedTileCount >= player.fameMaxTiles && !canAutoReplaceLowest) {
    return {
      ok: false,
      reason: `영토 상한(${player.fameMaxTiles}칸)에 도달했습니다. 군왕전을 증축하거나 기존 타일을 정리하세요.`,
    };
  }

  // 타 유저 초보자 48시간 보호막 / 면전패(휴전 보호막) 체크
  if (
    defenderPlayer &&
    defenderPlayer.factionType === "USER" &&
    new Date(defenderPlayer.newbieShieldUntil).getTime() > now.getTime()
  ) {
    return { ok: false, reason: "상대 군주가 초보자 보호막(48시간) 상태입니다." };
  }
  if (
    defenderPlayer &&
    defenderPlayer.peaceShieldUntil &&
    new Date(defenderPlayer.peaceShieldUntil).getTime() > now.getTime()
  ) {
    return { ok: false, reason: "상대 군주가 면전패(휴전 보호막) 상태라 침공할 수 없습니다." };
  }

  // 야간 보호(00:00~08:00 KST): 테스트 배속(10x) 시즌은 체력 2배 경고만, 정식(1x) 시즌은 성채 공성 제한
  const nightActive = isNightShieldActive(season, now);
  if (nightActive && season.speedMultiplier <= 1 && targetTile.cityId) {
    return {
      ok: false,
      reason: `야간 보호 시간(${season.nightShieldStartHour}:00~${season.nightShieldEndHour}:00 KST)에는 성채 공성이 제한됩니다.`,
    };
  }

  // 체력 100 기준 단일 상수: 행군 타일당 2 + 전투당 15 소모 (야간 보호 시 2배)
  const baseStamina = calculateLoopStaminaCost({
    distanceTiles: Math.max(1, Math.round(distanceTiles)),
    includeBattle: true,
  });
  const staminaCost = Math.min(
    PLAYER_LOOP_NUMBERS.MAX_STAMINA,
    nightActive ? baseStamina * 2 : baseStamina
  );

  return { ok: true, staminaCost };
}

/**
 * 거리·도로 여부·패배 귀환·병종 속도 배율·시즌 배속을 반영한 행군 소요 시간(초) 계산
 * - player-loop-config.ts 단일 기준: 일반 8초/타일 · 도로 위 5초/타일 · 패배 귀환 6초/타일
 * - 병종 속도 배율(TROOP_SPEED_FACTOR) 유지
 */
export function calculateMarchDurationSeconds(
  origin: HexCoord,
  target: HexCoord,
  troopType: TroopType,
  speedMultiplier: number,
  options?: {
    readonly onRoad?: boolean;
    readonly isDefeatReturn?: boolean;
  }
): number {
  const dist = Math.max(1, origin.distanceTo(target));
  const troopSpeedFactor = TROOP_SPEED_FACTOR[troopType] ?? 1.0;
  return calculateLoopMarchDurationSeconds({
    distanceTiles: dist,
    onRoad: options?.onRoad,
    isDefeatReturn: options?.isDefeatReturn,
    troopSpeedFactor,
    speedMultiplier,
  });
}
