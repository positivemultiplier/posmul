import type { SkillTimingV3 } from "./combat-v3-status-registry";

/**
 * 공용 일반전법 24선 & 3무장×3전법(총 9전법) 마스터 카탈로그
 * - 정본 근거: 07_공용_일반전법_24선과_9전법_부대빌드.md
 * - 6대 역할군 × 4종 = 24종 (100% PosMul 독자 명명, 상용 금지명 0건)
 * - 부대 내 동일 공용 일반전법 중복 장착 금지 검증 포함
 */

export type CommonTacticRoleV3 =
  | "ELEMENTAL" // ① 원소·표식 배달 & 폭발 촉매 (4종)
  | "BLITZ_STREAK" // ② 속공·연타·CoC·연참 폭딜 (4종)
  | "FORTRESS_COUNTER" // ③ 철벽·보강·도발·가시 반격 (4종)
  | "CONTROL_ANTI_META" // ④ 제어·저주·안티메타 봉쇄 (4종)
  | "SUSTAIN_BATTERY" // ⑤ 유지·정화·면역·스탯 배터리 (4종)
  | "POE_RULE_BREAK"; // ⑥ PoE식 규칙 파괴·변태 전법 (4종)

export type CommonTacticIdV3 =
  // ① 원소·표식
  | "FIRE_WIND_CHAIN"
  | "WATER_THUNDER_STRIKE"
  | "VENOM_MIST_SPREAD"
  | "ARMOR_BREAKER_FOLLOW"
  // ② 속공·연타·CoC·연참
  | "CHAIN_ASSAULT"
  | "TRUE_STRIKE_SLASH"
  | "OVERDRIVE_COC"
  | "BLOOD_STREAK_ENGINE"
  // ③ 철벽·보강·도발·가시 반격
  | "IRON_FORTRESS"
  | "GUARDIAN_VOW"
  | "IRON_MAIDEN_AURA"
  | "MOUNTAIN_CRUSH"
  // ④ 제어·저주·안티메타
  | "DISARM_DECREE"
  | "SILENCE_SEAL"
  | "CUT_SUPPLY_LINE"
  | "BUFF_SIPHON_REACT"
  // ⑤ 유지·정화·면역·배터리
  | "PURE_CLEANSE"
  | "BLOOD_SYPHON_CMD"
  | "STRATEGIST_BOOST"
  | "SHADOW_SKIRMISH"
  // ⑥ PoE 규칙 파괴
  | "FORCE_TO_INTEL_CONV"
  | "TRUE_DAMAGE_PIERCE"
  | "ANTI_HEAL_TRAP"
  | "GIANT_SLAYER_OATH";

export interface CommonTacticV3Spec {
  readonly id: CommonTacticIdV3;
  readonly name: string;
  readonly role: CommonTacticRoleV3;
  readonly roleLabel: string;
  readonly timing: SkillTimingV3;
  readonly timingLabel: "지휘" | "패시브" | "액티브" | "추격" | "반응";
  readonly triggerRate: number;
  readonly summary: string;
}

export const COMMON_TACTIC_ROLE_LABELS: Readonly<Record<CommonTacticRoleV3, string>> = {
  ELEMENTAL: "① 원소·표식",
  BLITZ_STREAK: "② 속공·연참",
  FORTRESS_COUNTER: "③ 철벽·반격",
  CONTROL_ANTI_META: "④ 제어·안티메타",
  SUSTAIN_BATTERY: "⑤ 유지·배터리",
  POE_RULE_BREAK: "⑥ 규칙 파괴",
};

const TIMING_KR: Readonly<Record<SkillTimingV3, CommonTacticV3Spec["timingLabel"]>> = {
  COMMAND: "지휘",
  PASSIVE: "패시브",
  ACTIVE: "액티브",
  PURSUIT: "추격",
  REACTION: "반응",
};

type CommonTacticTuple = [
  id: CommonTacticIdV3,
  name: string,
  role: CommonTacticRoleV3,
  timing: SkillTimingV3,
  triggerRate: number,
  summary: string,
];

