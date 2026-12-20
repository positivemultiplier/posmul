import type { AllianceRoleTitle, FactionSide, LaneId } from "./arena-tournament.service";

export type RoleGovernanceAction =
  | "DEPLOY_FLEX_ALLIANCE"
  | "SELECT_BUFF_CITY"
  | "ORDER_ARENA_REP"
  | "ISSUE_LANE_RALLY"
  | "FIGHT_ARENA_REPRESENTATIVE"
  | "MAINTAIN_SUPPLY"
  | "OPERATE_SIEGE_ENGINEERS"
  | "SCOUT_HIDDEN_ALLIANCE"
  | "MAINTAIN_BUFF_CITY";

export interface AllianceRoleSpec {
  readonly role: AllianceRoleTitle;
  readonly label: string;
  readonly quotaLabel: string;
  readonly maxSlots: number | null; // null = 무제한(무과금 핵심 인력)
  readonly summary: string;
  readonly coreDuties: ReadonlyArray<string>;
}

export interface ClubRoleMember {
  readonly id: string;
  readonly nickname: string;
  readonly side: FactionSide;
  readonly role: AllianceRoleTitle;
  readonly assignedLane: LaneId | "ALL";
  /** Phase A 1일 연무전 용병 스카우트 평점 (S/A/B/C) */
  readonly scoutGrade: "S" | "A" | "B" | "C";
  readonly isMercenary: boolean;
  readonly meritScore: number; // 무훈
  readonly supplyScore: number; // 보급 기여
  readonly engineerScore: number; // 공병 기여
  readonly scoutScore: number; // 정찰 기여
}

export interface OfficerLogisticsStatus {
  readonly supplyActive: boolean;
  readonly engineersDeployed: boolean;
  readonly scoutIntelFresh: boolean;
  readonly buffCityMaintained: boolean;
}

export interface OfficerLogisticsImpact {
  readonly moraleAttackMult: number; // 보급 끊김 시 0.80 (-20%)
  readonly moraleAttackPenaltyPct: number; // 0 또는 -20
  readonly siegeWallDamageMult: number; // 공병 미투입 시 0.30 (-70%)
  readonly siegeWallPenaltyPct: number; // 0 또는 -70
  readonly summary: string;
}

export interface RoleContributionSummary {
  readonly totalMerit: number;
  readonly totalLogistics: number;
  readonly topVanguard: ClubRoleMember | null;
  readonly topOfficer: ClubRoleMember | null;
}

/** 대장군급(MVP 단일 리그 · P2W 0%) 연맹 4대 직책 편제 스펙 */
export const ALLIANCE_ROLE_SPECS: Readonly<Record<AllianceRoleTitle, AllianceRoleSpec>> = {
  SUPREME_COMMANDER: {
    role: "SUPREME_COMMANDER",
    label: "총사령관",
    quotaLabel: "1명",
    maxSlots: 1,
    summary: "진영 전체 전략 오더 · 자유 2연맹 숨김 배치 · 버프성 정책 승인",
    coreDuties: ["자유 2연맹 배치", "버프성 선택", "연무전 대표 오더"],
  },
  CORPS_LEADER: {
    role: "CORPS_LEADER",
    label: "군단장",
    quotaLabel: "3명 (라인별 1명)",
    maxSlots: 3,
    summary: "탑 · 미드 · 바텀 각 라인 집결(Rally) 및 성채 공성 지휘",
    coreDuties: ["탑/미드/바텀 집결 오더", "샛길 방어 배치"],
  },
  VANGUARD_CAPTAIN: {
    role: "VANGUARD_CAPTAIN",
    label: "선봉장",
    quotaLabel: "9명 (용병 영입 가능)",
    maxSlots: 9,
    summary: "최전선 교전 및 관문/연장전 연무전(Bo3) 대표 출전",
    coreDuties: ["최전선 무훈 교전", "연무전 대표 출전", "평일 스카우트 평점(S~C) 연동"],
  },
  OFFICER: {
    role: "OFFICER",
    label: "관료 (무과금 필수)",
    quotaLabel: "무제한 · 무과금 핵심",
    maxSlots: null,
    summary: "보급·공병·정찰·버프성 유지 전담 (관료 없이는 공성 불가 구조)",
    coreDuties: [
      "① 보급 (끊김 시 아군 사기·공격 -20%)",
      "② 공병 (미투입 시 성벽 피해 -70%)",
      "③ 정찰 (상대 숨김 자유 연맹 공개)",
      "④ 버프성 유지",
    ],
  },
};

