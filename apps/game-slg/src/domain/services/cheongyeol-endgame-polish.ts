/**
 * Sprint 37: 《삼국지: 천하결전》 99% 완성도 마감 폴리싱 도메인 서비스
 * - PC/웹 전략가용 글로벌 전장 단축키 해석 (입력창·조합키 충돌 원천 차단)
 * - 3DM/9Game 전투 리포트 기준 무장별 딜·치유 비중(%), 전법 실발동률(%), 진영 MVP 산출
 * - 100% 순수 결정론적 TypeScript (외부 프레임워크/API 의존 0)
 */

export type BattlefieldShortcutAction =
  | "CLOSE_OVERLAY"
  | "OPEN_CASTLE"
  | "OPEN_SQUAD"
  | "OPEN_REPORTS"
  | "OPEN_SIEGE_CAMP"
  | "FIND_SMART_RESOURCE"
  | "FOCUS_HOME"
  | "NONE";

export interface ShortcutInput {
  readonly key: string;
  readonly isEditableTarget: boolean;
  readonly hasModifier: boolean;
  readonly isAuthBlocking: boolean;
}

export function resolveBattlefieldShortcut(
  input: ShortcutInput
): BattlefieldShortcutAction {
  if (input.hasModifier) return "NONE";
  if (input.key === "Escape") {
    return input.isAuthBlocking ? "NONE" : "CLOSE_OVERLAY";
  }
  if (input.isEditableTarget || input.isAuthBlocking) return "NONE";

  const normalized = input.key.toLowerCase();
  switch (normalized) {
    case "c":
      return "OPEN_CASTLE";
    case "b":
      return "OPEN_SQUAD";
    case "r":
      return "OPEN_REPORTS";
    case "s":
      return "OPEN_SIEGE_CAMP";
    case "f":
      return "FIND_SMART_RESOURCE";
    case "h":
      return "FOCUS_HOME";
    default:
      return "NONE";
  }
}

export interface CombatUnitMetricInput {
  readonly unitKey: string;
  readonly side: "ATTACKER" | "DEFENDER";
  readonly totalDamage: number;
  readonly totalHealed: number;
  readonly tactics: ReadonlyArray<{ readonly casts: number }>;
}

export interface UnitCombatContribution {
  readonly unitKey: string;
  readonly damageSharePct: number;
  readonly healSharePct: number;
  readonly tacticTriggerRatesPct: ReadonlyArray<number>;
  readonly contributionScore: number;
  readonly isSideMvp: boolean;
}

/**
 * 무장별 진영 내 딜 비중(%), 치유 비중(%), 전법 실발동률(시전수 / 라운드), 진영 MVP를 계산합니다.
 */
export function computeUnitCombatContribution(
  units: ReadonlyArray<CombatUnitMetricInput>,
  totalRounds: number
): Readonly<Record<string, UnitCombatContribution>> {
  const safeRounds = Math.max(1, Math.round(totalRounds));
  const sideDamageTotal = { ATTACKER: 0, DEFENDER: 0 };
  const sideHealTotal = { ATTACKER: 0, DEFENDER: 0 };
  const sideTopScore = { ATTACKER: 0, DEFENDER: 0 };
  const sideMvpKey: { ATTACKER: string | null; DEFENDER: string | null } = {
    ATTACKER: null,
    DEFENDER: null,
  };

  for (const u of units) {
    const dmg = Math.max(0, u.totalDamage);
    const heal = Math.max(0, u.totalHealed);
    sideDamageTotal[u.side] += dmg;
    sideHealTotal[u.side] += heal;
    const score = dmg + Math.round(heal * 1.15);
    if (score > sideTopScore[u.side]) {
      sideTopScore[u.side] = score;
      sideMvpKey[u.side] = u.unitKey;
    }
  }

  const result: Record<string, UnitCombatContribution> = {};
  for (const u of units) {
    const dmg = Math.max(0, u.totalDamage);
    const heal = Math.max(0, u.totalHealed);
    const totalDmg = sideDamageTotal[u.side];
    const totalHeal = sideHealTotal[u.side];
    const damageSharePct = totalDmg > 0 ? Math.round((dmg / totalDmg) * 100) : 0;
    const healSharePct = totalHeal > 0 ? Math.round((heal / totalHeal) * 100) : 0;
    const tacticTriggerRatesPct = u.tactics.map((t) =>
      Math.min(100, Math.round((Math.max(0, t.casts) / safeRounds) * 100))
    );
    const contributionScore = dmg + Math.round(heal * 1.15);
    result[u.unitKey] = {
      unitKey: u.unitKey,
      damageSharePct,
      healSharePct,
      tacticTriggerRatesPct,
      contributionScore,
      isSideMvp: sideMvpKey[u.side] === u.unitKey && contributionScore > 0,
    };
  }
  return result;
}

/**
 * Sprint 38: 공식 카페 가독성(큰 글씨·고대비) 모드 & 단축키 범례
 */
export type ReadabilityMode = "standard" | "large";

export const READABILITY_STORAGE_KEY = "posmul_slg_readability_mode_v1";

export function parseReadabilityMode(raw: string | null | undefined): ReadabilityMode {
  return raw === "large" ? "large" : "standard";
}

export function toggleReadabilityMode(current: ReadabilityMode): ReadabilityMode {
  return current === "large" ? "standard" : "large";
}

export interface ShortcutLegendItem {
  readonly keyLabel: string;
  readonly label: string;
}

export const SHORTCUT_LEGEND_ITEMS: ReadonlyArray<ShortcutLegendItem> = [
  { keyLabel: "C", label: "내성" },
  { keyLabel: "B", label: "군영" },
  { keyLabel: "R", label: "전보" },
  { keyLabel: "S", label: "공성" },
  { keyLabel: "F", label: "자원탐색" },
  { keyLabel: "H", label: "주성복귀" },
  { keyLabel: "↑↓←→", label: "지도이동" },
  { keyLabel: "+/- · 0", label: "줌/초기화" },
  { keyLabel: "ESC", label: "닫기" },
];

