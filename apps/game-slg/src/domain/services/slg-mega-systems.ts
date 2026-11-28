import type {
  AcademyTechKey,
  DiplomacyStance,
  EquipmentSlot,
} from "../entities/game-models";
import { EQUIPMENT_CATALOG, type EquipmentSpec } from "./equipment-catalog";

/** 7일 패업 출석 보상 스펙 */
export interface DailyCheckinRewardSpec {
  readonly day: number;
  readonly title: string;
  readonly badge: string;
  readonly gold: number;
  readonly food: number;
  readonly wood: number;
  readonly iron: number;
  readonly stone: number;
  readonly tacticPoints: number;
  readonly troops: number;
  readonly rewardItemRarity?: 4 | 5;
}

export const DAILY_CHECKIN_REWARDS: ReadonlyArray<DailyCheckinRewardSpec> = [
  { day: 1, title: "군자금 하사", badge: "금화 500", gold: 500, food: 0, wood: 0, iron: 0, stone: 0, tacticPoints: 0, troops: 0 },
  { day: 2, title: "4대 군량 보급", badge: "자원 각 2,000", gold: 0, food: 2000, wood: 2000, iron: 2000, stone: 2000, tacticPoints: 0, troops: 0 },
  { day: 3, title: "병법서 연찬", badge: "전법점 400", gold: 0, food: 0, wood: 0, iron: 0, stone: 0, tacticPoints: 400, troops: 0 },
  { day: 4, title: "의용군 합류", badge: "예비병 800", gold: 0, food: 0, wood: 0, iron: 0, stone: 0, tacticPoints: 0, troops: 800 },
  { day: 5, title: "황실 포상금", badge: "금화 1,000", gold: 1000, food: 0, wood: 0, iron: 0, stone: 0, tacticPoints: 150, troops: 0 },
  { day: 6, title: "명장 보물함", badge: "4★ 보물 확정", gold: 300, food: 0, wood: 0, iron: 0, stone: 0, tacticPoints: 0, troops: 0, rewardItemRarity: 4 },
  { day: 7, title: "천하 전설 보물", badge: "5★ 전설 보물", gold: 800, food: 0, wood: 0, iron: 0, stone: 0, tacticPoints: 300, troops: 0, rewardItemRarity: 5 },
];

/** 군주 태학(기술 연구 트리 6종) 메타데이터 */
export interface AcademyTechSpec {
  readonly key: AcademyTechKey;
  readonly name: string;
  readonly maxLevel: number;
  readonly effectPerLevel: string;
  readonly category: "내정" | "군사";
}

export const ACADEMY_TECH_SPECS: ReadonlyArray<AcademyTechSpec> = [
  { key: "farming", name: "둔전 수리학", maxLevel: 5, effectPerLevel: "4대 자원 시간당 생산 +120/Lv", category: "내정" },
  { key: "warehouse", name: "대창고 축조", maxLevel: 5, effectPerLevel: "자원 창고 상한 +15,000/Lv", category: "내정" },
  { key: "command", name: "군단 통솔학", maxLevel: 5, effectPerLevel: "전 부대 최대 병력 +300명/Lv", category: "군사" },
  { key: "offense", name: "강병 무예술", maxLevel: 5, effectPerLevel: "전 부대 실전 공격력 +3%/Lv", category: "군사" },
  { key: "defense", name: "철벽 진법술", maxLevel: 5, effectPerLevel: "전 부대 실전 방어력 +3%/Lv", category: "군사" },
  { key: "medicine", name: "화타 의술", maxLevel: 5, effectPerLevel: "전투 부상병 회수율 +4%/Lv", category: "군사" },
];

export function getAcademyResearchCost(currentLevel: number): { readonly resourceEach: number; readonly gold: number } {
  const nextLv = Math.max(1, currentLevel + 1);
  return { resourceEach: nextLv * 700, gold: nextLv * 180 };
}

export function getAcademyCombatBonuses(
  tech?: Partial<Record<AcademyTechKey, number>> | null
): { readonly offenseMult: number; readonly defenseMult: number; readonly woundedBonusRate: number } {
  const off = Math.max(0, Math.min(5, tech?.offense ?? 0));
  const def = Math.max(0, Math.min(5, tech?.defense ?? 0));
  const med = Math.max(0, Math.min(5, tech?.medicine ?? 0));
  return {
    offenseMult: 1 + off * 0.03,
    defenseMult: 1 + def * 0.03,
    woundedBonusRate: med * 0.04,
  };
}

