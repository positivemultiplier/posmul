import type { SeasonRoleId } from "./season-macro-policy";
import { SUBSCRIPTION_ROLE_OVERLAP_RULES } from "./siege-convoy-and-limit.service";

/**
 * C-9 · C-10 · C-11: 직업 화면 — 라운지 역할 4종(주력·공병·운송·수비)의 전문화 트리 정본
 * - 기획 결정: 새 직업 6종을 만들지 않고 기존 라운지 역할 4종의 3단계 전문화 트리로 통일
 * - 역할 변경 시 쿨다운 적용, 변경 즉시 라운지·랭킹·직업 화면 단일 출처 동기화
 */

export const ROLE_CHANGE_COOLDOWN_SECONDS = 60;
export const MAX_PROFESSION_TIER = 3;

export interface ProfessionTierNode {
  readonly tier: 1 | 2 | 3;
  readonly title: string;
  readonly effectLabel: string;
  readonly upgradeWoodCost: number;
  readonly upgradeIronCost: number;
  readonly upgradeMeritCost: number;
}

export interface ProfessionRoleTreeSpec {
  readonly roleId: SeasonRoleId;
  readonly name: string;
  readonly rankingBadge: string;
  readonly rankingMultiplier: number;
  readonly f2pBoosted: boolean;
  readonly headline: string;
  readonly nodes: readonly [ProfessionTierNode, ProfessionTierNode, ProfessionTierNode];
}

export type ProfessionTierLevels = Record<SeasonRoleId, 1 | 2 | 3>;

export const DEFAULT_PROFESSION_TIERS: ProfessionTierLevels = {
  VANGUARD: 1,
  ENGINEER: 1,
  LOGISTICS: 1,
  DEFENDER: 1,
};

export const PROFESSION_ROLE_TREES: ReadonlyArray<ProfessionRoleTreeSpec> = [
  {
    roleId: "VANGUARD",
    name: "주력",
    rankingBadge: "전선 돌파 ×1.0",
    rankingMultiplier: 1.0,
    f2pBoosted: false,
    headline: "제1군 병력 보강 · 관문/연참 최전선 타격 전문화",
    nodes: [
      {
        tier: 1,
        title: "1단계 · 선봉 돌격",
        effectLabel: "제1군 출진 병력 보너스 +100 · 공격력 +3% (공정 상한 기준 내 적용)",
        upgradeWoodCost: 0,
        upgradeIronCost: 0,
        upgradeMeritCost: 0,
      },
      {
        tier: 2,
        title: "2단계 · 파죽지세",
        effectLabel: "제1군 출진 병력 보너스 +150 · 공격력 +6% · 연참 무훈 +10%",
        upgradeWoodCost: 800,
        upgradeIronCost: 700,
        upgradeMeritCost: 150,
      },
      {
        tier: 3,
        title: "3단계 · 천하선봉",
        effectLabel: "제1군 출진 병력 보너스 +200 · 공격력 +10% · 성벽 1틱 근접 피해 +15%",
        upgradeWoodCost: 1500,
        upgradeIronCost: 1300,
        upgradeMeritCost: 350,
      },
    ],
  },
  {
    roleId: "ENGINEER",
    name: "공병",
    rankingBadge: "무과금 우대 ×1.5",
    rankingMultiplier: 1.5,
    f2pBoosted: true,
    headline: "공성 도로 개척 · 전방 막사 건설비 절감 전문화 (무과금 기여 ×1.5)",
    nodes: [
      {
        tier: 1,
        title: "1단계 · 야전 공병",
        effectLabel: "막사·도로 건설비 -25% · 도로 건설 속도 +15% · 시즌 기여 ×1.5",
        upgradeWoodCost: 0,
        upgradeIronCost: 0,
        upgradeMeritCost: 0,
      },
      {
        tier: 2,
        title: "2단계 · 급속 가교",
        effectLabel: "막사·도로 건설비 -35% · 도로 건설 속도 +25% · 시즌 기여 ×1.5",
        upgradeWoodCost: 750,
        upgradeIronCost: 650,
        upgradeMeritCost: 150,
      },
      {
        tier: 3,
        title: "3단계 · 공성 대공병",
        effectLabel: "막사·도로 건설비 -45% · 도로 건설 속도 +35% · 시즌 기여 ×1.5",
        upgradeWoodCost: 1400,
        upgradeIronCost: 1200,
        upgradeMeritCost: 350,
      },
    ],
  },
  {
    roleId: "LOGISTICS",
    name: "운송",
    rankingBadge: "무과금 우대 ×1.5",
    rankingMultiplier: 1.5,
    f2pBoosted: true,
    headline: "충차·공성병기 고속 운송 · 자원 획득 증대 전문화 (무과금 기여 ×1.5)",
    nodes: [
      {
        tier: 1,
        title: "1단계 · 치중 보급",
        effectLabel: "행군 속도 +15% · 자원 획득 +15% · 시즌 기여 ×1.5",
        upgradeWoodCost: 0,
        upgradeIronCost: 0,
        upgradeMeritCost: 0,
      },
      {
        tier: 2,
        title: "2단계 · 신속 운송",
        effectLabel: "행군 속도 +22% · 자원 획득 +25% · 충차 호위 방어 +10%",
        upgradeWoodCost: 750,
        upgradeIronCost: 650,
        upgradeMeritCost: 150,
      },
      {
        tier: 3,
        title: "3단계 · 천하치중",
        effectLabel: "행군 속도 +30% · 자원 획득 +35% · 충차 호위 방어 +20%",
        upgradeWoodCost: 1400,
        upgradeIronCost: 1200,
        upgradeMeritCost: 350,
      },
    ],
  },
  {
    roleId: "DEFENDER",
    name: "수비",
    rankingBadge: "수성 보너스 ×1.2",
    rankingMultiplier: 1.2,
    f2pBoosted: false,
    headline: "예비병 상한 확충 · 막사 회복 · 관문/성채 수성 전문화",
    nodes: [
      {
        tier: 1,
        title: "1단계 · 성문 수성",
        effectLabel: "예비병 보충/상한 +200 · 막사 회복 +15% · 시즌 기여 ×1.2",
        upgradeWoodCost: 0,
        upgradeIronCost: 0,
        upgradeMeritCost: 0,
      },
      {
        tier: 2,
        title: "2단계 · 철벽 방어선",
        effectLabel: "예비병 보충/상한 +350 · 막사 회복 +25% · 방어 손실 -8%",
        upgradeWoodCost: 750,
        upgradeIronCost: 650,
        upgradeMeritCost: 150,
      },
      {
        tier: 3,
        title: "3단계 · 난공불락",
        effectLabel: "예비병 보충/상한 +500 · 막사 회복 +40% · 방어 손실 -15%",
        upgradeWoodCost: 1400,
        upgradeIronCost: 1200,
        upgradeMeritCost: 350,
      },
    ],
  },
];

