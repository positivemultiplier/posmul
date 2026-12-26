/**
 * 공식 카페 #1269 (명사 해석 가이드) & #1430 (개척 DAY2) 기반
 * 순수 코어 전투 규칙(전법 발동 순서 · 이상 상태 11종 · 버프 8종 · 2단계 야간/심야 수면 보호 · 토지별 권장 레벨) SSOT
 * - 외부 의존성 0 (순수 TypeScript)
 */

export interface TacticTriggerPhase {
  readonly order: number;
  readonly type: string;
  readonly timing: string;
  readonly note: string;
}

export interface CombatTermEntry {
  readonly id: string;
  readonly name: string;
  readonly category: "DEBUFF" | "BUFF";
  readonly statBadge: string;
  readonly description: string;
}

export type NightProtectionStage = "DAY" | "NIGHT_STAGE_1" | "NIGHT_STAGE_2";

export interface NightPhasePolicy {
  readonly stage: NightProtectionStage;
  readonly label: string;
  readonly windowLabel: string;
  readonly summary: string;
  readonly rules: ReadonlyArray<string>;
}

/** 공식 카페 #1269 전법 유형별 발동 순서 (5단계) */
export const TACTIC_TRIGGER_ORDER: ReadonlyArray<TacticTriggerPhase> = [
  {
    order: 1,
    type: "지휘 전법",
    timing: "전투·턴 시작 시 최우선",
    note: "전투 중 가장 먼저 발동해 효과가 지속되며 침묵 영향을 받지 않음",
  },
  {
    order: 2,
    type: "패시브 전법",
    timing: "전투 시작 / 조건 충족 시",
    note: "무장 스탯 보정·반격·피해 감소 등 상시 또는 조건부로 자동 발동",
  },
  {
    order: 3,
    type: "액티브 (능동) 전법",
    timing: "행동 차례 · 일반 공격 전",
    note: "선공(속도) 순으로 돌아오는 행동 차례에 일반 공격보다 먼저 시전 (침묵 시 불가)",
  },
  {
    order: 4,
    type: "일반 공격",
    timing: "액티브 시전 직후",
    note: "무력 기반 병기 피해 · 무장 해제 시 불가 · 연타 보유 시 추가 1회 시전",
  },
  {
    order: 5,
    type: "추격 전법",
    timing: "일반 공격 시전 직후",
    note: "일반 공격에 연계 발동 (반격 평타에는 미발동 · 연타와 시너지 극대화)",
  },
];

/** 공식 카페 #1269 이상 상태 11종 + 버프 8종 정확한 수치 사전 */
export const COMBAT_STATUS_GLOSSARY: ReadonlyArray<CombatTermEntry> = [
  // 이상 상태 11종
  { id: "flood", name: "홍수", category: "DEBUFF", statBadge: "통솔 -20", description: "대상의 통솔이 20포인트 감소해 받는 피해가 증가합니다." },
  { id: "storm", name: "폭풍", category: "DEBUFF", statBadge: "선공 -30", description: "대상의 선공(속도)이 30포인트 감소해 행동 순서가 밀립니다." },
  { id: "threat", name: "위협", category: "DEBUFF", statBadge: "피격 피해 +10%", description: "대상이 받는 모든 피해가 10% 증가합니다." },
  { id: "hex", name: "요술", category: "DEBUFF", statBadge: "회심·묘책 -15%", description: "대상의 회심(병기 치명타)과 묘책(책략 치명타) 피해가 15% 감소합니다." },
  { id: "fear", name: "공포 (기절)", category: "DEBUFF", statBadge: "행동 불가", description: "해당 턴 동안 일반 공격·액티브·추격 등 모든 행동이 봉쇄됩니다." },
  { id: "disarm", name: "무장 해제", category: "DEBUFF", statBadge: "평타 불가", description: "일반 공격을 시전할 수 없어 추격 전법 연계까지 함께 차단됩니다." },
  { id: "silence", name: "침묵", category: "DEBUFF", statBadge: "액티브 불가", description: "액티브(능동) 전법을 발동할 수 없습니다 (지휘·패시브는 유지)." },
  { id: "chaos", name: "혼란", category: "DEBUFF", statBadge: "무작위 타겟", description: "일반 공격·추격·액티브 전법 사용 시 피아 구분 없이 무작위 대상을 공격합니다." },
  { id: "taunt", name: "조롱", category: "DEBUFF", statBadge: "강제 평타", description: "일반 공격 대상을 조롱 시전자에게 강제로 고정시킵니다." },
  { id: "weakness", name: "허약", category: "DEBUFF", statBadge: "최종 피해 -70%", description: "대상이 주는 최종 피해가 70% 대폭 감소합니다." },
  { id: "starve", name: "군량 고갈", category: "DEBUFF", statBadge: "회복 -70%", description: "대상이 받는 병력 회복 효과가 70% 감소해 유지력 덱을 카운터합니다." },
  // 버프 8종
  { id: "crit", name: "회심 / 묘책", category: "BUFF", statBadge: "피해 +50%", description: "일정 확률로 병기 피해(회심) 또는 책략 피해(묘책)가 50% 증가합니다." },
  { id: "guard", name: "방어", category: "BUFF", statBadge: "최대 2스택 · -70~90%", description: "최대 2스택 보유하며 피격 시 1스택을 소모해 피해를 70~90% 경감합니다." },
  { id: "counter", name: "반격", category: "BUFF", statBadge: "턴당 최대 5회", description: "일반 공격 피격 시 확률 반격 평타 1회 시전 (추격 미발동, 턴당 최대 5회)." },
  { id: "pierce", name: "관통 / 간파", category: "BUFF", statBadge: "방어·지력 무시", description: "병기 피해 시 통솔 일부 무시(관통), 책략 피해 시 지력 일부 무시(간파)." },
  { id: "lifesteal", name: "회유 / 심리 공격", category: "BUFF", statBadge: "피해 흡혈", description: "가한 병기 피해(회유) 또는 책략 피해(심리 공격)에 비례해 병력을 회복합니다." },
  { id: "surehit", name: "방어파괴 / 백발백중", category: "BUFF", statBadge: "방어·회피 무시", description: "상대의 방어 스택(방어파괴) 또는 피신 회피(백발백중)를 무시하고 적중합니다." },
  { id: "combo", name: "연타", category: "BUFF", statBadge: "평타 +1회", description: "행동 차례에 일반 공격을 추가로 1회 시전해 추격 전법 발동 기회를 2배로 늘립니다." },
  { id: "cleanse", name: "정신 회복", category: "BUFF", statBadge: "제어 일시 무효", description: "보유 중인 제어 상태(공포·침묵·무장해제·혼란 등)를 일시 무효화합니다." },
];

