/**
 * PosMul Game Studio — 4계층 살아있는 삼국 AI 생태계 정책 엔진 (GDD v1.0 의결 반영)
 * - 인원 비례 탄력 AI 부대 수 공식 (1명 → 9부대 · 2~100명 → 20~300부대 · 350+ 중립군벌 양위 퇴장 · 600+ → 24부대 고정)
 * - 가변 배속(1x~30x) AI 틱 주기 · 선전포고 30분 예고 · LLM 가상 일차 호출 캡(~1,500원 상한)
 * - 반학살 Pity 감쇠 · 소수 인원 성채 보정 · AI 협공 35% 공헌도 캡 · Zero-Free-Text 구조화 외교 4종
 */

export type AiTierLayer = "L1_EMPIRE" | "L2_WARLORD" | "L3_GIMMICK";

export type AiFsmState =
  | "DORMANT"
  | "EXPAND"
  | "FORTIFY"
  | "WAR_DECLARED"
  | "SIEGING"
  | "COUNTERATTACK"
  | "RETREATING"
  | "DEFEATED";

export type AiDiplomacyCardType =
  | "GIFT_GRAIN" // 군량 헌납 (+신뢰도)
  | "PROPOSE_NAP" // 불가침 조약 제안 (신뢰도 +30 이상)
  | "REQUEST_JOINT_RALLY" // 공동 공성 협공 요청 (신뢰도 +60 이상)
  | "SOW_DISCORD"; // 이간계 (타 연맹-군벌 신뢰도 하락)

export interface AiScaleBudget {
  readonly activeUsers: number;
  readonly totalSquads: number;
  readonly empireSquads: number;
  readonly warlordSquads: number;
  readonly gimmickSquads: number;
  readonly warlordsRetired: boolean;
  readonly cityGarrisonMultiplier: number;
}

export interface AiSpeedSyncTiming {
  readonly ruleTickIntervalSeconds: number;
  readonly warDeclarationNoticeSeconds: number;
  readonly llmIntervalVirtualDays: number;
  readonly maxLlmCallsPerSeason: number;
  readonly soloAutoPauseEnabled: boolean;
}

/** 인원 비례 탄력 AI 부대 수 · 퇴장 · 성채 보정 계수 산출 */
export function computeAiScaleBudget(activeUsersRaw: number): AiScaleBudget {
  const n = Math.max(1, Math.floor(activeUsersRaw));
  const cityGarrisonMultiplier = n <= 10 ? Number((0.35 + 0.065 * n).toFixed(3)) : 1.0;

  if (n === 1) {
    return {
      activeUsers: 1,
      totalSquads: 9,
      empireSquads: 4,
      warlordSquads: 3,
      gimmickSquads: 2,
      warlordsRetired: false,
      cityGarrisonMultiplier,
    };
  }

  if (n <= 100) {
    const total = Math.max(20, Math.min(300, Math.floor(18 + 2.8 * n)));
    const empire = Math.round(total * 0.55);
    const warlord = Math.round(total * 0.35);
    const gimmick = Math.max(2, total - empire - warlord);
    return {
      activeUsers: n,
      totalSquads: empire + warlord + gimmick,
      empireSquads: empire,
      warlordSquads: warlord,
      gimmickSquads: gimmick,
      warlordsRetired: false,
      cityGarrisonMultiplier,
    };
  }

  if (n <= 600) {
    const total = Math.round(300 - 240 * ((n - 100) / 500));
    const warlordsRetired = n >= 350;
    const gimmick = Math.max(6, Math.round(total * 0.15));
    const warlord = warlordsRetired ? 0 : Math.round(total * 0.15);
    const empire = Math.max(12, total - gimmick - warlord);
    return {
      activeUsers: n,
      totalSquads: empire + warlord + gimmick,
      empireSquads: empire,
      warlordSquads: warlord,
      gimmickSquads: gimmick,
      warlordsRetired,
      cityGarrisonMultiplier: 1.0,
    };
  }

  // 900 vs 900 풀스케일: 낙양 근위군 12 + 전장 기믹 12 고정 (인간 전면전 무대 이양)
  return {
    activeUsers: n,
    totalSquads: 24,
    empireSquads: 12,
    warlordSquads: 0,
    gimmickSquads: 12,
    warlordsRetired: true,
    cityGarrisonMultiplier: 1.0,
  };
}

/** 가변 배속(1x/5x/10x/30x) 동기화 AI 주기 & 선전포고 예고 시간 산출 */
export function computeAiSpeedSyncTiming(speedMultiplier: number): AiSpeedSyncTiming {
  const k = Math.max(1, speedMultiplier);
  return {
    ruleTickIntervalSeconds: Math.max(5, Math.round(300 / k)),
    warDeclarationNoticeSeconds: Math.max(60, Math.round(1800 / k)),
    llmIntervalVirtualDays: 0.25, // 가상 6시간마다 1회 → 배속 무관 시즌 ~56~100콜 고정
    maxLlmCallsPerSeason: 100,
    soloAutoPauseEnabled: k >= 10,
  };
}

/** 반학살 연패 감쇠(Pity) 반영 AI 부대 전투력 산출 */
export function computeScaledAiPower(params: {
  readonly refUserPower: number;
  readonly layer: AiTierLayer;
  readonly activeUsers: number;
  readonly virtualDay: number;
  readonly userLossStreakAgainstAi: number;
  readonly seasonCapPower: number;
}): number {
  const { refUserPower, layer, activeUsers, virtualDay, userLossStreakAgainstAi, seasonCapPower } = params;
  const layerMult =
    layer === "L1_EMPIRE" ? (activeUsers <= 1 ? 0.85 : 1.05) : layer === "L2_WARLORD" ? 0.9 : 0.75;
  const dayMult = Math.min(1.15, 0.75 + Math.max(0, virtualDay - 1) * 0.05);
  const pityMult = Math.max(0.76, 1 - 0.12 * Math.max(0, userLossStreakAgainstAi));
  const raw = Math.round(refUserPower * layerMult * dayMult * pityMult);
  const floor = Math.max(600, Math.round(refUserPower * 0.55));
  return Math.max(floor, Math.min(seasonCapPower, raw));
}

