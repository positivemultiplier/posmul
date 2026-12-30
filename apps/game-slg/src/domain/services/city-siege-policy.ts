import type {
  BattleReportEntity,
  CityEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
} from "../entities/game-models";
import { getCityFootprintRadius } from "./map-footprint-policy";
import { HexCoord } from "../value-objects/hex-coord";

export type CitySiegePhase =
  | "PEACE"
  | "GARRISON_FIGHT"
  | "WALL_BREACHING"
  | "HOLDING"
  | "DONATED";

export interface CityDefenseForceSpec {
  /** 1차 방어선: 성지 주둔부대 총 편제 수 (황성 24 / 주부 12 / 군부 8부대) */
  readonly wallGarrisonWaveCount: number;
  /** 주둔부대 1개 부대당 병력 */
  readonly troopsPerWave: number;
  /** 1차 주둔부대 총 병력 */
  readonly totalWallGarrisonTroops: number;
  /** 2차 방어선: 성방군(城防军) 병력 — 주둔부대 전멸 후에도 매 성벽 타격 시 자동 방어 출격 */
  readonly wallDefenseCorpsTroops: number;
}

/**
 * 정통 삼국지 SLG(천하결전·전략판) 2중 성채 방어 편제: ① 성지 주둔부대(驻守部队) + ② 성방군(城防军)
 */
export function getCityDefenseForceSpec(tier: number): CityDefenseForceSpec {
  if (tier <= 1) {
    return {
      wallGarrisonWaveCount: 24,
      troopsPerWave: 1500,
      totalWallGarrisonTroops: 36000,
      wallDefenseCorpsTroops: 3000,
    };
  }
  if (tier === 2) {
    return {
      wallGarrisonWaveCount: 12,
      troopsPerWave: 1500,
      totalWallGarrisonTroops: 18000,
      wallDefenseCorpsTroops: 1800,
    };
  }
  return {
    wallGarrisonWaveCount: 8,
    troopsPerWave: 1000,
    totalWallGarrisonTroops: 8000,
    wallDefenseCorpsTroops: 1000,
  };
}

export interface CityGarrisonStatus {
  readonly totalSquads: number;
  readonly aliveSquads: number;
  readonly troopsPerSquad: number;
  /** 1차 성벽 주둔부대 총 편제 수 (24 / 12 / 8부대) */
  readonly wallGarrisonWaveCount: number;
  /** 1차 성벽 주둔부대 잔여 부대 수 */
  readonly aliveWallGarrisonWaves: number;
  /** 2차 성방군(城防军) 병력 (주둔부대 전멸 후에도 성벽 내구도 방어 출격) */
  readonly wallDefenseCorpsTroops: number;
  readonly maxTroops: number;
  readonly currentTroops: number;
  readonly commanderTitle: string;
  readonly durabilityPct: number;
  readonly isUnderSiege: boolean;
  readonly activeSiegeMarchCount: number;
  readonly phase: CitySiegePhase;
  readonly phaseLabel: string;
}

/**
 * 정통 삼국지 SLG 대형 성채 주둔 수비군(다부대) & 공성 3단계 상태 산출 (단일 진실 공급원)
 * - Tier 1 황성(19타일): 근위 수비군 6부대 × 1,500명 (총 9,000명)
 * - Tier 2 주부(7타일):  주부 수비군 4부대 × 1,000명 (총 4,000명)
 * - Tier 3 군부(7타일):  군부 수비군 3부대 × 700명   (총 2,100명)
 */
