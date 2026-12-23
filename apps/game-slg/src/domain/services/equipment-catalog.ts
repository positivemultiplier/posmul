import type { EquipmentSlot } from "../entities/game-models";

/**
 * 삼국지 명품 보물 15종 카탈로그 (순수 도메인 서비스 · 외부 의존성 0)
 * 무기(WEAPON) 5종 · 명마(MOUNT) 5종 · 병서(BOOK) 5종
 */

export interface EquipmentSpec {
  readonly code: string;
  readonly name: string;
  readonly slot: EquipmentSlot;
  readonly rarity: number;
  readonly mightBonus: number;
  readonly intellectBonus: number;
  readonly leadershipBonus: number;
  readonly speedBonus: number;
  readonly iconUrl: string;
  readonly passiveDesc: string;
}

export interface EquipmentBonusSummary {
  readonly mightBonus: number;
  readonly intellectBonus: number;
  readonly leadershipBonus: number;
  readonly speedBonus: number;
}

export const EQUIPMENT_CATALOG: ReadonlyArray<EquipmentSpec> = [
  // === 무기 (WEAPON) 5종 ===
  {
    code: "QINGLONG_BLADE",
    name: "청룡언월도",
    slot: "WEAPON",
    rarity: 5,
    mightBonus: 12,
    intellectBonus: 0,
    leadershipBonus: 5,
    speedBonus: 2,
    iconUrl: "/assets/items/QINGLONG_BLADE.jpg?v=1",
    passiveDesc: "관우의 신병기. 무력과 통솔을 크게 끌어올려 전선 돌파력을 극대화합니다.",
  },
  {
    code: "FANGTIAN_HALBERD",
    name: "방천화극",
    slot: "WEAPON",
    rarity: 5,
    mightBonus: 14,
    intellectBonus: 0,
    leadershipBonus: 2,
    speedBonus: 3,
    iconUrl: "/assets/items/FANGTIAN_HALBERD.jpg?v=1",
    passiveDesc: "여포의 무쌍 화극. 압도적 무력과 선공 속도로 적 주력을 유린합니다.",
  },
  {
    code: "YITIAN_SWORD",
    name: "의천검",
    slot: "WEAPON",
    rarity: 4,
    mightBonus: 7,
    intellectBonus: 3,
    leadershipBonus: 3,
    speedBonus: 0,
    iconUrl: "/assets/items/YITIAN_SWORD.jpg?v=1",
    passiveDesc: "조조의 패왕 검. 무력·지력·통솔을 고르게 보강하는 균형형 명검입니다.",
  },
  {
    code: "ZHANGBA_SPEAR",
    name: "장팔사모",
    slot: "WEAPON",
    rarity: 4,
    mightBonus: 9,
    intellectBonus: 0,
    leadershipBonus: 3,
    speedBonus: 1,
    iconUrl: "/assets/items/ZHANGBA_SPEAR.jpg?v=1",
    passiveDesc: "장비의 애용 장창. 돌격 돌파력과 근접 파괴력을 한층 강화합니다.",
  },
  {
    code: "FEATHER_FAN",
    name: "백우선",
    slot: "WEAPON",
    rarity: 5,
    mightBonus: 0,
    intellectBonus: 13,
    leadershipBonus: 4,
    speedBonus: 2,
    iconUrl: "/assets/items/FEATHER_FAN.jpg?v=1",
    passiveDesc: "제갈량의 학우 부채. 책략 위력과 전술 지휘력을 극한으로 높입니다.",
  },

  // === 명마 (MOUNT) 5종 ===
  {
    code: "RED_HARE",
    name: "적토마",
    slot: "MOUNT",
    rarity: 5,
    mightBonus: 4,
    intellectBonus: 0,
    leadershipBonus: 2,
    speedBonus: 14,
    iconUrl: "/assets/items/RED_HARE.jpg?v=1",
    passiveDesc: "천하 제일의 명마. 압도적 기동력으로 전장 선공권을 장악합니다.",
  },
  {
    code: "DILU_HORSE",
    name: "적로",
    slot: "MOUNT",
    rarity: 5,
    mightBonus: 0,
    intellectBonus: 3,
    leadershipBonus: 6,
    speedBonus: 10,
    iconUrl: "/assets/items/DILU_HORSE.jpg?v=1",
    passiveDesc: "유비를 구한 신마. 기동력과 통솔을 높여 부대 생존력을 끌어올립니다.",
  },
  {
    code: "JUEYING_HORSE",
    name: "절영",
    slot: "MOUNT",
    rarity: 4,
    mightBonus: 2,
    intellectBonus: 0,
    leadershipBonus: 2,
    speedBonus: 9,
    iconUrl: "/assets/items/RED_HARE.jpg?v=1",
    passiveDesc: "그림자조차 따르지 못하는 준마. 빠른 선제 타격 기회를 열어줍니다.",
  },
  {
    code: "ZHAOHUANG_HORSE",
    name: "조황비전",
    slot: "MOUNT",
    rarity: 4,
    mightBonus: 2,
    intellectBonus: 2,
    leadershipBonus: 3,
    speedBonus: 6,
    iconUrl: "/assets/items/DILU_HORSE.jpg?v=1",
    passiveDesc: "조조의 애마. 안정적인 기동력과 지휘 균형을 동시에 제공합니다.",
  },
  {
    code: "WAR_STEED",
    name: "중원 준마",
    slot: "MOUNT",
    rarity: 3,
    mightBonus: 1,
    intellectBonus: 0,
    leadershipBonus: 1,
    speedBonus: 5,
    iconUrl: "/assets/items/DILU_HORSE.jpg?v=1",
    passiveDesc: "잘 조련된 중원 군마. 기본 행군 속도와 선공력을 보강합니다.",
  },

  // === 병서 (BOOK) 5종 ===
  {
    code: "ART_OF_WAR",
    name: "손자병법",
    slot: "BOOK",
    rarity: 5,
    mightBonus: 2,
    intellectBonus: 8,
    leadershipBonus: 8,
    speedBonus: 2,
    iconUrl: "/assets/items/ART_OF_WAR.jpg?v=1",
    passiveDesc: "병가의 최고 경전. 지력과 통솔을 동시에 극대화해 전황을 지배합니다.",
  },
  {
    code: "TAIPING_SCROLL",
    name: "태평요술",
    slot: "BOOK",
    rarity: 5,
    mightBonus: 0,
    intellectBonus: 12,
    leadershipBonus: 3,
    speedBonus: 4,
    iconUrl: "/assets/items/TAIPING_SCROLL.jpg?v=1",
    passiveDesc: "신비한 도술 비급. 책략 위력과 전술 전개 속도를 대폭 끌어올립니다.",
  },
  {
    code: "MENGDE_BOOK",
    name: "맹덕신서",
    slot: "BOOK",
    rarity: 4,
    mightBonus: 2,
    intellectBonus: 6,
    leadershipBonus: 5,
    speedBonus: 0,
    iconUrl: "/assets/items/ART_OF_WAR.jpg?v=1",
    passiveDesc: "조조가 편찬한 실전 병법서. 전술 이해도와 부대 통솔력을 높입니다.",
  },
  {
    code: "SIX_STRATEGIES",
    name: "육도삼략",
    slot: "BOOK",
    rarity: 4,
    mightBonus: 1,
    intellectBonus: 5,
    leadershipBonus: 6,
    speedBonus: 1,
    iconUrl: "/assets/items/ART_OF_WAR.jpg?v=1",
    passiveDesc: "태공망의 고대 병서. 공수 균형 잡힌 안정적인 지휘력을 부여합니다.",
  },
  {
    code: "BASIC_TACTICS",
    name: "병법입문",
    slot: "BOOK",
    rarity: 3,
    mightBonus: 1,
    intellectBonus: 3,
    leadershipBonus: 3,
    speedBonus: 0,
    iconUrl: "/assets/items/TAIPING_SCROLL.jpg?v=1",
    passiveDesc: "초급 장수를 위한 진법 입문서. 기초 지력과 통솔을 보강합니다.",
  },
];