/**
 * AI 기부 성채 협공 고기방패 무임승차 방지 캡 (GDD 레드팀 #6)
 * - AI 부대는 성채 수비군 총 HP의 35%까지만, 성벽 내구도는 10% 미만으로 떨어뜨릴 수 없음
 */
export function clampAiSiegeContribution(params: {
  readonly maxGarrisonPower: number;
  readonly currentAiGarrisonDamageDealt: number;
  readonly attemptedGarrisonDamage: number;
  readonly maxDurability: number;
  readonly currentDurability: number;
  readonly attemptedSiegeDamage: number;
}): {
  readonly allowedGarrisonDamage: number;
  readonly allowedSiegeDamage: number;
  readonly capped: boolean;
} {
  const maxAiGarrisonPool = Math.floor(params.maxGarrisonPower * 0.35);
  const remainAiGarrisonBudget = Math.max(0, maxAiGarrisonPool - params.currentAiGarrisonDamageDealt);
  const allowedGarrisonDamage = Math.min(Math.max(0, params.attemptedGarrisonDamage), remainAiGarrisonBudget);

  const durabilityFloor = Math.ceil(params.maxDurability * 0.1);
  const maxRemovableDurability = Math.max(0, params.currentDurability - durabilityFloor);
  const allowedSiegeDamage = Math.min(Math.max(0, params.attemptedSiegeDamage), maxRemovableDurability);

  return {
    allowedGarrisonDamage,
    allowedSiegeDamage,
    capped:
      allowedGarrisonDamage < params.attemptedGarrisonDamage ||
      allowedSiegeDamage < params.attemptedSiegeDamage,
  };
}

/**
 * Zero-Free-Text 구조화 외교 카드 결정론적 판정 (LLM 프롬프트 인젝션 0% 원천 차단)
 * - 룰 엔진이 100% 수락/거절과 신뢰도 변화를 확정하고, LLM은 결과에 맞는 140자 역사 서신만 생성
 */
export function evaluateAiDiplomacyCard(params: {
  readonly card: AiDiplomacyCardType;
  readonly layer: AiTierLayer;
  readonly currentTrust: number;
  readonly isOathbreaker: boolean;
  readonly grainOffered?: number;
}): {
  readonly accepted: boolean;
  readonly nextTrust: number;
  readonly nextStance: "ALLY" | "NAP" | "NEUTRAL" | "HOSTILE" | "WAR";
  readonly fallbackLetter: string;
} {
  if (params.layer !== "L2_WARLORD") {
    return {
      accepted: false,
      nextTrust: -100,
      nextStance: "WAR",
      fallbackLetter: "대적 역사 군단과는 타협이 불가하다. 오직 창끝으로 답하리라!",
    };
  }
  if (params.isOathbreaker) {
    return {
      accepted: false,
      nextTrust: Math.max(-100, params.currentTrust - 10),
      nextStance: "HOSTILE",
      fallbackLetter: "맹약을 깨뜨린 배신자의 서신은 불태워 버리겠다! (48시간 외교 봉쇄 중)",
    };
  }

  if (params.card === "GIFT_GRAIN") {
    const gain = Math.min(25, Math.max(8, Math.floor((params.grainOffered ?? 1000) / 250)));
    const nextTrust = Math.min(100, params.currentTrust + gain);
    return {
      accepted: true,
      nextTrust,
      nextStance: nextTrust >= 60 ? "ALLY" : nextTrust >= 30 ? "NAP" : "NEUTRAL",
      fallbackLetter: "귀 연맹이 보낸 군량이 큰 도움이 되었소. 의리를 잊지 않겠소.",
    };
  }

  if (params.card === "PROPOSE_NAP") {
    const accepted = params.currentTrust >= 30;
    return {
      accepted,
      nextTrust: accepted ? Math.min(100, params.currentTrust + 5) : params.currentTrust,
      nextStance: accepted ? "NAP" : "NEUTRAL",
      fallbackLetter: accepted
        ? "좋소! 24시간 불가침을 약조하고 공동의 적을 치는 데 집중합시다."
        : "아직 신뢰가 부족하오. 군량 지원이나 황건 토벌로 성의를 먼저 보이시오.",
    };
  }

  if (params.card === "REQUEST_JOINT_RALLY") {
    const accepted = params.currentTrust >= 60;
    return {
      accepted,
      nextTrust: accepted ? Math.min(100, params.currentTrust + 5) : params.currentTrust,
      nextStance: accepted ? "ALLY" : params.currentTrust >= 30 ? "NAP" : "NEUTRAL",
      fallbackLetter: accepted
        ? "우리 선봉대가 귀 연맹의 공성 집결에 맞춰 동시 출격하겠소!"
        : "함께 목숨을 걸 만큼의 맹약(신뢰도 60+)이 아직 쌓이지 않았소.",
    };
  }

  // SOW_DISCORD (이간계)
  const accepted = params.currentTrust >= 20;
  return {
    accepted,
    nextTrust: params.currentTrust,
    nextStance: params.currentTrust >= 60 ? "ALLY" : params.currentTrust >= 30 ? "NAP" : "NEUTRAL",
    fallbackLetter: accepted
      ? "흥미로운 첩보로군... 타 세력의 뒤를 경계하도록 하겠소."
      : "근거 없는 이간질은 통하지 않소.",
  };
}