export const PROFESSION_OVERLAP_RULES = SUBSCRIPTION_ROLE_OVERLAP_RULES;

export interface ActiveProfessionModifiers {
  readonly roleId: SeasonRoleId;
  readonly tier: 1 | 2 | 3;
  readonly vanguardExtraTroops: number;
  readonly engineerBuildCostMultiplier: number;
  readonly logisticsMarchSpeedMultiplier: number;
  readonly logisticsResourceGainMultiplier: number;
  readonly defenderReserveBonus: number;
}

/** 현재 활성 역할 + 전문화 단계에 따른 실제 수치 계수 반환 */
export function resolveActiveProfessionModifiers(
  roleId: SeasonRoleId | null | undefined,
  tiers?: Partial<ProfessionTierLevels> | null
): ActiveProfessionModifiers {
  const activeRole: SeasonRoleId = roleId ?? "VANGUARD";
  const tier = (tiers?.[activeRole] ?? 1) as 1 | 2 | 3;

  return {
    roleId: activeRole,
    tier,
    vanguardExtraTroops:
      activeRole === "VANGUARD" ? (tier === 3 ? 200 : tier === 2 ? 150 : 100) : 0,
    engineerBuildCostMultiplier:
      activeRole === "ENGINEER" ? (tier === 3 ? 0.55 : tier === 2 ? 0.65 : 0.75) : 1.0,
    logisticsMarchSpeedMultiplier:
      activeRole === "LOGISTICS" ? (tier === 3 ? 1.3 : tier === 2 ? 1.22 : 1.15) : 1.0,
    logisticsResourceGainMultiplier:
      activeRole === "LOGISTICS" ? (tier === 3 ? 1.35 : tier === 2 ? 1.25 : 1.15) : 1.0,
    defenderReserveBonus:
      activeRole === "DEFENDER" ? (tier === 3 ? 500 : tier === 2 ? 350 : 200) : 0,
  };
}

/** C-11: 역할 변경 쿨다운 남은 초 계산 (0이면 즉시 변경 가능) */
export function getRoleChangeRemainingSeconds(
  lastChangedAtMs: number | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!lastChangedAtMs) return 0;
  const elapsedSec = Math.floor((nowMs - lastChangedAtMs) / 1000);
  return Math.max(0, ROLE_CHANGE_COOLDOWN_SECONDS - elapsedSec);
}
