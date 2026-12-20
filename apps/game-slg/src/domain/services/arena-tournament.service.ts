import type {
  BattleOutcome,
  BattleReportEntity,
  GeneralEntity,
  PlayerGeneralEntity,
} from "../entities/game-models";
import type { TroopType } from "../value-objects/troop-type";
import { evaluateMetaSharePenalty, type MetaDeckShareEntry } from "./ai-strategist.service";
import { simulateBattle } from "./battle-simulator.service";
import type { FormationType } from "./synergy-and-formation";
import { META_SPAR_OPPONENTS } from "./tactical-spar.service";

/** 명세서 v3.0 9.2 핵심 TypeScript 정본 계약 */
export type LaneId = "TOP" | "MID" | "BOT";
export type FactionSide = "BLUE" | "RED";
export type BuffCityOption = "ATTACK" | "DEFENSE" | "RESOURCE" | "MARCH_SPEED";
export type AllianceRoleTitle =
  | "SUPREME_COMMANDER"
  | "CORPS_LEADER"
  | "VANGUARD_CAPTAIN"
  | "OFFICER";

export interface BuffCityState {
  readonly cityId: string;
  readonly lane: LaneId;
  readonly ownerSide: FactionSide | null;
  readonly activeBuff: BuffCityOption | null;
  readonly lockedUntilIso: string | null; // 선택 후 4시간 고정
}

export interface FactionAllianceDeployment {
  readonly allianceId: string;
  readonly side: FactionSide;
  readonly slotType: "FIXED_LANE" | "FLEX_HIDDEN";
  readonly assignedLane: LaneId;
  readonly revealedToEnemy: boolean; // 정찰 또는 첫 교전 시 true
}

export interface ArenaSquadSnapshot {
  readonly label: string;
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly generalIds: readonly [string, string, string];
  readonly generalCodes: readonly [string, string, string];
}

export interface ArenaMatchSubmission {
  readonly matchId: string;
  readonly playerId: string;
  readonly side: FactionSide;
  readonly blindDeckHash: string;
  readonly squadSnapshots: ReadonlyArray<{
    readonly troopType: string;
    readonly generalIds: readonly [string, string, string];
  }>;
  readonly predictionClosesAtIso: string; // 교전 3분 전 예측 마감
}

export type ArenaPhase =
  | "BLIND_SUBMIT"
  | "PREDICTION_OPEN"
  | "LIVE_BATTLE"
  | "SETTLED";

export type ArenaSeriesFormat = "BO3" | "BO5";

export interface ArenaDeckSlot {
  readonly slotIndex: number;
  readonly label: string;
  readonly troopType: TroopType;
  readonly formation: FormationType;
  readonly generals: readonly [GeneralEntity, GeneralEntity, GeneralEntity];
  readonly levels: readonly [number, number, number];
}

export interface ArenaOpponentProfile {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly side: FactionSide;
  readonly rating: number;
  readonly tierBadge: string;
  readonly strategySummary: string;
  readonly decks: ReadonlyArray<ArenaDeckSlot>;
}

export interface ArenaPredictionTicket {
  readonly matchId: string;
  readonly predictorPlayerId: string;
  readonly pickedSide: FactionSide;
  readonly stakePmp: number;
  readonly placedAtIso: string;
  readonly predictionClosesAtIso: string;
  /** 경제 헌법 가드레일: PMC 직접 지급 금지 — Prediction 마켓 정산 훅 메타만 기록 */
  readonly rewardChannel: "PREDICTION_MARKET_PMC_HOOK";
}

export interface ArenaPredictionValidation {
  readonly ok: boolean;
  readonly reason?: string;
}

export interface ArenaSetResult {
  readonly setNumber: number;
  readonly blueDeckLabel: string;
  readonly redDeckLabel: string;
  readonly blueTroop: TroopType;
  readonly redTroop: TroopType;
  readonly winnerSide: FactionSide | "DRAW";
  readonly blueLosses: number;
  readonly redLosses: number;
  readonly blueMetaPenaltyPct: number;
  readonly redMetaPenaltyPct: number;
  readonly report: BattleReportEntity;
}

export interface ArenaSeriesResult {
  readonly matchId: string;
  readonly format: ArenaSeriesFormat;
  readonly blueName: string;
  readonly redName: string;
  readonly blueWins: number;
  readonly redWins: number;
  readonly winnerSide: FactionSide | "DRAW";
  readonly sets: ReadonlyArray<ArenaSetResult>;
  readonly gateBonus: GateArenaBonusResult;
  readonly scoutRating: VanguardScoutRating;
  readonly predictionSettlement: {
    readonly settled: boolean;
    readonly pickedSide: FactionSide | null;
    readonly stakePmp: number;
    readonly hit: boolean;
    readonly hookLabel: string;
  };
}