/** 역할별 권한 매트릭스 검증 */
export function canRolePerformAction(
  role: AllianceRoleTitle,
  action: RoleGovernanceAction
): { readonly ok: boolean; readonly reason?: string } {
  const allowed: Readonly<Record<RoleGovernanceAction, ReadonlyArray<AllianceRoleTitle>>> = {
    DEPLOY_FLEX_ALLIANCE: ["SUPREME_COMMANDER"],
    SELECT_BUFF_CITY: ["SUPREME_COMMANDER", "OFFICER"],
    ORDER_ARENA_REP: ["SUPREME_COMMANDER"],
    ISSUE_LANE_RALLY: ["SUPREME_COMMANDER", "CORPS_LEADER"],
    FIGHT_ARENA_REPRESENTATIVE: ["SUPREME_COMMANDER", "VANGUARD_CAPTAIN"],
    MAINTAIN_SUPPLY: ["OFFICER", "SUPREME_COMMANDER"],
    OPERATE_SIEGE_ENGINEERS: ["OFFICER", "SUPREME_COMMANDER"],
    SCOUT_HIDDEN_ALLIANCE: ["OFFICER", "SUPREME_COMMANDER"],
    MAINTAIN_BUFF_CITY: ["OFFICER", "SUPREME_COMMANDER"],
  };

  if (allowed[action].includes(role)) {
    return { ok: true };
  }
  const requiredLabels = allowed[action].map((r) => ALLIANCE_ROLE_SPECS[r].label).join(" 또는 ");
  return {
    ok: false,
    reason: `권한 부족: [${ALLIANCE_ROLE_SPECS[role].label}]은 수행할 수 없습니다. (${requiredLabels} 전용)`,
  };
}

/**
 * 무과금 필수 관료 시스템 전투 영향 계산
 * - 보급 끊김 시: 아군 사기·공격력 -20% (×0.80)
 * - 공병 미투입 시: 성벽 파괴 피해 -70% (×0.30)
 */
export function evaluateOfficerLogisticsImpact(
  status: Pick<OfficerLogisticsStatus, "supplyActive" | "engineersDeployed">
): OfficerLogisticsImpact {
  const moraleAttackMult = status.supplyActive ? 1.0 : 0.8;
  const moraleAttackPenaltyPct = status.supplyActive ? 0 : -20;
  const siegeWallDamageMult = status.engineersDeployed ? 1.0 : 0.3;
  const siegeWallPenaltyPct = status.engineersDeployed ? 0 : -70;

  let summary = "보급선 유지(100%) · 공병대 정상 투입(성벽 피해 100%)";
  if (!status.supplyActive && !status.engineersDeployed) {
    summary = "⚠️ 보급 끊김(사기·공격 -20%) + 공병 부재(성벽 피해 -70%) — 관료 지원 긴급 필요!";
  } else if (!status.supplyActive) {
    summary = "⚠️ 보급선 차단됨 — 아군 사기·공격력 -20% 페널티 적용 중";
  } else if (!status.engineersDeployed) {
    summary = "⚠️ 공병 미투입 — 성벽 파괴 피해 -70% 페널티 적용 중";
  }

  return {
    moraleAttackMult,
    moraleAttackPenaltyPct,
    siegeWallDamageMult,
    siegeWallPenaltyPct,
    summary,
  };
}