export function getCityGarrisonStatus(params: {
  readonly city: CityEntity;
  readonly centerTile?: Pick<HexTileEntity, "garrisonPower"> | null;
  readonly activeMarches?: ReadonlyArray<MarchEntity>;
}): CityGarrisonStatus {
  const { city, centerTile, activeMarches = [] } = params;
  const isTier1 = city.tier <= 1;
  const isTier2 = city.tier === 2;

  const totalSquads = isTier1 ? 6 : isTier2 ? 4 : 3;
  const troopsPerSquad = isTier1 ? 1500 : isTier2 ? 1000 : 700;
  const baseMaxTroops = totalSquads * troopsPerSquad;
  const rawGarrison = Math.max(
    city.garrisonPower ?? 0,
    centerTile?.garrisonPower ?? 0
  );
  const maxTroops = Math.max(baseMaxTroops, rawGarrison);

  // 성채를 향해 공성 행군/교전 중인 활성 부대 수 집계 (19/7타일 영역 전체 포함)
  const radius = getCityFootprintRadius(city.tier);
  const center = new HexCoord(city.centerQ, city.centerR);
  const activeSiegeMarchCount = activeMarches.filter((m) => {
    if (m.actionType === "RETURN") return false;
    return center.distanceTo(new HexCoord(m.targetQ, m.targetR)) <= radius;
  }).length;

  const durabilityPct = Math.max(
    0,
    Math.min(100, Math.round((city.currentDurability / Math.max(1, city.maxDurability)) * 100))
  );

  // 현재 잔여 수비 병력 (2단계 공성: city.garrisonPower === 0이면 수비군 전멸 → ②단계 성벽 파괴!)
  const hasExplicitCityGarrison = typeof city.garrisonPower === "number";
  let currentTroops: number;
  if (city.status === "DONATED") {
    currentTroops = Math.round(maxTroops * 0.5);
  } else if (hasExplicitCityGarrison && city.garrisonPower <= 0) {
    currentTroops = 0;
  } else if (city.currentDurability < city.maxDurability) {
    // 성벽 피해가 진행 중이면 수비군 상당수가 격파된 상태 반영 (명시 잔여 병력과 비율 중 더 낮은 값)
    const ratio = Math.max(0, Math.min(1, durabilityPct / 100));
    currentTroops = Math.min(rawGarrison > 0 ? rawGarrison : maxTroops, Math.round(maxTroops * ratio * 0.6));
  } else {
    currentTroops = rawGarrison > 0 ? Math.min(maxTroops, rawGarrison) : maxTroops;
  }

  const defenseSpec = getCityDefenseForceSpec(city.tier);
  const aliveSquads =
    currentTroops <= 0
      ? 0
      : Math.max(1, Math.min(totalSquads, Math.ceil(currentTroops / troopsPerSquad)));
  const aliveWallGarrisonWaves =
    currentTroops <= 0
      ? 0
      : Math.max(
          1,
          Math.min(
            defenseSpec.wallGarrisonWaveCount,
            Math.ceil((currentTroops / Math.max(1, maxTroops)) * defenseSpec.wallGarrisonWaveCount)
          )
        );

  const isUnderSiege =
    activeSiegeMarchCount > 0 ||
    city.status === "HOLDING" ||
    (currentTroops < maxTroops && city.status !== "DONATED") ||
    (city.currentDurability < city.maxDurability && city.status !== "DONATED");

  let phase: CitySiegePhase;
  let phaseLabel: string;
  if (city.status === "DONATED") {
    phase = "DONATED";
    phaseLabel = "기부 수성 확정 완료";
  } else if (city.status === "HOLDING") {
    phase = "HOLDING";
    phaseLabel = "수성 카운트다운 교전 중";
  } else if (aliveSquads === 0 || city.currentDurability < city.maxDurability) {
    phase = "WALL_BREACHING";
    phaseLabel = `② 성방군(${defenseSpec.wallDefenseCorpsTroops.toLocaleString()}) 방어 · 성벽 파괴 중`;
  } else if (activeSiegeMarchCount > 0 || currentTroops < maxTroops) {
    phase = "GARRISON_FIGHT";
    phaseLabel = `① 주둔부대 교전 (${aliveWallGarrisonWaves}/${defenseSpec.wallGarrisonWaveCount}부대)`;
  } else {
    phase = "PEACE";
    phaseLabel = `주둔부대 ${defenseSpec.wallGarrisonWaveCount}부대 · 성방군 ${defenseSpec.wallDefenseCorpsTroops.toLocaleString()} 배치`;
  }

  return {
    totalSquads,
    aliveSquads,
    troopsPerSquad,
    wallGarrisonWaveCount: defenseSpec.wallGarrisonWaveCount,
    aliveWallGarrisonWaves,
    wallDefenseCorpsTroops: defenseSpec.wallDefenseCorpsTroops,
    maxTroops,
    currentTroops,
    commanderTitle: isTier1 ? "황성 금군 도위" : isTier2 ? "주부 수성 도위" : "군부 수비 대장",
    durabilityPct,
    isUnderSiege,
    activeSiegeMarchCount,
    phase,
    phaseLabel,
  };
}

