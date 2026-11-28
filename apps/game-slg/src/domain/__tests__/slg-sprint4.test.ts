import type { PlayerEntity, SquadEntity } from "../entities/game-models";
import {
  calculateAutoRefillDelta,
  getSquadDispatchOrigin,
  MAX_CONSECUTIVE_REMATCHES,
  shouldTriggerRematch,
} from "../services/qol-and-rematch";

const MOCK_PLAYER: PlayerEntity = {
  id: "p-1",
  seasonId: "season-0",
  userId: "u-1",
  nickname: "현덕",
  factionType: "USER",
  allianceId: null,
  colorHex: "#2E8B75",
  homeQ: 10,
  homeR: 12,
  resources: { food: 5000, wood: 5000, iron: 4000, stone: 4000, gold: 1500 },
  hourlyRates: { food: 600, wood: 600, iron: 450, stone: 450, gold: 200 },
  storageCap: 30000,
  reserveTroops: 3000,
  maxReserveTroops: 6000,
  woundedTroops: 0,
  fameMaxTiles: 25,
  buildings: {
    hall: 1,
    farm: 1,
    lumber: 1,
    iron_mine: 1,
    quarry: 1,
    warehouse: 1,
    barracks: 1,
    wall: 1,
  },
  gachaPityCount: 0,
  claimedQuests: [],
  lastFreeSummonAt: null,
  policyCode: "FARM_ARMY",
  lastExpeditionAt: null,
  tacticPoints: 600,
  autoRecruit: true,
  autoHeal: true,
  lastSyncedAt: "2026-11-28T00:00:00.000Z",
  newbieShieldUntil: "2026-11-30T00:00:00.000Z",
};

function makeSquad(overrides: Partial<SquadEntity> = {}): SquadEntity {
  return {
    id: "sq-1",
    playerId: "p-1",
    slotIndex: 1,
    name: "촉한 선봉대",
    troopType: "CAVALRY",
    formation: "BALANCED",
    commanderPgId: "pg-1",
    vice1PgId: null,
    vice2PgId: null,
    troopsCount: 1800,
    maxTroops: 3000,
    status: "IDLE",
    currentQ: 18,
    currentR: 21,
    autoReturn: false,
    autoRefill: true,
    ...overrides,
  };
}

describe("Sprint 4 무승부 연속 전투 · 현지 주둔 · 자동 보충 도메인", () => {
  it("무승부 연속 전투는 1·2차 재전투만 허용하고 3연전 한도·50명 미만·비무승부 시 종료해야 한다", () => {
    expect(MAX_CONSECUTIVE_REMATCHES).toBe(2);

    // 1차 재전투(currentRematchCount = 0) 및 2차 재전투(currentRematchCount = 1) 발동
    expect(
      shouldTriggerRematch({
        outcome: "DRAW",
        remainingAttackerTroops: 500,
        remainingDefenderTroops: 300,
        currentRematchCount: 0,
      })
    ).toBe(true);
    expect(
      shouldTriggerRematch({
        outcome: "DRAW",
        remainingAttackerTroops: 50,
        remainingDefenderTroops: 1,
        currentRematchCount: 1,
      })
    ).toBe(true);

    // 3연전 한도 도달(currentRematchCount = 2) 시 종료
    expect(
      shouldTriggerRematch({
        outcome: "DRAW",
        remainingAttackerTroops: 800,
        remainingDefenderTroops: 400,
        currentRematchCount: 2,
      })
    ).toBe(false);

    // 아군 잔여 병력 50명 미만(49명) 시 종료
    expect(
      shouldTriggerRematch({
        outcome: "DRAW",
        remainingAttackerTroops: 49,
        remainingDefenderTroops: 200,
        currentRematchCount: 0,
      })
    ).toBe(false);

    // 승리/패배 또는 적군 전멸 시 재전투 미발동
    expect(
      shouldTriggerRematch({
        outcome: "VICTORY",
        remainingAttackerTroops: 900,
        remainingDefenderTroops: 0,
        currentRematchCount: 0,
      })
    ).toBe(false);
    expect(
      shouldTriggerRematch({
        outcome: "DRAW",
        remainingAttackerTroops: 900,
        remainingDefenderTroops: 0,
        currentRematchCount: 0,
      })
    ).toBe(false);
  });

  it("현지 주둔(GARRISONED) 부대는 주둔 좌표를, 대기/행군 부대는 본성 좌표를 출발점으로 사용해야 한다", () => {
    const garrisoned = makeSquad({ status: "GARRISONED", currentQ: 22, currentR: 17 });
    const idle = makeSquad({ status: "IDLE", currentQ: 22, currentR: 17 });

    expect(getSquadDispatchOrigin(garrisoned, MOCK_PLAYER)).toEqual({
      q: 22,
      r: 17,
      isGarrisoned: true,
    });
    expect(getSquadDispatchOrigin(idle, MOCK_PLAYER)).toEqual({
      q: 10,
      r: 12,
      isGarrisoned: false,
    });
  });

  it("본성 복귀 자동 병력 보충량은 부족 병력과 예비병 중 작은 값(최소 0)으로 계산되어야 한다", () => {
    // 예비병 충분: 부족분 1200 전부 보충
    expect(calculateAutoRefillDelta({ currentTroops: 1800, maxTroops: 3000, reserveTroops: 2500 })).toBe(1200);
    // 예비병 부족: 가용 예비병 400만큼만 보충
    expect(calculateAutoRefillDelta({ currentTroops: 1800, maxTroops: 3000, reserveTroops: 400 })).toBe(400);
    // 이미 만병 또는 예비병 0: 0 반환
    expect(calculateAutoRefillDelta({ currentTroops: 3000, maxTroops: 3000, reserveTroops: 1000 })).toBe(0);
    expect(calculateAutoRefillDelta({ currentTroops: 3200, maxTroops: 3000, reserveTroops: 1000 })).toBe(0);
    expect(calculateAutoRefillDelta({ currentTroops: 1000, maxTroops: 3000, reserveTroops: 0 })).toBe(0);
  });
});
