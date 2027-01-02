import type { StatusEffectCode } from "../entities/game-models";
import { getSeasonProgressionCap } from "./season-clock.service";

/**
 * PosMul 삼국지 천하결전 독자 전법(Tactics) 마스터 카탈로그 (35종)
 * - 타 상용 SLG 고유 전법명 0% (100% PosMul 독자 명명)
 * - 구성: 무장 동시해금 키 전법 17종 + 공용 콤보/카운터 전법 12종 + 주인공 규칙 B용 1코 유틸 6종
 * - 주인공(7코 S1 → 8코 S2+) 자유 3슬롯 코스트 검증 포함
 */

export type TacticGrade = "Ex" | "S" | "A";
export type TacticCategory = "지휘" | "추격" | "액티브" | "패시브";
export type TacticScaling = "MIGHT" | "INTELLECT" | "SUPPORT";
export type TacticCost = 1 | 2 | 3;

export interface TacticCatalogItem {
  readonly id: string;
  readonly name: string;
  readonly grade: TacticGrade;
  readonly cost: TacticCost;
  readonly category: TacticCategory;
  readonly scaling: TacticScaling;
  readonly triggerRate: number;
  readonly powerPct: number;
  readonly description: string;
  readonly bestForHint: string;
  readonly artUrl: string;
  readonly unlockedByDefault: boolean;
  readonly offenseBonus: number;
  readonly defenseBonus: number;
  readonly skillRateBonus: number;
  readonly healRatio: number;
  /** 무장 획득 시 자동 동시 해금되는 키 전법 대상 무장 코드 (없으면 공용/유틸 전법) */
  readonly isKeyTacticOf?: string;
  /** 전투 v2 [Setup × Payoff] 시너지에 쓰이는 상태효과 키워드 */
  readonly statusKeywords: readonly StatusEffectCode[];
}

export const TACTIC_CATEGORY_META: Record<
  TacticCategory,
  { readonly label: string; readonly summary: string; readonly badgeCls: string }
> = {
  지휘: {
    label: "지휘",
    summary: "전투 개시 시 100% 확정 발동 · 아군 버프/적 디버프/안정적 지속 피해",
    badgeCls: "border-[#DFC186]/70 bg-[#322715] text-[#F0D395]",
  },
  추격: {
    label: "추격",
    summary: "일반 공격 직후 확률 발동 · 연격/고무력 무장과 폭발적 시너지",
    badgeCls: "border-red-400/70 bg-red-950/75 text-red-200",
  },
  액티브: {
    label: "액티브",
    summary: "매 라운드 확률 발동 · 높은 계수의 광역/단일 무력·지력 핵심 스킬",
    badgeCls: "border-amber-400/70 bg-amber-950/75 text-amber-200",
  },
  패시브: {
    label: "패시브",
    summary: "100% 상시 적용 · 발동률 증가·피해감소·반격·치명타 영구 강화",
    badgeCls: "border-sky-400/70 bg-sky-950/75 text-sky-200",
  },
};

export const TACTIC_SCALING_META: Record<
  TacticScaling,
  { readonly label: string; readonly badgeCls: string }
> = {
  MIGHT: { label: "무력계", badgeCls: "border-rose-400/60 bg-rose-950/70 text-rose-200" },
  INTELLECT: { label: "지력계", badgeCls: "border-indigo-400/60 bg-indigo-950/70 text-indigo-200" },
  SUPPORT: { label: "통솔·보조", badgeCls: "border-emerald-400/60 bg-emerald-950/70 text-emerald-200" },
};

/** 금지 상용 전법명 회귀 감시 목록 (테스트에서 0건 검증용) */
export const FORBIDDEN_COMMERCIAL_TACTIC_NAMES: readonly string[] = [
  "팔문금쇄진",
  "사별삼일",
  "태평도법",
  "백기겁영",
  "괄목상대",
];

type TacticTuple = [
  id: string,
  name: string,
  grade: TacticGrade,
  cost: TacticCost,
  category: TacticCategory,
  scaling: TacticScaling,
  triggerRate: number,
  powerPct: number,
  off: number,
  def: number,
  rate: number,
  heal: number,
  artIndex: number,
  statusKeywords: readonly StatusEffectCode[],
  bestForHint: string,
  description: string,
  isKeyTacticOf?: string,
];