export interface NpcCityProfile {
  readonly level: number;
  readonly gradeLabel: "황성" | "주부" | "군부" | "현성";
  readonly allianceHourlyResource: number;
  readonly residentHourlyResource: number;
  readonly maxResidents: number;
  readonly maxMobilization: number;
  readonly maxSupply: number;
  readonly hegemonyScore: number;
  readonly traitTitle: string;
  readonly traitHistoryDesc: string;
  readonly traitEffects: ReadonlyArray<string>;
  readonly gateLabel: string;
}

export interface CitySiegeRankEntry {
  readonly playerId: string;
  readonly nickname: string;
  readonly score: number;
}

export interface CityFirstCaptureRankings {
  readonly killTop3: ReadonlyArray<CitySiegeRankEntry>;
  readonly siegeTop3: ReadonlyArray<CitySiegeRankEntry>;
  readonly lastHitPlayer: CitySiegeRankEntry | null;
}

const CITY_TRAITS_BY_CODE: Readonly<
  Record<
    string,
    {
      readonly traitTitle: string;
      readonly traitHistoryDesc: string;
      readonly traitEffects: ReadonlyArray<string>;
      readonly gateLabel: string;
    }
  >
> = {
  LUOYANG: {
    traitTitle: "천하 황성 위엄",
    traitHistoryDesc:
      "중원의 심장이자 역대 제왕이 천명을 받들던 황도다. 사통팔달의 가도와 웅장한 내외성곽을 갖추어 천하 패업의 최종 관문이다.",
    traitEffects: ["점령 동맹 전원 자원 생산 +12%", "천하 패업 점수 +60 · 황성 칭호 해금"],
    gateLabel: "서성문 · 남성문",
  },
  XUCHANG: {
    traitTitle: "중원 보급 요충",
    traitHistoryDesc:
      "하남 평야의 비옥한 둔전 지대를 끼고 있어 대군을 상시 유지할 수 있는 군량 거점이다.",
    traitEffects: ["성채 보급품 생산 속도 +20%", "아군 성채 주변 징병 속도 +10%"],
    gateLabel: "동성문 · 북성문",
  },
  CHANGAN: {
    traitTitle: "관중 철벽 요새",
    traitHistoryDesc:
      "험준한 산맥과 관문에 둘러싸인 서부의 천연 요새로, 한 번 자리를 잡으면 적은 병력으로도 대군을 막아낸다.",
    traitEffects: ["성채 수성 방어력 +15%", "주둔 부대 부상병 귀환율 증가"],
    gateLabel: "서성문 · 함곡관문",
  },
  YE: {
    traitTitle: "옆구리공격",
    traitHistoryDesc:
      "하북의 교통 요충지다. 성내 상권과 병참이 발달했으나 북방 전선의 격전으로 치열한 기습전이 끊이지 않는다.",
    traitEffects: ["기병 행군 속도 +10%", "원거리 동원 시 보급 소모 감소"],
    gateLabel: "서성문 · 동성문",
  },
  JIANYE: {
    traitTitle: "강동 수군 거점",
    traitHistoryDesc:
      "장강 하류를 굽어보는 수상 요새로, 수군 함대와 화공 전술의 발진 기지 역할을 수행한다.",
    traitEffects: ["강·부두 인접 교전 피해 +10%", "수성 카운트다운 방어 사기 +10"],
    gateLabel: "강안 부두문",
  },
};

