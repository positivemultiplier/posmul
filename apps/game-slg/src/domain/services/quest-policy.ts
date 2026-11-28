import type { PlayerEntity, PlayerGeneralEntity } from "../entities/game-models";

export interface QuestRewardSpec {
  readonly gold: number;
  readonly food: number;
  readonly wood: number;
  readonly iron: number;
  readonly stone: number;
  readonly troops: number;
}

export interface QuestDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly reward: QuestRewardSpec;
  readonly rewardSummary: string;
  readonly actionModal: "CASTLE" | "TAVERN" | "ALLIANCE" | "DONATION" | null;
}

export const IMPERIAL_QUESTS: ReadonlyArray<QuestDefinition> = [
  {
    id: "Q1_EXPAND_8",
    title: "초원 개척 · 영토 8칸 달성",
    description: "주변 인접 자원지 1칸 이상을 점령해 세력을 넓히세요.",
    reward: { gold: 500, food: 1500, wood: 1500, iron: 1000, stone: 1000, troops: 300 },
    rewardSummary: "금화 +500 · 자원 +5,000 · 예비병 +300",
    actionModal: null,
  },
  {
    id: "Q2_HALL_LV2",
    title: "군왕전 Lv.2 증축",
    description: "내성 조감도에서 군왕전을 Lv.2로 올려 영토 상한을 넓히세요.",
    reward: { gold: 550, food: 1000, wood: 1500, iron: 1000, stone: 1500, troops: 300 },
    rewardSummary: "금화 +550 · 자원 +5,000 · 예비병 +300",
    actionModal: "CASTLE",
  },
  {
    id: "Q3_RECRUIT_7",
    title: "천하 명장 등용 (장수 7명)",
    description: "명장 등용관에서 무료 등용 또는 소환으로 신규 장수를 영입하세요.",
    reward: { gold: 600, food: 1500, wood: 1000, iron: 1500, stone: 1000, troops: 400 },
    rewardSummary: "금화 +600 · 자원 +5,000 · 예비병 +400",
    actionModal: "TAVERN",
  },
  {
    id: "Q4_ALLIANCE",
    title: "도원결의 · 연맹 창설/가입",
    description: "연맹을 창설하거나 가입해 연맹원 영토 연지를 공유하세요.",
    reward: { gold: 550, food: 2000, wood: 2000, iron: 1500, stone: 1500, troops: 400 },
    rewardSummary: "금화 +550 · 자원 +7,000 · 예비병 +400",
    actionModal: "ALLIANCE",
  },
  {
    id: "Q5_EXPAND_12",
    title: "중원 진출 · 영토 12칸 달성",
    description: "자원지를 확장하고 5대 기부 성채로 진격할 기반을 다지세요.",
    reward: { gold: 950, food: 3000, wood: 3000, iron: 2500, stone: 2500, troops: 600 },
    rewardSummary: "금화 +950 (5연차!) · 예비병 +600",
    actionModal: "DONATION",
  },
];

/** 패업 임무 달성 여부 판정 순수 함수 */
export function isQuestConditionMet(params: {
  readonly questId: string;
  readonly player: PlayerEntity;
  readonly ownedTileCount: number;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
}): boolean {
  const { questId, player, ownedTileCount, myGenerals } = params;
  switch (questId) {
    case "Q1_EXPAND_8":
      return ownedTileCount >= 8;
    case "Q2_HALL_LV2":
      return (player.buildings.hall ?? 1) >= 2;
    case "Q3_RECRUIT_7":
      return myGenerals.length >= 7;
    case "Q4_ALLIANCE":
      return Boolean(player.allianceId);
    case "Q5_EXPAND_12":
      return ownedTileCount >= 12;
    default:
      return false;
  }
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