/** 공식 카페 #1430 토지 레벨별 권장 무장 레벨표 */
export const RECOMMENDED_GENERAL_LEVEL_BY_TILE: ReadonlyArray<{
  readonly tileLevel: number;
  readonly generalLevel: number;
  readonly prosperity: number;
}> = [
  { tileLevel: 4, generalLevel: 10, prosperity: 400 },
  { tileLevel: 5, generalLevel: 15, prosperity: 500 },
  { tileLevel: 6, generalLevel: 20, prosperity: 600 },
  { tileLevel: 7, generalLevel: 25, prosperity: 700 },
  { tileLevel: 8, generalLevel: 30, prosperity: 800 },
  { tileLevel: 9, generalLevel: 35, prosperity: 900 },
  { tileLevel: 10, generalLevel: 40, prosperity: 1000 },
];

/**
 * 공식 카페 #1269 / #1430 2단계 야간(01~02시) · 심야(02~08시) 수면 보호 판정
 */
export function evaluateTwoStageNightPhase(hourKst: number): NightPhasePolicy {
  const h = ((Math.floor(hourKst) % 24) + 24) % 24;
  if (h === 1) {
    return {
      stage: "NIGHT_STAGE_1",
      label: "야간 보호 (1단계)",
      windowLabel: "01:00 ~ 02:00",
      summary: "성지·주성 공격 불가 · 동맹 건물 중단 · 화공/공성 피해 대폭 축소",
      rules: [
        "성지 및 유저 주성 공격 불가",
        "동맹 건물 건설 일시 중단",
        "공성치·화공 내구도 피해 5%로 축소 / 화공 병력 피해 1%로 축소",
      ],
    };
  }
  if (h >= 2 && h < 8) {
    return {
      stage: "NIGHT_STAGE_2",
      label: "심야 수면 보호 (2단계)",
      windowLabel: "02:00 ~ 08:00",
      summary: "야간 효과 전체 + 개인 건물 중단 · 점령 시간 3~6배 · 15,000명 이하 공성 불가",
      rules: [
        "야간 보호(01~02시) 효과 전체 유지 + 개인 건물 건설 중단",
        "적군 토지 점령 체력 +20 · 모든 건물 공성 매회 체력 40 소모",
        "무귀속 토지 점령 시간 3배 / 귀속 토지 점령 시간 6배",
        "병력 15,000명 이하 부대는 공성 불가",
      ],
    };
  }
  return {
    stage: "DAY",
    label: "정상 전장 시간",
    windowLabel: "08:00 ~ 01:00",
    summary: "모든 공성·토지 점령·동맹 건설이 정상 규칙으로 진행됩니다.",
    rules: [
      "일반 토지 점령 3분 (초보자 48h 기간 30초)",
      "01:00부터 야간 1단계, 02:00~08:00 심야 2단계 수면 보호 자동 발동",
    ],
  };
}