/**
 * NPC 성채 등급(Tier 1~3) 및 고유 코드 기반 정통 삼국지 SLG 성 프로필 산출
 */
export function getNpcCityProfile(city: CityEntity): NpcCityProfile {
  const isTier1 = city.tier <= 1;
  const isTier2 = city.tier === 2;

  const s1Match = /^S1_LV(\d+)_/i.exec(city.code);
  const parsedS1Level = s1Match?.[1] ? Number.parseInt(s1Match[1], 10) : NaN;
  const level =
    Number.isFinite(parsedS1Level) && parsedS1Level > 0
      ? parsedS1Level
      : isTier1
        ? 15
        : isTier2
          ? 13
          : 10;
  const gradeLabel: NpcCityProfile["gradeLabel"] = isTier1
    ? "황성"
    : isTier2
      ? "주부"
      : "군부";

  const specific = CITY_TRAITS_BY_CODE[city.code.toUpperCase()];
  const fallbackTrait = {
    traitTitle: "옆구리공격",
    traitHistoryDesc: `${city.regionName}의 핵심 교통 요충지다. 성내 상업과 병참이 발달해 점령 동맹의 전선 거점으로 쓰인다.`,
    traitEffects: ["동맹 자원 산출 증가", "전선 보급 및 연참 거점 활용"],
    gateLabel: "서성문",
  };

  return {
    level,
    gradeLabel,
    allianceHourlyResource: isTier1 ? 2000 : isTier2 ? 1200 : 800,
    residentHourlyResource: isTier1 ? 5000 : isTier2 ? 3500 : 2200,
    maxResidents: isTier1 ? 120 : isTier2 ? 100 : 60,
    maxMobilization: isTier1 ? 1200 : isTier2 ? 800 : 500,
    maxSupply: isTier1 ? 20_000_000 : isTier2 ? 13_000_000 : 8_000_000,
    hegemonyScore: isTier1 ? 60 : isTier2 ? 30 : 15,
    traitTitle: specific?.traitTitle ?? fallbackTrait.traitTitle,
    traitHistoryDesc: specific?.traitHistoryDesc ?? fallbackTrait.traitHistoryDesc,
    traitEffects: specific?.traitEffects ?? fallbackTrait.traitEffects,
    gateLabel: specific?.gateLabel ?? fallbackTrait.gateLabel,
  };
}

/**
 * 실제 전투 리포트 기반 NPC 성채 [적군 처치 랭킹 TOP 3] & [공성 랭킹 TOP 3] 집계
 */
export function aggregateCitySiegeRankings(params: {
  readonly cityId: string;
  readonly reports: ReadonlyArray<BattleReportEntity>;
  readonly playersById: ReadonlyMap<string, Pick<PlayerEntity, "nickname">>;
}): CityFirstCaptureRankings {
  const { cityId, reports, playersById } = params;
  const killByPlayer = new Map<string, number>();
  const siegeByPlayer = new Map<string, number>();

  let lastHitRep: BattleReportEntity | null = null;
  for (const rep of reports) {
    if (rep.cityId !== cityId) continue;
    const pid = rep.attackerPlayerId;
    if (rep.defenderLosses > 0) {
      killByPlayer.set(pid, (killByPlayer.get(pid) ?? 0) + rep.defenderLosses);
    }
    if (rep.siegeDamage > 0) {
      siegeByPlayer.set(pid, (siegeByPlayer.get(pid) ?? 0) + rep.siegeDamage);
      if (
        !lastHitRep ||
        Date.parse(rep.createdAt) >= Date.parse(lastHitRep.createdAt)
      ) {
        lastHitRep = rep;
      }
    }
  }

  const toTop3 = (map: Map<string, number>): CitySiegeRankEntry[] =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([playerId, score]) => ({
        playerId,
        nickname: playersById.get(playerId)?.nickname ?? "무명 군주",
        score,
      }));

  const lastHitPlayer: CitySiegeRankEntry | null = lastHitRep
    ? {
        playerId: lastHitRep.attackerPlayerId,
        nickname: playersById.get(lastHitRep.attackerPlayerId)?.nickname ?? "무명 군주",
        score: lastHitRep.siegeDamage,
      }
    : null;

  return {
    killTop3: toTop3(killByPlayer),
    siegeTop3: toTop3(siegeByPlayer),
    lastHitPlayer,
  };
}