/** 대장군급 MVP 초기 청진영 구단·용병 편제표 생성 (1·3·9·관료 구조) */
export function createInitialClubRoster(myNickname = "주군"): ReadonlyArray<ClubRoleMember> {
  return [
    {
      id: "role-sc-1",
      nickname: myNickname,
      side: "BLUE",
      role: "SUPREME_COMMANDER",
      assignedLane: "ALL",
      scoutGrade: "S",
      isMercenary: false,
      meritScore: 4200,
      supplyScore: 1200,
      engineerScore: 950,
      scoutScore: 800,
    },
    {
      id: "role-cl-top",
      nickname: "북벌군단장",
      side: "BLUE",
      role: "CORPS_LEADER",
      assignedLane: "TOP",
      scoutGrade: "A",
      isMercenary: false,
      meritScore: 3600,
      supplyScore: 600,
      engineerScore: 700,
      scoutScore: 400,
    },
    {
      id: "role-cl-mid",
      nickname: "낙양지휘관",
      side: "BLUE",
      role: "CORPS_LEADER",
      assignedLane: "MID",
      scoutGrade: "A",
      isMercenary: false,
      meritScore: 3900,
      supplyScore: 650,
      engineerScore: 800,
      scoutScore: 450,
    },
    {
      id: "role-cl-bot",
      nickname: "적벽수군장",
      side: "BLUE",
      role: "CORPS_LEADER",
      assignedLane: "BOT",
      scoutGrade: "B",
      isMercenary: false,
      meritScore: 3100,
      supplyScore: 550,
      engineerScore: 620,
      scoutScore: 380,
    },
    {
      id: "role-van-1",
      nickname: "연무용병·천하무쌍",
      side: "BLUE",
      role: "VANGUARD_CAPTAIN",
      assignedLane: "MID",
      scoutGrade: "S",
      isMercenary: true,
      meritScore: 6850,
      supplyScore: 200,
      engineerScore: 350,
      scoutScore: 150,
    },
    {
      id: "role-van-2",
      nickname: "장판선봉·조자룡",
      side: "BLUE",
      role: "VANGUARD_CAPTAIN",
      assignedLane: "TOP",
      scoutGrade: "A",
      isMercenary: true,
      meritScore: 5400,
      supplyScore: 240,
      engineerScore: 310,
      scoutScore: 200,
    },
    {
      id: "role-off-1",
      nickname: "목우유마·보급관",
      side: "BLUE",
      role: "OFFICER",
      assignedLane: "MID",
      scoutGrade: "B",
      isMercenary: false,
      meritScore: 1400,
      supplyScore: 5800,
      engineerScore: 5200,
      scoutScore: 3400,
    },
    {
      id: "role-off-2",
      nickname: "천리안·척후관료",
      side: "BLUE",
      role: "OFFICER",
      assignedLane: "BOT",
      scoutGrade: "C",
      isMercenary: false,
      meritScore: 1100,
      supplyScore: 3600,
      engineerScore: 4100,
      scoutScore: 4900,
    },
  ];
}

/** 역할별 시즌 기여도(무훈·보급·공병·정찰) 집계 및 핵심 공로자 추출 */
export function aggregateRoleContributions(
  roster: ReadonlyArray<ClubRoleMember>
): RoleContributionSummary {
  let totalMerit = 0;
  let totalLogistics = 0;

  for (const m of roster) {
    totalMerit += m.meritScore;
    totalLogistics += m.supplyScore + m.engineerScore + m.scoutScore;
  }

  const vanguards = roster.filter((m) => m.role === "VANGUARD_CAPTAIN");
  const officers = roster.filter((m) => m.role === "OFFICER");

  const topVanguard =
    [...vanguards].sort((a, b) => b.meritScore - a.meritScore)[0] ?? null;
  const topOfficer =
    [...officers].sort(
      (a, b) =>
        b.supplyScore +
        b.engineerScore +
        b.scoutScore -
        (a.supplyScore + a.engineerScore + a.scoutScore)
    )[0] ?? null;

  return {
    totalMerit,
    totalLogistics,
    topVanguard,
    topOfficer,
  };
}
