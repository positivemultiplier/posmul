import type { PlayerEntity, PlayerGeneralEntity } from "../entities/game-models";

export interface QuestRewardSpec {
  readonly gold: number;
  readonly food: number;
  readonly wood: number;
  readonly iron: number;
  readonly stone: number;
  readonly troops: number;
}

export type QuestActionModal = "CASTLE" | "TAVERN" | "ALLIANCE" | "DONATION" | "SQUAD" | "TACTICS" | null;

export interface QuestDefinition {
  readonly id: string;
  /** 단계(챕터): 1단계 전체 수령 완료 → 2단계 자동 오픈 → 3단계 자동 오픈 */
  readonly stage: 1 | 2 | 3;
  readonly stageTitle: string;
  readonly title: string;
  readonly description: string;
  readonly reward: QuestRewardSpec;
  readonly rewardSummary: string;
  readonly actionModal: QuestActionModal;
}

export interface QuestProgressInfo {
  readonly current: number;
  readonly target: number;
  readonly label: string;
  readonly met: boolean;
}

export const QUEST_STAGES: ReadonlyArray<{ readonly stage: 1 | 2 | 3; readonly title: string }> = [
  { stage: 1, title: "제1장 · 초원 개척" },
  { stage: 2, title: "제2장 · 세력 확장" },
  { stage: 3, title: "제3장 · 중원 패권" },
];