export interface GateArenaBonusResult {
  readonly winnerSide: FactionSide | "DRAW";
  readonly winnerMoraleBonusPct: number;
  readonly winnerSiegeDamageBonusPct: number;
  readonly loserMoralePenaltyPct: number;
  readonly loserStaminaPenalty: number;
  readonly summary: string;
}

export interface VanguardScoutRating {
  readonly grade: "S" | "A" | "B" | "C";
  readonly score: number;
  readonly winRatePct: number;
  readonly mercenaryTag: string;
}

/** 명세서 5장: 교전 개시 전 승자 예측 마켓 오픈 창 (3분 = 180초) */
export const ARENA_PREDICTION_WINDOW_SECONDS = 180;
/** 공정 상한 (+0% P2W): 연무전 전 부대 1,000명 · Lv.30 상한 정규화 */
export const ARENA_FAIR_CAP_TROOPS = 1000;
export const ARENA_FAIR_CAP_LEVEL = 30;

/** 결정론적 블라인드 덱 커밋 해시 생성 (비공개 제출 무결성 검증용) */
export function computeBlindDeckHash(params: {
  readonly matchId: string;
  readonly playerId: string;
  readonly side: FactionSide;
  readonly decks: ReadonlyArray<{
    readonly troopType: string;
    readonly generalIds: readonly [string, string, string];
  }>;
  readonly salt?: string;
}): string {
  const payload = JSON.stringify({
    m: params.matchId,
    p: params.playerId,
    s: params.side,
    d: params.decks.map((d) => `${d.troopType}:${d.generalIds.join(",")}`),
    k: params.salt ?? "posmul-arena-v3",
  });
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return `ARENA-${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`.toUpperCase();
}

/** 3인 1부대 블라인드 제출 검증 (1~3세트, 세트 내 무장 중복 금지) */
export function validateArenaDeckSet(
  decks: ReadonlyArray<ArenaDeckSlot>
): { readonly ok: boolean; readonly reason?: string } {
  if (decks.length < 1 || decks.length > 3) {
    return { ok: false, reason: "연무전 덱은 최소 1개, 최대 3개까지 제출할 수 있습니다." };
  }
  for (const deck of decks) {
    const codes = deck.generals.map((g) => g.code);
    if (new Set(codes).size !== 3) {
      return {
        ok: false,
        reason: `${deck.slotIndex + 1}번 덱에 중복 무장이 있습니다. 서로 다른 3인으로 편성해 주세요.`,
      };
    }
  }
  return { ok: true };
}

/**
 * 명세서 5장 & AGENTS.md 예측 승부조작 차단:
 * - 교전 시작 전(3분 예측 창 마감 전)에만 예측 참여 가능
 * - 참가자 본인 경기에서 상대 진영 역베팅 차단
 * - 참여 재화는 PMP 전용 (PMC 직접 지급 없음)
 */
export function canPlaceArenaPrediction(params: {
  readonly nowMs: number;
  readonly predictionClosesAtIso: string;
  readonly predictorPlayerId: string;
  readonly bluePlayerId: string;
  readonly redPlayerId: string;
  readonly pickedSide: FactionSide;
  readonly stakePmp: number;
}): ArenaPredictionValidation {
  const closeMs = new Date(params.predictionClosesAtIso).getTime();
  if (!Number.isFinite(closeMs) || params.nowMs >= closeMs) {
    return { ok: false, reason: "교전 시작 전 3분 예측 마켓이 마감되었습니다." };
  }
  if (params.stakePmp < 10 || params.stakePmp > 1000) {
    return { ok: false, reason: "예측 참여 PMP는 10 ~ 1,000 PMP 범위여야 합니다." };
  }
  if (params.predictorPlayerId === params.bluePlayerId && params.pickedSide === "RED") {
    return {
      ok: false,
      reason: "승부조작 방지: 본인 출전 경기에서 상대 진영 역베팅은 금지됩니다.",
    };
  }
  if (params.predictorPlayerId === params.redPlayerId && params.pickedSide === "BLUE") {
    return {
      ok: false,
      reason: "승부조작 방지: 본인 출전 경기에서 상대 진영 역베팅은 금지됩니다.",
    };
  }
  return { ok: true };
}