const RAW_COMMON_TACTICS_24: readonly CommonTacticTuple[] = [
  // ① 원소·표식 배달 & 폭발 촉매 (4종)
  ["FIRE_WIND_CHAIN", "화풍연쇄", "ELEMENTAL", "ACTIVE", 45, "적 2인에 질풍 부여 + 화기/화상 보유 시 즉시 화염폭풍 추가 격발"],
  ["WATER_THUNDER_STRIKE", "수뢰격진", "ELEMENTAL", "ACTIVE", 45, "적 2인에 수침 부여 + 전격 보유 시 즉시 감전연쇄 + 1턴 기절"],
  ["VENOM_MIST_SPREAD", "독무살포", "ELEMENTAL", "COMMAND", 100, "1~4턴 매 턴 적 1~2인에 맹독 + 중독 1스택 (균열 시 부패폭발)"],
  ["ARMOR_BREAKER_FOLLOW", "파갑강타", "ELEMENTAL", "PURSUIT", 45, "평타 후 대상 파쇄 + 균열 부여 (화기 시 갑옷용해 저항 음수 관통)"],

  // ② 속공·연타·CoC·연참 폭딜 (4종)
  ["CHAIN_ASSAULT", "연환돌격", "BLITZ_STREAK", "PASSIVE", 100, "평타 시 연타 확률 +30% + 치명타 확률 +12%"],
  ["TRUE_STRIKE_SLASH", "필중일섬", "BLITZ_STREAK", "PURSUIT", 45, "평타 후 필중 물리 강타(125%) + 병력 30% 미만 시 즉시 처형"],
  ["OVERDRIVE_COC", "폭주연쇄", "BLITZ_STREAK", "REACTION", 100, "치명타 발동 시 장착한 다른 액티브 전법 1회 즉시 무료 시전 (턴당 1회)"],
  ["BLOOD_STREAK_ENGINE", "혈전연참", "BLITZ_STREAK", "PASSIVE", 100, "적 사출 시 부상병 25% 즉시 회수 + 연전 스택 +1 & 다음 턴 피해 +15%"],

  // ③ 철벽·보강·도발·가시 반격 (4종)
  ["IRON_FORTRESS", "금성철벽", "FORTRESS_COUNTER", "COMMAND", 100, "1~3턴 아군 전체 철벽 1스택 + 받는 피해 -18% (비선형 감쇠)"],
  ["GUARDIAN_VOW", "호위결사", "FORTRESS_COUNTER", "COMMAND", 100, "아군 주장 피해 40% 분담 + 시전자 도발 및 최대 병력 12% 보강 보호막"],
  ["IRON_MAIDEN_AURA", "철의 처녀", "FORTRESS_COUNTER", "REACTION", 100, "아군 피격 시 공격자에게 피해 35% 가시 반격 + 출혈 1스택 (턴당 2회)"],
  ["MOUNTAIN_CRUSH", "태산압정", "FORTRESS_COUNTER", "ACTIVE", 45, "잔여 병력·통솔 비례 확정 압도 물리 강타 + 35% 기절"],

  // ④ 제어·저주·안티메타 봉쇄 (4종)
  ["DISARM_DECREE", "무장박탈", "CONTROL_ANTI_META", "COMMAND", 100, "1~2턴 적 무력 최고 2인에게 75% 확률 무장해제 부여"],
  ["SILENCE_SEAL", "언로봉쇄", "CONTROL_ANTI_META", "ACTIVE", 45, "적 지력 최고 2인에게 65% 침묵 + 노화 부여"],
  ["CUT_SUPPLY_LINE", "단량절곡", "CONTROL_ANTI_META", "ACTIVE", 50, "적 전체 치유봉쇄(-70%) + 취약(+25%) 2턴 부여"],
  ["BUFF_SIPHON_REACT", "허실강탈", "CONTROL_ANTI_META", "REACTION", 100, "적이 버프 3개↑ 시 즉시 1개 강탈 + 허약 부여 (턴당 1회)"],

  // ⑤ 유지·정화·면역·스탯 배터리 (4종)
  ["PURE_CLEANSE", "청명정화", "SUSTAIN_BATTERY", "ACTIVE", 50, "아군 2인 디버프 정화 + 부상병 회복 + 1턴 불굴 부여"],
  ["BLOOD_SYPHON_CMD", "전혈회수", "SUSTAIN_BATTERY", "COMMAND", 100, "아군 주장에게 물리·책략 광전 흡혈 25% 상시 부여"],
  ["STRATEGIST_BOOST", "군사참모", "SUSTAIN_BATTERY", "COMMAND", 100, "아군 주장의 최고 스탯(무력/지력) +22% 증폭 + 1~2턴 필중"],
  ["SHADOW_SKIRMISH", "은영유격", "SUSTAIN_BATTERY", "COMMAND", 100, "1~2턴 아군 후열 은신 + 아군 전체 회피 +18%"],

  // ⑥ PoE식 규칙 파괴·변태 전법 (4종)
  ["FORCE_TO_INTEL_CONV", "무지전환", "POE_RULE_BREAK", "PASSIVE", 100, "무력의 45%를 지력으로 전환 + 평타를 화공(책략) 피해로 변경"],
  ["TRUE_DAMAGE_PIERCE", "고정관통", "POE_RULE_BREAK", "PASSIVE", 100, "최종 피해 -15% 대신 모든 피해의 40%를 고정피해로 전환"],
  ["ANTI_HEAL_TRAP", "역치유의 덫", "POE_RULE_BREAK", "REACTION", 100, "적이 회복 시 회복량의 60%만큼 고정피해 역타격 (턴당 2회)"],
  ["GIANT_SLAYER_OATH", "거인사냥령", "POE_RULE_BREAK", "PASSIVE", 100, "상대가 천하무쌍(5연참+)이거나 병력 우위 시 최종 피해 +35% & 받피 -20%"],
];