export const IMPERIAL_QUESTS: ReadonlyArray<QuestDefinition> = [
  // === 제1장: 초원 개척 (기존 ID 100% 하위 호환) ===
  {
    id: "Q1_EXPAND_8",
    stage: 1,
    stageTitle: "제1장 · 초원 개척",
    title: "초원 개척 · 영토 확장",
    description: "주변 인접 자원지 1칸 이상을 점령해 세력을 넓히세요 (총 2칸 이상).",
    reward: { gold: 500, food: 1500, wood: 1500, iron: 1000, stone: 1000, troops: 300 },
    rewardSummary: "금화 +500 · 자원 +5,000 · 예비병 +300",
    actionModal: null,
  },
  {
    id: "Q2_HALL_LV2",
    stage: 1,
    stageTitle: "제1장 · 초원 개척",
    title: "군왕전 Lv.2 증축",
    description: "내정에서 군왕전을 Lv.2로 올려 영토 상한을 넓히세요.",
    reward: { gold: 550, food: 1000, wood: 1500, iron: 1000, stone: 1500, troops: 300 },
    rewardSummary: "금화 +550 · 자원 +5,000 · 예비병 +300",
    actionModal: "CASTLE",
  },
  {
    id: "Q3_RECRUIT_7",
    stage: 1,
    stageTitle: "제1장 · 초원 개척",
    title: "명장 등용관 첫 소환",
    description: "주점(등용)에서 무료 등용 또는 소환을 1회 이상 실행하세요.",
    reward: { gold: 600, food: 1500, wood: 1000, iron: 1500, stone: 1000, troops: 400 },
    rewardSummary: "금화 +600 · 자원 +5,000 · 예비병 +400",
    actionModal: "TAVERN",
  },
  {
    id: "Q_CH1_TROOPS",
    stage: 1,
    stageTitle: "제1장 · 초원 개척",
    title: "군비 정비 · 예비병 500 확보",
    description: "내정 병영에서 징병해 예비병 500명 이상을 확보하세요.",
    reward: { gold: 450, food: 1200, wood: 1200, iron: 1200, stone: 1000, troops: 400 },
    rewardSummary: "금화 +450 · 자원 +4,600 · 예비병 +400",
    actionModal: "CASTLE",
  },

  // === 제2장: 세력 확장 (제1장 완료 시 자동 오픈) ===
  {
    id: "Q4_ALLIANCE",
    stage: 2,
    stageTitle: "제2장 · 세력 확장",
    title: "도원결의 · 동맹 창설/가입",
    description: "동맹을 창설하거나 가입해 연맹원 영토 연지를 공유하세요.",
    reward: { gold: 550, food: 2000, wood: 2000, iron: 1500, stone: 1500, troops: 400 },
    rewardSummary: "금화 +550 · 자원 +7,000 · 예비병 +400",
    actionModal: "ALLIANCE",
  },
  {
    id: "Q_CH2_HALL3",
    stage: 2,
    stageTitle: "제2장 · 세력 확장",
    title: "군왕전 Lv.3 달성",
    description: "내정에서 군왕전을 Lv.3까지 증축해 주력 기반을 다지세요.",
    reward: { gold: 650, food: 2000, wood: 2000, iron: 2000, stone: 2000, troops: 500 },
    rewardSummary: "금화 +650 · 자원 +8,000 · 예비병 +500",
    actionModal: "CASTLE",
  },
  {
    id: "Q_CH2_HERO_LV5",
    stage: 2,
    stageTitle: "제2장 · 세력 확장",
    title: "주력 무장 Lv.5 육성",
    description: "전투·훈련으로 무장 1명 이상을 Lv.5까지 성장시키세요.",
    reward: { gold: 650, food: 1800, wood: 1800, iron: 1800, stone: 1800, troops: 500 },
    rewardSummary: "금화 +650 · 자원 +7,200 · 예비병 +500",
    actionModal: "SQUAD",
  },
  {
    id: "Q5_EXPAND_12",
    stage: 2,
    stageTitle: "제2장 · 세력 확장",
    title: "중원 진출 · 영토 10칸 달성",
    description: "자원지를 확장하고 5대 기부 성채로 진격할 기반을 다지세요.",
    reward: { gold: 950, food: 3000, wood: 3000, iron: 2500, stone: 2500, troops: 600 },
    rewardSummary: "금화 +950 (5연차!) · 예비병 +600",
    actionModal: "DONATION",
  },

  // === 제3장: 중원 패권 (제2장 완료 시 자동 오픈) ===
  {
    id: "Q_CH3_TACTIC",
    stage: 3,
    stageTitle: "제3장 · 중원 패권",
    title: "무장 전법 장착 또는 각성",
    description: "무장 육성에서 보조 전법을 장착하거나 각성하세요.",
    reward: { gold: 750, food: 2500, wood: 2500, iron: 2500, stone: 2500, troops: 600 },
    rewardSummary: "금화 +750 · 자원 +10,000 · 예비병 +600",
    actionModal: "TACTICS",
  },
  {
    id: "Q_CH3_HALL5",
    stage: 3,
    stageTitle: "제3장 · 중원 패권",
    title: "군왕전 Lv.5 대성채 완성",
    description: "군왕전을 Lv.5로 증축해 중원 패권의 거점을 완성하세요.",
    reward: { gold: 950, food: 3500, wood: 3500, iron: 3000, stone: 3000, troops: 800 },
    rewardSummary: "금화 +950 · 자원 +13,000 · 예비병 +800",
    actionModal: "CASTLE",
  },
  {
    id: "Q_CH3_EXPAND_16",
    stage: 3,
    stageTitle: "제3장 · 중원 패권",
    title: "천하 쟁패 · 영토 16칸 달성",
    description: "고레벨 자원지를 확보해 영토 16칸 이상을 달성하세요.",
    reward: { gold: 1000, food: 4000, wood: 4000, iron: 3500, stone: 3500, troops: 1000 },
    rewardSummary: "금화 +1,000 · 자원 +15,000 · 예비병 +1,000",
    actionModal: null,
  },
  {
    id: "Q_CH3_TAX",
    stage: 3,
    stageTitle: "제3장 · 중원 패권",
    title: "내정 치세 · 세금 징수 1회",
    description: "내정 관직·세수 탭에서 세금을 1회 이상 징수하세요.",
    reward: { gold: 800, food: 3000, wood: 3000, iron: 3000, stone: 3000, troops: 800 },
    rewardSummary: "금화 +800 · 자원 +12,000 · 예비병 +800",
    actionModal: "CASTLE",
  },
];