/**
 * 기부 성채 공성 개방 예고 및 12~24시간(테스트 15분) 수성 카운트다운 도메인 정책
 */
export function canAttackCity(
  city: CityEntity,
  nowMs: number = Date.now()
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (city.status === "DONATED") {
    return { ok: false, reason: `${city.name}은(는) 이미 수성 확정되어 기부가 완료된 성채입니다.` };
  }
  const opensAtMs = new Date(city.siegeOpensAt).getTime();
  if (city.status === "LOCKED" || nowMs < opensAtMs) {
    return { ok: false, reason: `${city.name} 공성전 보호막 해제 대기 중입니다.` };
  }
  return { ok: true };
}

/** 수성 확정까지 남은 시간(초) 산출 */
export function getRemainingHoldSeconds(city: CityEntity, nowMs: number = Date.now()): number {
  if (city.status !== "HOLDING" || !city.holdConfirmedAt) return 0;
  const targetMs = new Date(city.holdConfirmedAt).getTime();
  return Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
}

/** 수성 카운트다운 완료 여부 */
export function isCityHoldReadyToConfirm(city: CityEntity, nowMs: number = Date.now()): boolean {
  if (city.status !== "HOLDING" || !city.holdConfirmedAt) return false;
  return nowMs >= new Date(city.holdConfirmedAt).getTime();
}

/** 기부 인증서 명의 포맷터 (연맹 + 공성 MVP vs 단독 군주) */
export function formatDonationWinnerLabel(params: {
  readonly allianceName: string | null;
  readonly mvpNickname: string;
}): string {
  if (params.allianceName) {
    return `[${params.allianceName}] ${params.mvpNickname} (공성 MVP)`;
  }
  return `${params.mvpNickname} 군주`;
}

/**
 * A-3. 기부 패널 · 속보 · 성채 인스펙터 · 공성 승리 배너 · 루프 요약 5곳 단일 출처 기부 표시 헬퍼
 * - 어떤 화면에서도 동일 성채의 기부 물품명과 기부처(수혜/후원처)가 100% 일치하도록 통일!
 */
export function resolveCityDonationInfo(city: Pick<CityEntity, "name" | "regionName" | "bounty"> | null | undefined): {
  readonly itemLabel: string;
  readonly recipientLabel: string;
  readonly valueKrw: number;
} {
  if (!city) {
    return {
      itemLabel: "PosMul K-물품기부 패키지",
      recipientLabel: "PosMul K-물품기부 파트너 기관",
      valueKrw: 0,
    };
  }
  const itemLabel = city.bounty?.bountyTitle?.trim() || "PosMul K-물품기부 패키지";
  const recipientLabel =
    city.bounty?.sponsorName?.trim() || `${city.regionName} 지역아동센터 연합회`;
  const valueKrw = city.bounty?.estimatedValueKrw ?? 0;
  return { itemLabel, recipientLabel, valueKrw };
}

export interface GateSealStageMeta {
  readonly stage: 1 | 2 | 3 | 4;
  readonly unlockDayLabel: string;
  readonly stageLabel: string;
  readonly colorHex: string;
  readonly allianceResourcePerHour: number;
}