const RAW_TACTICS: readonly TacticTuple[] = [
  // ── A. 무장 동시해금 키 전법 17종 (기존 주연 13인 + S1 신규 4인) ──
  ["break_ten_thousand", "천군돌파", "Ex", 3, "추격", "MIGHT", 45, 210, 0.09, 0, 0.03, 0, 0, ["DOUBLE_STRIKE", "DISARM"], "여포 · 장료 · 마초 (연격 추격 딜러)", "일반 공격 직후 단기로 적진을 돌파해 무력 210% 피해와 1턴 무장해제를 부여합니다.", "LU_BU"],
  ["hefei_raid_formation", "합비 돌격진", "S", 2, "추격", "MIGHT", 45, 215, 0.08, 0, 0.03, 0, 10, ["INTIMIDATE", "WEAKEN"], "장료 · 태사자 · 손견 (주장 저격 추격)", "일반 공격 직후 적 주장을 기습해 무력 215% 피해와 2턴 위협·허약을 부여합니다.", "ZHANG_LIAO"],
  ["azure_dragon_cleave", "청룡 단절참", "Ex", 3, "액티브", "MIGHT", 42, 210, 0.08, 0.02, 0.03, 0, 15, ["DISARM", "SILENCE"], "관우 · 장비 · 마초 (제압형 무력 주력)", "적 전열을 베어 무력 210% 피해와 1턴 무장해제·침묵을 동시에 부여합니다.", "GUAN_YU"],
  ["changban_roar_break", "장판 파진성", "S", 2, "지휘", "MIGHT", 100, 175, 0.07, 0.02, 0.03, 0, 3, ["PIERCE", "INTIMIDATE"], "장비 · 손견 · 관우 (파어·선봉 파쇄)", "전투 2·4턴 적 전체 방어 25%를 관통(파어)하고 위협 상태를 부여합니다.", "ZHANG_FEI"],
  ["lone_rider_escort", "단기 호주행", "S", 2, "패시브", "SUPPORT", 100, 155, 0.04, 0.09, 0.02, 0, 5, ["CLEANSE", "SHIELD"], "조운 · 하후돈 · 조인 (정화·면역 탱딜러)", "매 턴 45% 확률로 약화 1종을 정화하고 자신에게 보호막을 형성합니다.", "ZHAO_YUN"],
  ["wolong_qimen_array", "와룡 기문진", "Ex", 3, "지휘", "INTELLECT", 100, 190, 0.07, 0.04, 0.06, 0, 4, ["SILENCE", "CONFUSE"], "제갈량 · 곽가 · 방통 (액티브 카운터 군사)", "적의 액티브 전법 발동을 견제해 침묵을 걸고 지력 190% 반격 책략을 가합니다.", "ZHUGE_LIANG"],
  ["chibi_southeast_wind", "적벽 동남풍", "Ex", 3, "액티브", "INTELLECT", 45, 220, 0.08, 0.02, 0.05, 0, 8, ["BURN", "PIERCE"], "주유 · 육손 · 장각 (화공 폭딜 책사)", "적 전체에 연소 1스택을 부여하고, 이미 연소 상태면 화염을 폭발시켜 추가 책략 피해를 줍니다.", "ZHOU_YU"],
  ["wolf_gaze_ambush", "응시 후발계", "Ex", 3, "지휘", "INTELLECT", 100, 235, 0.08, 0.05, 0.04, 0, 12, ["SHIELD", "BURN"], "사마의 · 주유 · 제갈량 (후반 캐리 지력 주장)", "1~3턴 아군에 보호막·피해감소를 부여하고 4턴째 적 전체에 지력 235% 후반 폭발 피해를 가합니다.", "SIMA_YI"],
  ["imperial_guard_array", "제왕 어영진", "Ex", 3, "지휘", "SUPPORT", 100, 135, 0.03, 0.11, 0.03, 0.02, 14, ["SHIELD", "WEAKEN"], "조조 · 유비 · 손권 (군주·서포터 최상위 지휘)", "전투 첫 3턴 적군 공격을 허약시키고 아군 주장에게 보호막과 피해 경감을 부여합니다.", "CAO_CAO"],
  ["peach_garden_virtue", "도원 인덕령", "Ex", 3, "지휘", "SUPPORT", 100, 140, 0.03, 0.08, 0.03, 0.05, 2, ["REGEN", "CLEANSE"], "유비 · 화타 · 대교 (유지력·정화 지휘관)", "매 라운드 부대 병력을 지속 회복하고 35% 확률로 아군 상태이상 1종을 정화합니다.", "LIU_BEI"],
  ["jiangdong_balance_rule", "강동 제형술", "Ex", 3, "지휘", "SUPPORT", 100, 150, 0.06, 0.06, 0.04, 0, 17, ["DOUBLE_STRIKE", "PIERCE"], "손권 · 태사자 · 손상향 (연격·관통 시너지 군주)", "아군 주력에게 연격과 방어 관통(파어) 버프를 번갈아 부여해 공수 균형을 끌어올립니다.", "SUN_QUAN"],
  ["chained_illusion_ploy", "연환 기책", "S", 2, "액티브", "INTELLECT", 45, 195, 0.07, 0.02, 0.04, 0, 13, ["CONFUSE", "SILENCE"], "초선 · 곽가 · 제갈량 (혼란·침묵 제어 책사)", "허를 찌르는 계책으로 적 2인에게 지력 195% 피해와 2턴 혼란·침묵을 부여합니다.", "DIAO_CHAN"],
  ["green_bag_revival", "청낭 구명술", "S", 2, "지휘", "SUPPORT", 100, 135, 0.01, 0.09, 0.02, 0.055, 2, ["REGEN", "CLEANSE"], "화타 · 유비 (응급 치유·정화 명의)", "아군 손실 병력을 응급 회복하고 출혈·화상 등 지속 피해를 우선 정화합니다.", "HUA_TUO"],
  ["yellow_sky_thunder", "황천 뇌법", "Ex", 3, "패시브", "INTELLECT", 100, 155, 0.07, 0.02, 0.09, 0, 11, ["BURN", "STUN"], "장각 · 제갈량 · 주유 (핵심 지력 발동률·뇌화 패시브)", "상시 적용: 액티브 전법 발동 확률 +9%, 연소 대상 공격 시 25% 확률로 1턴 기절을 부여합니다.", "ZHANG_JIAO"],
  ["jiangdong_tiger_charge", "강동 맹호돌", "S", 2, "액티브", "MIGHT", 45, 200, 0.08, 0.02, 0.03, 0, 1, ["INTIMIDATE", "PIERCE"], "손견 · 관우 · 손상향 (속공·파어 선봉)", "선제 돌격으로 무력 200% 피해를 가하고 적에게 위협 및 방어 관통(파어)을 부여합니다.", "SUN_JIAN"],
  ["four_gen_fire_volley", "사세 화공진", "S", 2, "지휘", "INTELLECT", 100, 180, 0.06, 0.04, 0.04, 0, 8, ["BURN", "WEAKEN"], "원소 · 주유 · 장각 (연합 화살비·화공)", "2·4턴 적 전체에 화살비와 연소 1스택을 퍼붓고 적 공격력을 허약시킵니다.", "YUAN_SHAO"],
  ["tyrant_iron_edict", "폭정 철혈령", "S", 2, "지휘", "SUPPORT", 100, 160, 0.05, 0.08, 0.02, 0, 7, ["BLEED", "SHIELD"], "동탁 · 하후돈 · 조인 (출혈 회복카운터 탱커)", "적 전체에 2턴 출혈(치유량 -35%)을 부여해 유지력 덱을 무력화하고 보호막을 얻습니다.", "DONG_ZHUO"],

  // ── B. 공용 3번 슬롯 콤보·카운터 전법 12종 ──
  ["one_against_thousand", "일기당천", "Ex", 3, "추격", "MIGHT", 40, 195, 0.09, 0, 0.03, 0, 9, ["DOUBLE_STRIKE", "PIERCE"], "여포 · 손상향 · 감녕 (광역 추격 폭딜러)", "일반 공격 직후 적 전체를 휩쓸어 무력 195% 광역 피해와 파어 관통을 가합니다."],
  ["desperate_charge", "결사 돌진", "Ex", 2, "액티브", "MIGHT", 42, 205, 0.08, 0.01, 0.03, 0, 3, ["BURN", "INTIMIDATE"], "관우 · 장비 · 마초 (선봉 무력 액티브)", "선봉에서 맹렬히 돌격해 무력 205% 피해와 연소·위협을 동시에 입힙니다."],
  ["shatter_arms", "병기 파괴", "Ex", 2, "액티브", "MIGHT", 40, 190, 0.07, 0.02, 0.03, 0, 15, ["DISARM", "PIERCE"], "관우 · 장비 · 감녕 (제압형 무력 딜러)", "적 주력의 무기를 파쇄해 무력 190% 피해와 2턴 무장해제를 부여합니다."],
  ["timely_strike", "적시의 행동", "Ex", 2, "액티브", "MIGHT", 50, 175, 0.06, 0.03, 0.04, 0, 1, ["CONFUSE", "STUN"], "조운 · 손상향 · 감녕 (고속 선공 무장)", "전장의 허점을 포착해 선제 무력 175% 피해와 혼란·기절을 유발합니다."],
  ["red_cliff_fire", "맹렬한 화염", "Ex", 3, "액티브", "INTELLECT", 45, 215, 0.08, 0.02, 0.05, 0, 8, ["BURN", "WEAKEN"], "주유 · 육손 · 장각 (화공 광역 책사)", "적 전체에 2턴간 화공 연소와 지력 비례 215% 광역 책략 피해를 가합니다."],
  ["abyssal_dragon", "심연의 잠룡", "Ex", 3, "지휘", "INTELLECT", 100, 185, 0.07, 0.03, 0.06, 0, 4, ["CONFUSE", "SILENCE"], "제갈량 · 사마의 · 곽가 (지휘형 군사 책사)", "전투 내내 아군 지력 책략 피해와 발동률을 끌어올리고 적 책사를 침묵 견제합니다."],
  ["endless_counter", "끝없는 대응", "Ex", 2, "지휘", "INTELLECT", 100, 170, 0.06, 0.05, 0.05, 0, 6, ["CONFUSE", "DISARM"], "사마의 · 제갈량 · 초선 (반격 제어 책사)", "적의 전법 발동 시 즉각 지력 역공 책략과 혼란을 전개합니다."],
  ["yin_yang_harmony", "음양 조화", "Ex", 3, "지휘", "SUPPORT", 100, 140, 0.03, 0.07, 0.03, 0.045, 2, ["REGEN", "CLEANSE"], "유비 · 화타 · 조조 (힐러·유지력 덱)", "매 라운드 부대 병력을 지속 회복하고 아군 피격 피해를 15% 경감합니다."],
  ["vanguard_defense", "선봉의 사수", "Ex", 2, "패시브", "SUPPORT", 100, 150, 0.02, 0.11, 0.02, 0, 5, ["SHIELD", "CLEANSE"], "조운 · 하후돈 · 전위 · 조인 (전열 탱커 필수)", "상시 적용: 아군 주장을 향한 피해를 흡수하고 보호막·반격 위력을 강화합니다."],
  ["impregnable_bastion", "난공불락", "S", 2, "패시브", "SUPPORT", 100, 120, 0, 0.12, 0.02, 0, 7, ["SHIELD", "WEAKEN"], "조인 · 하후돈 · 동탁 (철벽 수비 탱커)", "상시 적용: 성채 공성·수성전 방어력 강화 및 첫 2턴 피해 경감 방패를 형성합니다."],
  ["gentleman_revenge", "군자의 복수", "Ex", 2, "패시브", "MIGHT", 100, 175, 0.07, 0.06, 0.02, 0, 16, ["BLEED", "PIERCE"], "하후돈 · 전위 · 조운 (반격형 무력 탱딜러)", "상시 적용: 피격 시 분노를 축적해 무력 비례 반격과 출혈을 가합니다."],
  ["mighty_three_armies", "용맹한 삼군", "S", 2, "지휘", "SUPPORT", 100, 140, 0.06, 0.06, 0.03, 0, 17, ["INTIMIDATE", "SHIELD"], "조조 · 손권 · 유비 · 원소 (3장수 밸런스 지휘)", "전투 개시 시 아군 3장수의 무력·통솔을 끌어올려 공수 균형을 강화합니다."],

  // ── C. 주인공 규칙 B(7코 S1 → 8코 S2+) 전용 1코 A급 유틸 전법 6종 ──
  ["supply_raid_cut", "기습 보급차단", "A", 1, "액티브", "MIGHT", 50, 145, 0.04, 0.01, 0.02, 0, 10, ["BLEED"], "주인공 · 경량 속공 (1코 유틸 · 힐 카운터)", "낮은 코스트로 적 보급선을 끊어 무력 145% 피해와 2턴 출혈(치유 -35%)을 부여합니다."],
  ["rapid_regroup", "긴급 진형정비", "A", 1, "지휘", "SUPPORT", 100, 110, 0.01, 0.05, 0.02, 0.02, 2, ["CLEANSE"], "주인공 · 서포터 (1코 유틸 · 제어 해제)", "전투 중 아군 주장의 제어·화상 상태를 신속 정화하고 소량 병력을 수습합니다."],
  ["field_beacon_fire", "야전 봉화신호", "A", 1, "지휘", "INTELLECT", 100, 130, 0.04, 0.01, 0.03, 0, 8, ["BURN"], "주인공 · 화공 보조 (1코 유틸 · 연소 시동)", "1턴 적 2인에게 연소 1스택을 미리 점화해 화공 폭딜 콤보의 시동을 겁니다."],
  ["vanguard_swift_step", "선봉 기동진", "A", 1, "패시브", "SUPPORT", 100, 115, 0.03, 0.02, 0.02, 0, 1, ["DOUBLE_STRIKE"], "주인공 · 추격 시동 (1코 유틸 · 연격 보조)", "전투 첫 2턴 일반 공격 연격 확률을 높여 추격 전법 콤보 발동을 돕습니다."],
  ["iron_shield_wall", "철벽 방패벽", "A", 1, "패시브", "SUPPORT", 100, 110, 0, 0.07, 0.01, 0, 7, ["SHIELD"], "주인공 · 탱커 보조 (1코 유틸 · 보호막)", "전투 개시 시 1코스트 효율로 아군 전열에 단단한 보호막 1스택을 전개합니다."],
  ["weakpoint_pierce", "허점 파쇄격", "A", 1, "추격", "MIGHT", 50, 140, 0.05, 0, 0.02, 0, 15, ["PIERCE"], "주인공 · 방관 보조 (1코 유틸 · 파어 추격)", "일반 공격 직후 적의 틈을 찔러 무력 140% 피해와 방어 관통(파어)을 부여합니다."],

  // ── D. MOD-39: 《삼국지: 천하결전》 시즌 신규 메타 전법 7종 (6대 특수 훅 실전 장착) ──
  ["frugal_silk_robe", "검소한 소복", "Ex", 2, "지휘", "SUPPORT", 100, 145, 0.02, 0.09, 0.03, 0.045, 2, ["REGEN", "SHIELD"], "유비 · 화타 · 조조 (누적 피해 트리거 유지력)", "아군 누적 2,000 병력 피해마다 즉시 치유와 피해 경감을 발동합니다. [시즌 훅: 누적피해 트리거]"],
  ["do_or_die_vow", "사생결의", "Ex", 2, "패시브", "MIGHT", 100, 190, 0.08, 0.04, 0.03, 0, 16, ["PIERCE", "INTIMIDATE"], "하후돈 · 전위 · 장비 (누적 피해 반격 폭딜)", "아군 누적 병력 피해 임계 도달 시 강렬한 반격과 방어 관통을 발동합니다. [시즌 훅: 누적피해 트리거]"],
  ["ziwu_valley_ploy", "자오의 묘책", "Ex", 3, "액티브", "MIGHT", 45, 205, 0.08, 0.02, 0.04, 0, 7, ["BLEED", "PIERCE"], "관우 · 마초 · 손견 (출혈 스택 즉시 결산)", "적에게 출혈 스택을 누적하고 임계치 도달 시 출혈을 유지한 채 전체 피해를 즉시 결산합니다. [시즌 훅: 출혈결산]"],
  ["symbol_of_authority", "권력의 상징", "Ex", 3, "지휘", "INTELLECT", 100, 175, 0.06, 0.05, 0.05, 0, 14, ["WEAKEN", "SILENCE"], "조조 · 사마의 · 제갈량 (적 속성 탈취 지휘)", "전투 중 적 주력의 지력·통솔을 탈취해 자신에게 부여하고 적 화력을 약화합니다. [시즌 훅: 속성탈취]"],
  ["southern_blade", "남방의 칼날", "Ex", 2, "액티브", "MIGHT", 45, 195, 0.08, 0.03, 0.03, 0, 9, ["PIERCE", "WEAKEN"], "손상향 · 여포 · 감녕 (무력·피감 탈취 딜러)", "적 전열의 무력과 피해 감소를 탈취해 자신에게 흡수하고 강타를 가합니다. [시즌 훅: 속성탈취]"],
  ["valiant_surge", "용맹한 약진", "Ex", 2, "추격", "MIGHT", 45, 190, 0.08, 0.01, 0.04, 0, 1, ["DOUBLE_STRIKE", "PIERCE"], "태사자 · 손상향 · 장료 (연타 연동 추격 딜러)", "일반 공격 후 연타율에 비례해 추가 공격력과 연격 버프를 갱신합니다. [시즌 훅: 연타·피신추격]"],
  ["fierce_tiger_stride", "맹호의 걸음", "Ex", 2, "추격", "MIGHT", 45, 185, 0.07, 0.02, 0.04, 0, 15, ["STUN", "DISARM"], "장료 · 마초 · 조운 (제어 연동 추격 딜러)", "일반 공격 직후 적에게 무작위 제어(기절·무장해제)와 추격 피해를 가합니다. [시즌 훅: 연타·피신추격]"],
];