/** 패업 임무별 실시간 진행도 및 달성 여부 판정 순수 함수 */
export function evaluateQuestProgress(params: {
  readonly questId: string;
  readonly player: PlayerEntity;
  readonly ownedTileCount: number;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
}): QuestProgressInfo {
  const { questId, player, ownedTileCount, myGenerals } = params;
  const hallLv = player.buildings.hall ?? 1;
  const maxGeneralLv = myGenerals.reduce((mx, pg) => Math.max(mx, pg.level), 1);

  switch (questId) {
    case "Q1_EXPAND_8": {
      const target = 2;
      return {
        current: Math.min(ownedTileCount, target),
        target,
        label: `${Math.min(ownedTileCount, target)}/${target}칸`,
        met: ownedTileCount >= target,
      };
    }
    case "Q2_HALL_LV2": {
      const target = 2;
      return {
        current: Math.min(hallLv, target),
        target,
        label: `Lv.${hallLv}/${target}`,
        met: hallLv >= target,
      };
    }
    case "Q3_RECRUIT_7": {
      // 중복 장수 뽑기로 length가 안 늘어나던 버그 해결: 소환 이력·천장 카운트·돌파·7명 중 하나라도 충족 시 달성!
      const summoned =
        myGenerals.length >= 7 ||
        player.gachaPityCount >= 1 ||
        Boolean(player.lastFreeSummonAt) ||
        myGenerals.some((pg) => pg.stars > 1);
      return {
        current: summoned ? 1 : 0,
        target: 1,
        label: summoned ? "1/1회" : "0/1회",
        met: summoned,
      };
    }
    case "Q_CH1_TROOPS": {
      const target = 500;
      const cur = player.reserveTroops;
      return {
        current: Math.min(cur, target),
        target,
        label: `${Math.min(cur, target)}/${target}명`,
        met: cur >= target,
      };
    }
    case "Q4_ALLIANCE": {
      const joined = Boolean(player.allianceId);
      return { current: joined ? 1 : 0, target: 1, label: joined ? "1/1" : "0/1", met: joined };
    }
    case "Q_CH2_HALL3": {
      const target = 3;
      return {
        current: Math.min(hallLv, target),
        target,
        label: `Lv.${hallLv}/${target}`,
        met: hallLv >= target,
      };
    }
    case "Q_CH2_HERO_LV5": {
      const target = 5;
      return {
        current: Math.min(maxGeneralLv, target),
        target,
        label: `Lv.${maxGeneralLv}/${target}`,
        met: maxGeneralLv >= target,
      };
    }
    case "Q5_EXPAND_12": {
      const target = 10;
      return {
        current: Math.min(ownedTileCount, target),
        target,
        label: `${Math.min(ownedTileCount, target)}/${target}칸`,
        met: ownedTileCount >= target,
      };
    }
    case "Q_CH3_TACTIC": {
      const equipped = myGenerals.some(
        (pg) => Boolean(pg.equippedTactic1 || pg.equippedTactic2 || pg.isAwakened)
      );
      return { current: equipped ? 1 : 0, target: 1, label: equipped ? "1/1" : "0/1", met: equipped };
    }
    case "Q_CH3_HALL5": {
      const target = 5;
      return {
        current: Math.min(hallLv, target),
        target,
        label: `Lv.${hallLv}/${target}`,
        met: hallLv >= target,
      };
    }
    case "Q_CH3_EXPAND_16": {
      const target = 16;
      return {
        current: Math.min(ownedTileCount, target),
        target,
        label: `${Math.min(ownedTileCount, target)}/${target}칸`,
        met: ownedTileCount >= target,
      };
    }
    case "Q_CH3_TAX": {
      const count = player.dailyTaxCount ?? 0;
      return {
        current: Math.min(count, 1),
        target: 1,
        label: `${Math.min(count, 1)}/1회`,
        met: count >= 1,
      };
    }
    default:
      return { current: 0, target: 1, label: "0/1", met: false };
  }
}

/** 현재 플레이어가 진행 중인 임무 단계(1 → 2 → 3) 자동 산출 */
export function getActiveQuestStage(claimedQuests: ReadonlyArray<string>): 1 | 2 | 3 {
  const claimedSet = new Set(claimedQuests);
  for (const s of QUEST_STAGES) {
    const stageQuests = IMPERIAL_QUESTS.filter((q) => q.stage === s.stage);
    const allClaimed = stageQuests.every((q) => claimedSet.has(q.id));
    if (!allClaimed) return s.stage;
  }
  return 3;
}

/** 패업 임무 달성 여부 판정 순수 함수 (하위 호환 유지) */
export function isQuestConditionMet(params: {
  readonly questId: string;
  readonly player: PlayerEntity;
  readonly ownedTileCount: number;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
}): boolean {
  return evaluateQuestProgress(params).met;
}

/** 무료 일일 명장 등용 가능 여부 판정 (테스트 10x는 1시간, 정식 1x는 12시간) */
export function getFreeSummonCooldownSeconds(
  lastFreeSummonAt: string | null,
  speedMultiplier: number,
  nowMs: number = Date.now()
): number {
  if (!lastFreeSummonAt) return 0;
  const cooldownMs = speedMultiplier >= 5 ? 3_600_000 : 12 * 3_600_000;
  const elapsed = nowMs - new Date(lastFreeSummonAt).getTime();
  return Math.max(0, Math.ceil((cooldownMs - elapsed) / 1000));
}