/** 3일천하 관문/핵심성 공성 전 연무전 연계 효과 계산 (명세서 5장) */
export function resolveGateArenaBonus(winnerSide: FactionSide | "DRAW"): GateArenaBonusResult {
  if (winnerSide === "DRAW") {
    return {
      winnerSide: "DRAW",
      winnerMoraleBonusPct: 0,
      winnerSiegeDamageBonusPct: 0,
      loserMoralePenaltyPct: 0,
      loserStaminaPenalty: 0,
      summary: "무승부 — 양 진영 사기·공성 보정 없이 정면 승부 돌입",
    };
  }
  const sideLabel = winnerSide === "BLUE" ? "청진영" : "홍진영";
  const loserLabel = winnerSide === "BLUE" ? "홍진영" : "청진영";
  return {
    winnerSide,
    winnerMoraleBonusPct: 15,
    winnerSiegeDamageBonusPct: 10,
    loserMoralePenaltyPct: -10,
    loserStaminaPenalty: 15,
    summary: `${sideLabel} 승리 → 사기 +15% · 공성 피해 +10% / ${loserLabel} 사기 -10% · 출전 무장 체력 -15`,
  };
}

/** 평일 1일 연무전 성적 기반 주말 3일천하 선봉장 용병 스카우트 평점 산출 */
export function calculateVanguardScoutRating(params: {
  readonly wins: number;
  readonly losses: number;
  readonly counterBonusHits?: number;
}): VanguardScoutRating {
  const total = Math.max(1, params.wins + params.losses);
  const winRatePct = Math.round((params.wins / total) * 100);
  const rawScore = Math.min(
    100,
    Math.round(52 + winRatePct * 0.42 + (params.counterBonusHits ?? 0) * 4)
  );
  if (rawScore >= 86) {
    return {
      grade: "S",
      score: rawScore,
      winRatePct,
      mercenaryTag: "최우선 선봉장 스카우트 대상",
    };
  }
  if (rawScore >= 74) {
    return {
      grade: "A",
      score: rawScore,
      winRatePct,
      mercenaryTag: "1군 선봉장 후보",
    };
  }
  if (rawScore >= 62) {
    return {
      grade: "B",
      score: rawScore,
      winRatePct,
      mercenaryTag: "라인 교전 예비 선봉",
    };
  }
  return {
    grade: "C",
    score: rawScore,
    winRatePct,
    mercenaryTag: "덱 보완 후 재도전 권장",
  };
}

/** 1일 연무전(24시간) 대진 상대 3인 생성 (기존 메타 프리셋 4종 재사용) */
export function createDailyArenaOpponents(): ReadonlyArray<ArenaOpponentProfile> {
  const fire = META_SPAR_OPPONENTS[0]!;
  const burst = META_SPAR_OPPONENTS[1]!;
  const control = META_SPAR_OPPONENTS[2]!;
  const sustain = META_SPAR_OPPONENTS[3]!;

  const toSlot = (
    idx: number,
    op: (typeof META_SPAR_OPPONENTS)[number]
  ): ArenaDeckSlot => ({
    slotIndex: idx,
    label: op.title,
    troopType: op.troopType,
    formation: op.formation,
    generals: [op.members[0]!.general, op.members[1]!.general, op.members[2]!.general],
    levels: [25, 25, 24],
  });

  return [
    {
      id: "arena-op-vanguard",
      name: "홍진영 선봉 · 여포군단",
      title: "1일 연무전 8강 · 속공 메타",
      side: "RED",
      rating: 1480,
      tierBadge: "대장군급 · A",
      strategySummary: "기병 폭딜 + 화공 연소 조합 (인기 덱 점유율 보정 노출)",
      decks: [toSlot(0, burst), toSlot(1, fire), toSlot(2, sustain)],
    },
    {
      id: "arena-op-tactician",
      name: "홍진영 군사 · 와룡책략",
      title: "1일 연무전 4강 · 제어/유지 메타",
      side: "RED",
      rating: 1590,
      tierBadge: "대장군급 · S-",
      strategySummary: "제갈량·사마의 침묵/혼란 제어 + 3군주 철벽 유지",
      decks: [toSlot(0, control), toSlot(1, sustain), toSlot(2, fire)],
    },
    {
      id: "arena-op-champion",
      name: "홍진영 총사령 · 천하결승",
      title: "1일 연무전 결승 · 3덱 로테이션",
      side: "RED",
      rating: 1720,
      tierBadge: "대장군급 · S+",
      strategySummary: "유지 → 폭딜 → 제어 3단 블라인드 로테이션",
      decks: [toSlot(0, sustain), toSlot(1, burst), toSlot(2, control)],
    },
  ];
}