export const TACTICS_CATALOG: ReadonlyArray<TacticCatalogItem> = RAW_TACTICS.map(
  ([
    id,
    name,
    grade,
    cost,
    category,
    scaling,
    triggerRate,
    powerPct,
    offenseBonus,
    defenseBonus,
    skillRateBonus,
    healRatio,
    artIndex,
    statusKeywords,
    bestForHint,
    description,
    isKeyTacticOf,
  ]) => ({
    id,
    name,
    grade,
    cost,
    category,
    scaling,
    triggerRate,
    powerPct,
    description,
    bestForHint,
    artUrl: `/assets/tactics/TACTIC_${artIndex}.jpg?v=${artIndex >= 9 ? 2 : 1}`,
    unlockedByDefault: true,
    offenseBonus,
    defenseBonus,
    skillRateBonus,
    healRatio,
    ...(isKeyTacticOf ? { isKeyTacticOf } : {}),
    statusKeywords,
  })
);

export function getTacticByName(name: string | null | undefined): TacticCatalogItem | null {
  if (!name) return null;
  return TACTICS_CATALOG.find((t) => t.name === name) ?? null;
}

/** 특정 무장 획득 시 동시 해금되는 키 전법 조회 */
export function getKeyTacticForGeneral(generalCode: string): TacticCatalogItem | null {
  return TACTICS_CATALOG.find((t) => t.isKeyTacticOf === generalCode) ?? null;
}