const EQUIPMENT_BY_CODE: ReadonlyMap<string, EquipmentSpec> = new Map(
  EQUIPMENT_CATALOG.map((item) => [item.code, item])
);

/** DB RPC 드랍 코드와 도메인 표준 코드 간 호환 별칭 매핑 */
const EQUIPMENT_CODE_ALIASES: Readonly<Record<string, string>> = {
  GREEN_DRAGON_BLADE: "QINGLONG_BLADE",
  SKY_PIERCER_HALBERD: "FANGTIAN_HALBERD",
  SERPENT_SPEAR: "ZHANGBA_SPEAR",
  IRON_HALBERD: "YITIAN_SWORD",
  HEX_MARK: "DILU_HORSE",
  SHADOW_RUNNER: "JUEYING_HORSE",
  CLAW_YELLOW_FLASH: "ZHAOHUANG_HORSE",
  WHITE_FEATHER_FAN: "FEATHER_FAN",
  MENGDE_NEW_BOOK: "MENGDE_BOOK",
};

/** 보물 코드로 카탈로그 명세 조회 (DB 별칭 포함, 미존재 시 null) */
export function getEquipmentByCode(code: string | null | undefined): EquipmentSpec | null {
  if (!code) return null;
  const canonical = EQUIPMENT_CODE_ALIASES[code] ?? code;
  return EQUIPMENT_BY_CODE.get(canonical) ?? null;
}

/** 보물 코드로 실사 아이콘 URL 조회 (미존재 시 null) */
export function getEquipmentIconUrl(code: string | null | undefined): string | null {
  return getEquipmentByCode(code)?.iconUrl ?? null;
}

/**
 * 장수 장착 보물(무기·명마·병서 최대 3슬롯) 스탯 보너스 합산
 * 동일 슬롯 중복 코드가 전달되어도 슬롯당 최초 1종만 적용하여 어뷰징을 차단합니다.
 */
export function sumEquipmentBonuses(
  codes: ReadonlyArray<string | null | undefined>
): EquipmentBonusSummary {
  let mightBonus = 0;
  let intellectBonus = 0;
  let leadershipBonus = 0;
  let speedBonus = 0;

  const equippedSlots = new Set<EquipmentSlot>();

  for (const code of codes) {
    const item = getEquipmentByCode(code);
    if (!item) continue;
    if (equippedSlots.has(item.slot)) continue;
    equippedSlots.add(item.slot);

    mightBonus += item.mightBonus;
    intellectBonus += item.intellectBonus;
    leadershipBonus += item.leadershipBonus;
    speedBonus += item.speedBonus;
  }

  return {
    mightBonus,
    intellectBonus,
    leadershipBonus,
    speedBonus,
  };
}

// ── v3 시너지 아이템 18선 · 3인 장비 이원화 · 주인공 PoE 4대 키스톤 ──
export {
  evaluateActiveSquadItemSets,
  getSynergyItemByCode,
  PROTAGONIST_KEYSTONES,
  SYNERGY_ITEM_CATALOG,
  validateDualEquipmentLoadout,
  type DualEquipmentMemberInput,
  type DualEquipmentValidationResult,
  type ProtagonistKeystoneCode,
  type ProtagonistKeystoneSpec,
  type SynergyItemCategory,
  type SynergyItemEffectSpec,
  type SynergyItemPenaltySpec,
  type SynergyItemSlot,
  type SynergyItemSpec,
} from "./synergy-items-v3";