/** 전공 상점 상품 카탈로그 */
export interface MeritShopItemSpec {
  readonly id: "MERIT_TACTIC_BOX" | "MERIT_TROOP_PACK" | "MERIT_RESOURCE_CHEST" | "MERIT_LEGEND_RELIC";
  readonly name: string;
  readonly description: string;
  readonly cost: number;
  readonly badge: string;
}

export const MERIT_SHOP_ITEMS: ReadonlyArray<MeritShopItemSpec> = [
  { id: "MERIT_TACTIC_BOX", name: "고대 병법서 꾸러미", description: "전법점 +400 즉시 지급", cost: 150, badge: "전법 육성" },
  { id: "MERIT_TROOP_PACK", name: "근위 정예병 징발권", description: "예비병 +1,000명 즉시 편입", cost: 180, badge: "병력 보충" },
  { id: "MERIT_RESOURCE_CHEST", name: "군수 보급 대마차", description: "식·목·철·석 각 +3,000 지급", cost: 200, badge: "내정 지원" },
  { id: "MERIT_LEGEND_RELIC", name: "5★ 전설 보물 상자", description: "청룡언월도·적토마 등 5★ 전설 보물 확정", cost: 450, badge: "전설 확정" },
];

/** 대장간 슬롯 지정 단조 확률 추첨 (5★ 18% / 4★ 47% / 3★ 35%) */
export function rollForgedEquipment(slot: EquipmentSlot, rngValue: number = Math.random()): EquipmentSpec {
  const targetRarity = rngValue < 0.18 ? 5 : rngValue < 0.65 ? 4 : 3;
  const pool = EQUIPMENT_CATALOG.filter((e) => e.slot === slot && e.rarity === targetRarity);
  const fallback = EQUIPMENT_CATALOG.filter((e) => e.slot === slot);
  const list = pool.length > 0 ? pool : fallback;
  const idx = Math.floor(Math.abs(rngValue * 9973) % list.length);
  return list[idx] ?? EQUIPMENT_CATALOG[0]!;
}

/** 지정 희귀도 보물 추첨 (출석 6~7일차 · 전공 상점 전설 보물함) */
export function pickEquipmentByRarity(rarity: 4 | 5, rngValue: number = Math.random()): EquipmentSpec {
  const pool = EQUIPMENT_CATALOG.filter((e) => e.rarity === rarity);
  const idx = Math.floor(Math.abs(rngValue * 7919) % Math.max(1, pool.length));
  return pool[idx] ?? EQUIPMENT_CATALOG[0]!;
}

/** 보물 제련(+1~+5) 보너스 배수 (+1강당 장비 능력치 +15%) */
export function getEquipmentEnhanceMultiplier(enhanceLevel: number = 0): number {
  return 1 + Math.max(0, Math.min(5, enhanceLevel)) * 0.15;
}

/** 휴전 보호막(면전패) 활성 여부 및 남은 초 반환 */
export function getPeaceShieldRemainingSeconds(
  peaceShieldUntil: string | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!peaceShieldUntil) return 0;
  const diff = Math.floor((new Date(peaceShieldUntil).getTime() - nowMs) / 1000);
  return Math.max(0, diff);
}

/** 연맹 외교 상태 한글 라벨 및 전투 배수 (WAR 선전포고 시 공격 +6%) */
export const DIPLOMACY_LABELS: Record<DiplomacyStance, { readonly label: string; readonly cls: string }> = {
  ALLY: { label: "우호 동맹", cls: "border-emerald-400/55 bg-emerald-950/60 text-emerald-200" },
  NAP: { label: "불가침", cls: "border-sky-400/55 bg-sky-950/60 text-sky-200" },
  WAR: { label: "선전포고", cls: "border-red-400/60 bg-red-950/65 text-red-200" },
  NEUTRAL: { label: "중립", cls: "border-[#536478] bg-[#1B232D] text-[#9EB0C4]" },
};

export function getDiplomacyAttackMultiplier(stance: DiplomacyStance | undefined): number {
  return stance === "WAR" ? 1.06 : 1.0;
}