export interface ProtagonistTacticValidation {
  readonly valid: boolean;
  readonly totalCost: number;
  readonly maxCost: number;
  readonly reason: string;
}

/**
 * 주인공 규칙 B(고유전법 없음 · 자유 3슬롯 · 전법 코스트 합계 제한) 검증
 * - S1: 7코스트 (예: 3+3+1 / 3+2+2) · S2+: 8코스트 (예: 3+3+2)
 */
export function validateProtagonistTactics(
  tacticNames: ReadonlyArray<string>,
  seasonNumber = 1
): ProtagonistTacticValidation {
  const { protagonistTacticCostCap } = getSeasonProgressionCap(seasonNumber);
  const cleaned = tacticNames.filter((n) => n.trim().length > 0);
  if (cleaned.length > 3) {
    return {
      valid: false,
      totalCost: 0,
      maxCost: protagonistTacticCostCap,
      reason: "주인공은 최대 3개의 전법만 장착할 수 있습니다.",
    };
  }
  if (new Set(cleaned).size !== cleaned.length) {
    return {
      valid: false,
      totalCost: 0,
      maxCost: protagonistTacticCostCap,
      reason: "동일한 전법을 중복 장착할 수 없습니다.",
    };
  }

  let totalCost = 0;
  for (const name of cleaned) {
    const tactic = getTacticByName(name);
    if (!tactic) {
      return {
        valid: false,
        totalCost,
        maxCost: protagonistTacticCostCap,
        reason: `알 수 없는 전법입니다: ${name}`,
      };
    }
    totalCost += tactic.cost;
  }

  if (totalCost > protagonistTacticCostCap) {
    return {
      valid: false,
      totalCost,
      maxCost: protagonistTacticCostCap,
      reason: `시즌 ${seasonNumber} 주인공 전법 코스트 상한(${protagonistTacticCostCap}코)을 초과했습니다. (현재 ${totalCost}코)`,
    };
  }

  return {
    valid: true,
    totalCost,
    maxCost: protagonistTacticCostCap,
    reason: `주인공 3슬롯 규칙 B 적합 (${totalCost}/${protagonistTacticCostCap}코)`,
  };
}