/** 보유 무장으로 기본 3인 1부대 연무전 덱 3세트 자동 구성 */
export function buildDefaultPlayerArenaDecks(params: {
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
}): ReadonlyArray<ArenaDeckSlot> {
  const byId = new Map(params.allGenerals.map((g) => [g.id, g]));
  const owned: Array<{ general: GeneralEntity; level: number }> = [];
  const usedCodes = new Set<string>();
  for (const pg of params.myGenerals) {
    const g = byId.get(pg.generalId);
    if (!g || usedCodes.has(g.code)) continue;
    usedCodes.add(g.code);
    owned.push({ general: g, level: Math.min(ARENA_FAIR_CAP_LEVEL, Math.max(15, pg.level)) });
  }
  for (const g of params.allGenerals) {
    if (owned.length >= 6) break;
    if (usedCodes.has(g.code)) continue;
    usedCodes.add(g.code);
    owned.push({ general: g, level: 22 });
  }

  const pick = (offset: number): readonly [GeneralEntity, GeneralEntity, GeneralEntity] => {
    const a = owned[offset % owned.length]!.general;
    const b = owned[(offset + 1) % owned.length]!.general;
    const c = owned[(offset + 2) % owned.length]!.general;
    return [a, b, c];
  };
  const pickLv = (offset: number): readonly [number, number, number] => [
    owned[offset % owned.length]!.level,
    owned[(offset + 1) % owned.length]!.level,
    owned[(offset + 2) % owned.length]!.level,
  ];

  return [
    {
      slotIndex: 0,
      label: "제1연무대 (주력)",
      troopType: "SPEAR",
      formation: "BALANCED",
      generals: pick(0),
      levels: pickLv(0),
    },
    {
      slotIndex: 1,
      label: "제2연무대 (돌파)",
      troopType: "CAVALRY",
      formation: "FISH_SCALE",
      generals: pick(1),
      levels: pickLv(1),
    },
    {
      slotIndex: 2,
      label: "제3연무대 (수성)",
      troopType: "SHIELD",
      formation: "SQUARE_SHIELD",
      generals: pick(2),
      levels: pickLv(2),
    },
  ];
}

/**
 * 명세서 5장: 3판 2선승(Bo3) 또는 5판 3선승(Bo5) 8라운드 연무전 실행
 * - 기존 battle-simulator.service.ts 그대로 활용
 * - 서버 인기 덱 점유율 대응 보정(0티어 복붙 억제) 자동 적용
 */
