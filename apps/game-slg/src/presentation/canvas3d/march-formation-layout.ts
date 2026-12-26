import type { PlayerGeneralEntity, SquadEntity } from "@/domain/entities/game-models";
import type { TroopType } from "@/domain/value-objects/troop-type";

export interface MarchFormationUnitSlot {
  readonly slotIndex: number;
  readonly troopType: TroopType;
  readonly x: number;
  readonly y: number;
  readonly sizePx: number;
  readonly isLead: boolean;
  readonly phaseOffset: number;
}

const APTITUDE_RANK_SCORE: Readonly<Record<string, number>> = {
  S: 4,
  A: 3,
  B: 2,
  C: 1,
};

const TROOP_PRIORITY: ReadonlyArray<TroopType> = [
  "CAVALRY",
  "SPEAR",
  "SHIELD",
  "ARCHER",
  "SIEGE",
];

const TROOP_ICON: Readonly<Record<TroopType, string>> = {
  CAVALRY: "🐎",
  SPEAR: "🔱",
  SHIELD: "🛡️",
  ARCHER: "🏹",
  SIEGE: "🪨",
};

const AI_MIXED_COMPANIONS: Readonly<Record<TroopType, ReadonlyArray<readonly [TroopType, TroopType]>>> = {
  CAVALRY: [
    ["SPEAR", "ARCHER"],
    ["CAVALRY", "SPEAR"],
    ["SHIELD", "ARCHER"],
  ],
  SPEAR: [
    ["SHIELD", "ARCHER"],
    ["CAVALRY", "SHIELD"],
    ["SPEAR", "ARCHER"],
  ],
  SHIELD: [
    ["SPEAR", "ARCHER"],
    ["ARCHER", "CAVALRY"],
    ["SPEAR", "SIEGE"],
  ],
  ARCHER: [
    ["SHIELD", "SPEAR"],
    ["CAVALRY", "SHIELD"],
    ["SPEAR", "ARCHER"],
  ],
  SIEGE: [
    ["SHIELD", "ARCHER"],
    ["SPEAR", "SHIELD"],
  ],
};

/**
 * 무장 1명의 병종 적성(S/A/B/C)에서 대표 병종을 결정한다.
 * 《삼국지: 천하결전》처럼 무장마다 고유 병종이 드러나도록 최고 적성 병종을 선택하며,
 * 동점일 때는 부대 대표 병종(fallbackTroop)을 우선한다.
 */
export function resolveGeneralSignatureTroop(
  aptitudes: Readonly<Record<TroopType, string>> | undefined,
  fallbackTroop: TroopType
): TroopType {
  if (!aptitudes) return fallbackTroop;
  let bestTroop: TroopType = fallbackTroop;
  let bestScore = APTITUDE_RANK_SCORE[aptitudes[fallbackTroop] ?? "B"] ?? 2;

  for (const t of TROOP_PRIORITY) {
    const score = APTITUDE_RANK_SCORE[aptitudes[t] ?? "C"] ?? 1;
    if (score > bestScore) {
      bestScore = score;
      bestTroop = t;
    }
  }
  return bestTroop;
}

/**
 * 3인 편성 부대(주장 + 부장1 + 부장2)에서 각 무장의 병종 배열(최대 3개)을 추출한다.
 */
export function resolveSquadFormationTroops(
  squad: Pick<SquadEntity, "troopType" | "commanderPgId" | "vice1PgId" | "vice2PgId">,
  generalByPgId: ReadonlyMap<string, PlayerGeneralEntity>
): ReadonlyArray<TroopType> {
  const pgIds = [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId];
  const resolved: TroopType[] = [];
  for (const pgId of pgIds) {
    if (!pgId) continue;
    const pg = generalByPgId.get(pgId);
    if (!pg) continue;
    resolved.push(resolveGeneralSignatureTroop(pg.general.aptitudes, squad.troopType));
  }
  return resolved.length > 0 ? resolved : [squad.troopType];
}

/**
 * AI/NPC 행군처럼 개별 무장 슬롯이 없는 부대도 3인 혼성 대형(주장 + 좌익 + 우익)으로
 * 결정론적으로 연출해 전장 전체가 《삼국지: 천하결전》식 3부대 행군으로 통일되도록 한다.
 */