export const COMMON_TACTICS_V3: ReadonlyArray<CommonTacticV3Spec> = RAW_COMMON_TACTICS_24.map(
  ([id, name, role, timing, triggerRate, summary]) => ({
    id,
    name,
    role,
    roleLabel: COMMON_TACTIC_ROLE_LABELS[role],
    timing,
    timingLabel: TIMING_KR[timing],
    triggerRate,
    summary,
  })
);

const COMMON_TACTIC_BY_ID: ReadonlyMap<string, CommonTacticV3Spec> = new Map(
  COMMON_TACTICS_V3.map((t) => [t.id, t])
);

export function getCommonTacticV3ById(id: string | null | undefined): CommonTacticV3Spec | null {
  if (!id) return null;
  return COMMON_TACTIC_BY_ID.get(id) ?? null;
}

export interface CommonTacticValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly totalEquippedCount: number;
}

/**
 * 9전법(무장당 공용 일반전법 최대 2슬롯) & 부대 내 동일 일반전법 중복 장착 금지 검증
 */
export function validateSquadCommonTactics(
  members: ReadonlyArray<{
    readonly name: string;
    readonly commonTacticIds?: readonly string[];
  }>
): CommonTacticValidationResult {
  const errors: string[] = [];
  const usedInSquad = new Map<string, string>();
  let totalEquippedCount = 0;

  for (const m of members) {
    const ids = (m.commonTacticIds ?? []).filter((id) => id.trim().length > 0);
    if (ids.length > 2) {
      errors.push(`${m.name}: 공용 일반전법은 최대 2개까지만 장착할 수 있습니다.`);
    }
    for (const id of ids) {
      const spec = getCommonTacticV3ById(id);
      if (!spec) {
        errors.push(`${m.name}: 존재하지 않는 공용 일반전법(${id})입니다.`);
        continue;
      }
      const prevOwner = usedInSquad.get(spec.id);
      if (prevOwner) {
        errors.push(
          `[${spec.name}]은(는) 부대 내 중복 장착할 수 없습니다 (${prevOwner} · ${m.name}).`
        );
      } else {
        usedInSquad.set(spec.id, m.name);
        totalEquippedCount += 1;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    totalEquippedCount,
  };
}