export function runArenaSeriesMatch(params: {
  readonly matchId: string;
  readonly format?: ArenaSeriesFormat;
  readonly seed: number;
  readonly blueName: string;
  readonly redName: string;
  readonly blueDecks: ReadonlyArray<ArenaDeckSlot>;
  readonly redDecks: ReadonlyArray<ArenaDeckSlot>;
  readonly prediction?: ArenaPredictionTicket | null;
  readonly metaShares?: ReadonlyArray<MetaDeckShareEntry>;
}): ArenaSeriesResult {
  const format: ArenaSeriesFormat = params.format ?? "BO3";
  const targetWins = format === "BO5" ? 3 : 2;
  const maxSets = format === "BO5" ? 5 : 3;

  let blueWins = 0;
  let redWins = 0;
  let counterBonusHits = 0;
  const sets: ArenaSetResult[] = [];

  for (let i = 0; i < maxSets; i++) {
    if (blueWins >= targetWins || redWins >= targetWins) break;
    const blueDeck = params.blueDecks[i % params.blueDecks.length]!;
    const redDeck = params.redDecks[i % params.redDecks.length]!;

    const blueMeta = evaluateMetaSharePenalty({
      generalCodes: blueDeck.generals.map((g) => g.code),
      troopType: blueDeck.troopType,
      metaShares: params.metaShares,
    });
    const redMeta = evaluateMetaSharePenalty({
      generalCodes: redDeck.generals.map((g) => g.code),
      troopType: redDeck.troopType,
      metaShares: params.metaShares,
    });
    if (blueMeta.counterAttackBonusRate > 0) counterBonusHits += 1;

    const sim = simulateBattle({
      seed: params.seed + (i + 1) * 7919,
      isCitySiege: false,
      isEarlySession: false,
      attacker: {
        name: `${params.blueName} · ${blueDeck.label}`,
        troopType: blueDeck.troopType,
        formation: blueDeck.formation,
        troops: ARENA_FAIR_CAP_TROOPS,
        externalOffenseMult: 1 + blueMeta.counterAttackBonusRate,
        externalDefenseMult: Math.max(0.85, 1 - blueMeta.extraDamageTakenRate),
        generals: blueDeck.generals.map((g, idx) => ({
          level: Math.min(ARENA_FAIR_CAP_LEVEL, blueDeck.levels[idx] ?? 25),
          general: g,
        })),
      },
      defender: {
        name: `${params.redName} · ${redDeck.label}`,
        troopType: redDeck.troopType,
        formation: redDeck.formation,
        troops: ARENA_FAIR_CAP_TROOPS,
        externalOffenseMult: 1 + redMeta.counterAttackBonusRate,
        externalDefenseMult: Math.max(0.85, 1 - redMeta.extraDamageTakenRate),
        generals: redDeck.generals.map((g, idx) => ({
          level: Math.min(ARENA_FAIR_CAP_LEVEL, redDeck.levels[idx] ?? 25),
          general: g,
        })),
      },
    });

    const winnerSide: FactionSide | "DRAW" =
      sim.outcome === "VICTORY"
        ? "BLUE"
        : sim.outcome === "DEFEAT"
          ? "RED"
          : sim.defenderLosses > sim.attackerLosses
            ? "BLUE"
            : sim.attackerLosses > sim.defenderLosses
              ? "RED"
              : "DRAW";

    if (winnerSide === "BLUE") blueWins += 1;
    if (winnerSide === "RED") redWins += 1;

    const outcomeForReport: BattleOutcome =
      winnerSide === "BLUE" ? "VICTORY" : winnerSide === "RED" ? "DEFEAT" : "DRAW";

    const report: BattleReportEntity = {
      id: `${params.matchId}-set-${i + 1}`,
      attackerPlayerId: params.blueName,
      defenderPlayerId: params.redName,
      targetQ: 16,
      targetR: 16,
      cityId: null,
      outcome: outcomeForReport,
      attackerLosses: sim.attackerLosses,
      defenderLosses: sim.defenderLosses,
      siegeDamage: 0,
      summary: `[연무전 ${i + 1}세트] ${blueDeck.label} vs ${redDeck.label} — ${
        winnerSide === "BLUE" ? "청진영 승리" : winnerSide === "RED" ? "홍진영 승리" : "무승부"
      } (청 -${sim.attackerLosses} / 홍 -${sim.defenderLosses})`,
      rounds: sim.rounds,
      telemetry: sim.telemetry,
      createdAt: new Date().toISOString(),
    };

    sets.push({
      setNumber: i + 1,
      blueDeckLabel: blueDeck.label,
      redDeckLabel: redDeck.label,
      blueTroop: blueDeck.troopType,
      redTroop: redDeck.troopType,
      winnerSide,
      blueLosses: sim.attackerLosses,
      redLosses: sim.defenderLosses,
      blueMetaPenaltyPct: Math.round(blueMeta.extraDamageTakenRate * 100),
      redMetaPenaltyPct: Math.round(redMeta.extraDamageTakenRate * 100),
      report,
    });
  }

  const seriesWinner: FactionSide | "DRAW" =
    blueWins > redWins ? "BLUE" : redWins > blueWins ? "RED" : "DRAW";
  const gateBonus = resolveGateArenaBonus(seriesWinner);
  const scoutRating = calculateVanguardScoutRating({
    wins: blueWins,
    losses: redWins,
    counterBonusHits,
  });

  const pred = params.prediction ?? null;
  const hit = Boolean(pred && seriesWinner !== "DRAW" && pred.pickedSide === seriesWinner);

  return {
    matchId: params.matchId,
    format,
    blueName: params.blueName,
    redName: params.redName,
    blueWins,
    redWins,
    winnerSide: seriesWinner,
    sets,
    gateBonus,
    scoutRating,
    predictionSettlement: {
      settled: Boolean(pred),
      pickedSide: pred?.pickedSide ?? null,
      stakePmp: pred?.stakePmp ?? 0,
      hit,
      hookLabel: !pred
        ? "예측 미참여 (교전 3분 전 PMP 예측 참여 가능)"
        : hit
          ? `예측 적중! (${pred.stakePmp} PMP 참여 → PosMul Prediction 마켓 PMC 정산 훅 기록, 게임 내 직접 PMC 지급 금지 준수)`
          : `예측 빗나감 (${pred.stakePmp} PMP 소멸 · 다음 경기에서 재도전)`,
    },
  };
}
