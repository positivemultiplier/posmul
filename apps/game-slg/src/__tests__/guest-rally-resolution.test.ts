import { guestResolveDueRallies } from "@/application/guest-local-engine";
import { applyGuestPreviewSnapshot } from "@/application/guest-preview-snapshot";
import type { AllianceRallyEntity } from "@/domain/entities/game-models";

describe("guestResolveDueRallies (동맹 집결 만료 자동 정산 & 유령 마커 방지)", () => {
  test("만료 전 집결은 유지하고, launchesAt 경과 시 성채 합동 타격·전공 보너스·동맹 채팅 공지 후 정리한다", () => {
    const base = applyGuestPreviewSnapshot({
      season: {
        id: "s-rally",
        code: "S1",
        name: "S1",
        status: "ACTIVE",
        mapSize: 120,
        speedMultiplier: 1,
        holdDurationSeconds: 43200,
        nightShieldStartHour: 2,
        nightShieldEndHour: 8,
        newbieShieldHours: 1,
        isTestSandbox: true,
        accumulatedGameSeconds: 0,
        speedChangedAt: undefined,
      },
      tiles: [],
      cities: [
        {
          id: "city-luoyang",
          seasonId: "s-rally",
          code: "LUOYANG",
          name: "낙양",
          regionName: "사예",
          tier: 1,
          centerQ: 60,
          centerR: 60,
          maxDurability: 5000,
          currentDurability: 5000,
          garrisonPower: 2000,
          maxGarrisonPower: 2000,
          siegeOpensAt: new Date(0).toISOString(),
          ownerPlayerId: null,
          ownerAllianceId: null,
          occupiedAt: null,
          holdConfirmedAt: null,
          status: "OPEN",
        },
      ],
      players: [],
      alliances: [],
      allGenerals: [],
      activeMarches: [],
      myPlayer: null,
      myGenerals: [],
      mySquads: [],
      myBattleReports: [],
      chatMessages: [],
      worldBosses: [],
      activeRallies: [],
      myEquipments: [],
      serverNowIso: new Date(Date.UTC(2026, 11, 28, 10, 0, 0)).toISOString(),
    });

    const nowMs = Date.UTC(2026, 11, 28, 10, 0, 0);
    const rally: AllianceRallyEntity = {
      id: "rally-test-1",
      seasonId: "s-rally",
      allianceId: "ally-1",
      allianceTag: "촉한",
      leaderPlayerId: base.myPlayer!.id,
      leaderNickname: base.myPlayer!.nickname,
      targetQ: 60,
      targetR: 60,
      targetName: "낙양",
      targetBossId: null,
      targetCityId: "city-luoyang",
      launchesAt: new Date(nowMs + 60_000).toISOString(),
      status: "GATHERING",
      totalTroops: 4000,
      memberCount: 2,
      memberPlayerIds: [base.myPlayer!.id, "ally-member-2"],
    };

    const withRally = { ...base, activeRallies: [rally] };

    // 1) 만료 전에는 유지
    const before = guestResolveDueRallies({
      snapshot: withRally,
      cityPatches: {},
      nowMs,
    });
    expect(before.changed).toBe(false);
    expect(before.snapshot.activeRallies).toHaveLength(1);

    // 2) 만료 후 자동 정산 (공병 역할 1.25× 반영)
    const after = guestResolveDueRallies({
      snapshot: withRally,
      cityPatches: {},
      loungeSelection: {
        factionId: "SHU",
        roleId: "ENGINEER",
        starterGeneralCode: "GUAN_YU",
        selectedAtIso: new Date(nowMs).toISOString(),
      },
      nowMs: nowMs + 61_000,
    });

    expect(after.changed).toBe(true);
    expect(after.resolvedCount).toBe(1);
    expect(after.snapshot.activeRallies).toHaveLength(0);
    expect(after.snapshot.cities[0]!.garrisonPower).toBeLessThan(2000);
    expect(after.snapshot.myPlayer!.meritPoints).toBe((base.myPlayer!.meritPoints ?? 0) + 300);
    expect(after.snapshot.chatMessages.some((m) => m.message.includes("[집결 완료]"))).toBe(true);
    expect(after.floatingTexts).toHaveLength(1);
  });
});