/**
 * 천하방주·《삼국지: 천하결전》 공식 전략 지도 기반 관문 4단계 봉인 해제 & 동맹 자원 버프 메타
 * - 1단계(파랑, 4일 차): 시작주 ↔ 자원주 관문 (+450/h)
 * - 2단계(주황, 6일 차): 자원주 ↔ 사예/경기 관문 (+750/h, 함곡관 Lv.11 기준)
 * - 3단계(빨강, 8일 차): 사예·낙양 외곽 관문/성문 (+1,000/h)
 * - 4단계(보라, 10일 차): 낙양 핵심 성문 (+1,500/h)
 */
export function getGateSealStageMeta(gateLevel: number): GateSealStageMeta {
  if (gateLevel >= 18) {
    return {
      stage: 4,
      unlockDayLabel: "10일 차",
      stageLabel: "낙양 핵심 성문",
      colorHex: "#A855F7",
      allianceResourcePerHour: 1500,
    };
  }
  if (gateLevel >= 15) {
    return {
      stage: 3,
      unlockDayLabel: "8일 차",
      stageLabel: "사예·낙양 외곽 관문",
      colorHex: "#F43F5E",
      allianceResourcePerHour: 1000,
    };
  }
  if (gateLevel >= 11) {
    return {
      stage: 2,
      unlockDayLabel: "6일 차",
      stageLabel: "자원주 ↔ 사예 관문",
      colorHex: "#F97316",
      allianceResourcePerHour: 750,
    };
  }
  return {
    stage: 1,
    unlockDayLabel: "4일 차",
    stageLabel: "시작주 ↔ 자원주 관문",
    colorHex: "#38BDF8",
    allianceResourcePerHour: 450,
  };
}

/** 성채 등급별 점령 시 동맹 전체 시간당 자원 보너스 */
export function getCityAllianceResourceBonus(tier: number): number {
  if (tier <= 1) return 1500;
  if (tier === 2) return 1000;
  return 600;
}

export interface CityNightTruceStatus {
  readonly isActive: boolean;
  readonly isBlocked: boolean;
  readonly bypassedByDev: boolean;
  readonly kstHour: number;
  readonly windowLabel: string;
  readonly badgeLabel: string;
  readonly reason?: string;
}

/**
 * 천하결전 비각·Zero-Burnout 심야 휴전 규칙 (01:00 ~ 09:00 KST 공성 선포/공격 보호)
 * - 실서버에서는 새벽 01:00~09:00 KST 사이 NPC 성채 선전포고를 보호하며, DEV 모드에서는 토글로 우회 가능
 */
export function evaluateCityNightTruce(
  nowMs: number = Date.now(),
  options?: { readonly bypassForDev?: boolean }
): CityNightTruceStatus {
  const bypassForDev = Boolean(options?.bypassForDev);
  const kstDate = new Date(nowMs + 9 * 60 * 60 * 1000);
  const kstHour = kstDate.getUTCHours();
  const isActive = kstHour >= 1 && kstHour < 9;
  const isBlocked = isActive && !bypassForDev;

  if (isBlocked) {
    return {
      isActive: true,
      isBlocked: true,
      bypassedByDev: false,
      kstHour,
      windowLabel: "01:00~09:00 KST",
      badgeLabel: "🌙 야간 휴전 중 (01:00~09:00)",
      reason: "심야 번아웃 방지(야간 휴전 01:00~09:00 KST) 중에는 성채 선전포고가 제한됩니다.",
    };
  }
  if (isActive && bypassForDev) {
    return {
      isActive: true,
      isBlocked: false,
      bypassedByDev: true,
      kstHour,
      windowLabel: "01:00~09:00 KST",
      badgeLabel: "⚡ DEV 야간 휴전 해제",
    };
  }
  return {
    isActive: false,
    isBlocked: false,
    bypassedByDev: false,
    kstHour,
    windowLabel: "01:00~09:00 KST",
    badgeLabel: "⚔️ 주간 공성 가능 (야간 휴전 01~09시)",
  };
}
