import type { BattleUnitInput } from "./battle-simulator.service";

/**
 * MOD-33 & MOD-36: 《삼국지: 천하결전》 시즌 신규 전법 6대 메커니즘 훅 (combat-v3-battle-adapter 직결)
 * 1. 누적 병력 피해 트리거 (변부인-검소한 소복, 고순-사생결의)
 * 2. 출혈 스택 임계치 즉시 결산 (위연-자오의 묘책)
 * 3. 속성 탈취 (조비-권력의 상징, 축융부인-남방의 칼날)
 * 4. 후반 폭딜 지연 지휘 (심연의 잠룡)
 * 5. 전열 조건부 회복/방어 (선봉의 사수 · 전열 회복 · 철벽 수호)
 * 6. 피신/연타/제어 연동 추격 (능통-용맹한 약진 · 맹호의 걸음 · 천군돌파)
 */

export type SeasonTacticHookId =
  | "CUMULATIVE_LOSS_TRIGGER"
  | "BLEED_STACK_BURST"
  | "STAT_STEAL"
  | "LATE_TURN_BURST"
  | "FRONTLINE_SUSTAIN_GUARD"
  | "EVASION_COMBO_PURSUIT";

export interface SeasonTacticHookEvaluation {
  readonly attackerMult: number;
  readonly defenderMult: number;
  readonly attackerHooks: ReadonlyArray<SeasonTacticHookId>;
  readonly defenderHooks: ReadonlyArray<SeasonTacticHookId>;
  readonly badgeLabels: ReadonlyArray<string>;
}

const HOOK_KEYWORDS: Readonly<Record<SeasonTacticHookId, readonly string[]>> = {
  CUMULATIVE_LOSS_TRIGGER: ["검소한 소복", "사생결의", "누적 피해", "결사"],
  BLEED_STACK_BURST: ["자오의 묘책", "출혈", "열상", "피의 결산"],
  STAT_STEAL: ["권력의 상징", "남방의 칼날", "속성 탈취", "약탈"],
  LATE_TURN_BURST: ["심연의 잠룡", "지연 폭딜", "와룡", "후반 폭딜"],
  FRONTLINE_SUSTAIN_GUARD: ["선봉의 사수", "전열 회복", "철벽 수호", "전열 방어"],
  EVASION_COMBO_PURSUIT: ["용맹한 약진", "맹호의 걸음", "천군돌파", "연타 추격", "피신"],
};

const HOOK_BADGE_KR: Readonly<Record<SeasonTacticHookId, string>> = {
  CUMULATIVE_LOSS_TRIGGER: "누적피해 트리거 +6%",
  BLEED_STACK_BURST: "출혈결산 +8%",
  STAT_STEAL: "속성탈취 ±5%",
  LATE_TURN_BURST: "후반폭딜 +7%",
  FRONTLINE_SUSTAIN_GUARD: "전열수호 +4%/피감6%",
  EVASION_COMBO_PURSUIT: "연타·피신추격 +7%",
};

/**
 * MOD-39: 전법명 단일 입력 시 해당 전법이 발동하는 시즌 특수 훅 배지 목록 반환 (도감·편성 UI 직결)
 */
export function getSeasonHookBadgesForTacticName(tacticName: string): ReadonlyArray<string> {
  if (!tacticName) return [];
  const badges: string[] = [];
  (Object.keys(HOOK_KEYWORDS) as SeasonTacticHookId[]).forEach((hookId) => {
    if (HOOK_KEYWORDS[hookId].some((kw) => tacticName.includes(kw))) {
      badges.push(HOOK_BADGE_KR[hookId]);
    }
  });
  return badges;
}

function detectHooksForUnit(unit: BattleUnitInput): ReadonlyArray<SeasonTacticHookId> {
  const texts: string[] = [];
  for (const g of unit.generals) {
    if (g.general.skillName) texts.push(g.general.skillName);
    if (g.general.skillDesc) texts.push(g.general.skillDesc);
    for (const t of g.equippedTactics ?? []) {
      if (t) texts.push(t);
    }
  }
  if (texts.length === 0) return [];
  const joined = texts.join(" ");
  const found: SeasonTacticHookId[] = [];
  (Object.keys(HOOK_KEYWORDS) as SeasonTacticHookId[]).forEach((hookId) => {
    if (HOOK_KEYWORDS[hookId].some((kw) => joined.includes(kw))) {
      found.push(hookId);
    }
  });
  return found;
}

export function evaluateSeasonTacticHooks(params: {
  readonly attacker: BattleUnitInput;
  readonly defender: BattleUnitInput;
}): SeasonTacticHookEvaluation {
  const attackerHooks = detectHooksForUnit(params.attacker);
  const defenderHooks = detectHooksForUnit(params.defender);

  let atkBonusPct = 0;
  let defBonusPct = 0;
  const badges: string[] = [];

  for (const h of attackerHooks) {
    if (h === "CUMULATIVE_LOSS_TRIGGER") {
      atkBonusPct += params.attacker.troops >= 2000 ? 6 : 3;
    } else if (h === "BLEED_STACK_BURST") {
      atkBonusPct += 8;
    } else if (h === "STAT_STEAL") {
      atkBonusPct += 5;
      defBonusPct -= 5;
    } else if (h === "LATE_TURN_BURST") {
      atkBonusPct += 7;
    } else if (h === "FRONTLINE_SUSTAIN_GUARD") {
      atkBonusPct += 4;
      defBonusPct -= 6;
    } else if (h === "EVASION_COMBO_PURSUIT") {
      atkBonusPct += 7;
      defBonusPct -= 3;
    }
    badges.push(HOOK_BADGE_KR[h]);
  }

  for (const h of defenderHooks) {
    if (h === "CUMULATIVE_LOSS_TRIGGER") {
      defBonusPct += params.defender.troops >= 2000 ? 6 : 3;
    } else if (h === "BLEED_STACK_BURST") {
      defBonusPct += 8;
    } else if (h === "STAT_STEAL") {
      defBonusPct += 5;
      atkBonusPct -= 5;
    } else if (h === "LATE_TURN_BURST") {
      defBonusPct += 7;
    } else if (h === "FRONTLINE_SUSTAIN_GUARD") {
      defBonusPct += 4;
      atkBonusPct -= 6;
    } else if (h === "EVASION_COMBO_PURSUIT") {
      defBonusPct += 7;
      atkBonusPct -= 3;
    }
  }

  return {
    attackerMult: Number(Math.max(0.75, Math.min(1.3, 1 + atkBonusPct / 100)).toFixed(4)),
    defenderMult: Number(Math.max(0.75, Math.min(1.3, 1 + defBonusPct / 100)).toFixed(4)),
    attackerHooks,
    defenderHooks,
    badgeLabels: badges,
  };
}