export function deriveAiFormationTroops(
  leadTroop: TroopType,
  seedId: string
): ReadonlyArray<TroopType> {
  let hash = 0;
  for (let i = 0; i < seedId.length; i++) {
    hash = (hash * 31 + seedId.charCodeAt(i)) | 0;
  }
  const variants = AI_MIXED_COMPANIONS[leadTroop] ?? [["SHIELD", "ARCHER"]];
  const [leftWing, rightWing] = variants[Math.abs(hash) % variants.length];
  return [leadTroop, leftWing, rightWing];
}

/**
 * 부대 중심(unitPx, unitPy)과 진행 방향(nextPx, nextPy)을 기준으로
 * 1~3명 무장의 병종 스프라이트를 V자 쐐기 대형으로 배치하고,
 * 화면 Y축 기준 뒤→앞(Painter's Order)으로 정렬해 반환한다.
 */
export function computeMarchFormationSlots(
  unitPx: number,
  unitPy: number,
  nextPx: number,
  nextPy: number,
  baseSize: number,
  troops: ReadonlyArray<TroopType>
): ReadonlyArray<MarchFormationUnitSlot> {
  const list = troops.length > 0 ? troops.slice(0, 3) : (["CAVALRY"] as const);
  if (list.length === 1) {
    return [
      {
        slotIndex: 0,
        troopType: list[0],
        x: unitPx,
        y: unitPy,
        sizePx: Math.round(baseSize * 0.88),
        isLead: true,
        phaseOffset: 0,
      },
    ];
  }

  const dx = nextPx - unitPx;
  const dy = nextPy - unitPy;
  const dist = Math.hypot(dx, dy);
  const dirX = dist > 0.5 ? dx / dist : 1;
  const dirY = dist > 0.5 ? dy / dist : 0;
  const perpX = -dirY;
  const perpY = dirX;

  const leadPush = baseSize * 0.24;
  const rearPull = baseSize * 0.2;
  const wingSpread = baseSize * 0.27;

  const slots: MarchFormationUnitSlot[] = [];

  // Slot 0: 주장 (선봉 중앙)
  slots.push({
    slotIndex: 0,
    troopType: list[0],
    x: unitPx + dirX * leadPush,
    y: unitPy + dirY * leadPush,
    sizePx: Math.round(baseSize * 0.78),
    isLead: true,
    phaseOffset: 0,
  });

  if (list.length === 2) {
    // 2인 편성: 후방 좌측 보조
    slots.push({
      slotIndex: 1,
      troopType: list[1],
      x: unitPx - dirX * rearPull + perpX * (wingSpread * 0.55),
      y: unitPy - dirY * rearPull + perpY * (wingSpread * 0.55),
      sizePx: Math.round(baseSize * 0.7),
      isLead: false,
      phaseOffset: 2.1,
    });
  } else {
    // 3인 편성: V자 쐐기 대형 (좌익 부장1 + 우익 부장2)
    slots.push({
      slotIndex: 1,
      troopType: list[1],
      x: unitPx - dirX * rearPull + perpX * wingSpread,
      y: unitPy - dirY * rearPull + perpY * wingSpread,
      sizePx: Math.round(baseSize * 0.68),
      isLead: false,
      phaseOffset: 2.1,
    });
    slots.push({
      slotIndex: 2,
      troopType: list[2],
      x: unitPx - dirX * rearPull - perpX * wingSpread,
      y: unitPy - dirY * rearPull - perpY * wingSpread,
      sizePx: Math.round(baseSize * 0.68),
      isLead: false,
      phaseOffset: 4.2,
    });
  }

  return slots.sort((a, b) => a.y - b.y);
}

/**
 * 3인 병종 구성을 컴팩트한 아이콘 열(예: 🐎🔱🏹)로 포맷한다.
 */
export function formatTroopFormationIcons(troops: ReadonlyArray<TroopType>): string {
  return troops
    .slice(0, 3)
    .map((t) => TROOP_ICON[t] ?? "⚔️")
    .join("");
}