/** 장수 성향(무력/지력/통솔)에 따라 부대 화면에 표시할 추천 보조 전법 2종 반환 */
export function getRecommendedSubTactics(params: {
  readonly might: number;
  readonly intellect: number;
  readonly leadership: number;
}): [string, string] {
  if (params.intellect >= params.might && params.intellect >= 80) {
    return ["황천 뇌법", "응시 후발계"];
  }
  if (params.might >= 90) {
    return ["천군돌파", "일기당천"];
  }
  if (params.leadership >= 88) {
    return ["제왕 어영진", "선봉의 사수"];
  }
  return ["결사 돌진", "용맹한 삼군"];
}

/** 5번째 신규 타이밍 '반응(REACTION)'을 포함한 v3 타이밍 메타 */
export type TacticCategoryV3 = TacticCategory | "반응";

export const TACTIC_TIMING_V3_META: Readonly<
  Record<TacticCategoryV3, { readonly label: string; readonly summary: string; readonly badgeCls: string }>
> = {
  ...TACTIC_CATEGORY_META,
  반응: {
    label: "반응",
    summary: "적의 특정 행동(회복·버프·연타·피격)에 즉시 개입하는 인터럽트 카운터 (체인 깊이 1 제한)",
    badgeCls: "border-fuchsia-400/70 bg-fuchsia-950/75 text-fuchsia-200",
  },
};

// ── v3 공용 일반전법 24선 & 9전법 중복 검증 ──
export {
  COMMON_TACTIC_ROLE_LABELS,
  COMMON_TACTICS_V3,
  getCommonTacticV3ById,
  validateSquadCommonTactics,
  type CommonTacticIdV3,
  type CommonTacticRoleV3,
  type CommonTacticV3Spec,
  type CommonTacticValidationResult,
} from "./common-tactics-v3";

// ── v3 무장 30인(90종 각성 도략) · Phase 1 4대 완성 덱 프리셋 ──
export {
  countAllAwakeningDoctrines,
  createProtagonistV3Spec,
  getAwakeningSpecV3,
  getGeneralV3ByCode,
  PHASE1_FOUR_DECK_PRESETS,
  ROSTER_30_GENERALS_V3,
  type AwakeningBranch,
  type AwakeningDoctrineSpec,
  type GeneralStatsV3,
  type GeneralV3Spec,
  type MechanismTagV3,
  type Phase1DeckPreset,
  type Phase1DeckPresetMember,
  type RosterTierV3,
  type UniqueSkillV3Spec,
} from "./roster-30-generals-v3";
