/* eslint-disable no-restricted-imports */
import {
  convertLowestLevelTileToRoad,
  guestAbandonTile,
  guestCancelTileRoad,
  guestConvertTileToRoad,
  guestDispatchMarch,
  guestResolveArrivedMarches,
  guestTickCapturingTiles,
} from "@/application/guest-local-engine";
import { applyGuestPreviewSnapshot } from "@/application/guest-preview-snapshot";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { HexTileEntity } from "@/domain/entities/game-models";
import { mergePersistedOverlayIntoSnapshot } from "@/presentation/hooks/three-lane-overlay-storage";

function buildSnapshot(mapSize = 20): WorldSnapshotDto {
  const nowIso = new Date().toISOString();
  const tiles: HexTileEntity[] = [];
  for (let q = 1; q <= mapSize; q++) {
    for (let r = 1; r <= mapSize; r++) {
      tiles.push({
        seasonId: "season-s1",
        q,
        r,
        terrain: "FARM",
        resourceType: "FOOD",
        resourceLevel: (q + r) % 3 === 0 ? 3 : 2,
        ownerPlayerId: null,
        ownerAllianceId: null,
        cityId: null,
        garrisonPower: 400,
        buildingType: "NONE",
      });
    }
  }
  return applyGuestPreviewSnapshot({
    season: {
      id: "season-s1",
      code: "S1",
      name: "시즌 1 · 삼국정립",
      status: "ACTIVE",
      mapSize,
      speedMultiplier: 1,
      holdDurationSeconds: 180,
      nightShieldStartHour: 0,
      nightShieldEndHour: 0,
      newbieShieldHours: 0,
      accumulatedGameSeconds: 0,
      speedChangedAt: nowIso,
      isTestSandbox: true,
    },
    tiles,
    cities: [],
    alliances: [],
    players: [],
    activeMarches: [],
    chatMessages: [],
    allGenerals: [],
    worldBosses: [],
    activeRallies: [],
    myPlayer: null,
    myGenerals: [],
    mySquads: [],
    myEquipments: [],
    myBattleReports: [],
    serverNowIso: nowIso,
  });
}

describe("《삼국지: 천하결전》 자동점령 도로 전환 조건 · 무장 경험치 · 토지 보호/포기", () => {
  test("1. 자동점령 도로 전환: 영지 상한 미만이고 목표 토지가 더 높은 등급이 아니면 자원지를 도로로 전환하지 않고 유지한다", () => {
    const base = buildSnapshot();
    const myId = base.myPlayer!.id;
    const hq = base.myPlayer!.homeQ;
    const hr = base.myPlayer!.homeR;

    // 내 영지 1칸(Lv.2) 보유 중, 명성 상한은 넉넉함(>= 20)
    const ownedTileCoord = { q: hq + 2, r: hr };
    const snap: WorldSnapshotDto = {
      ...base,
      myPlayer: { ...base.myPlayer!, fameMaxTiles: 20 },
      tiles: base.tiles.map((t) =>
        t.q === ownedTileCoord.q && t.r === ownedTileCoord.r
          ? { ...t, ownerPlayerId: myId, resourceLevel: 2, isRoad: false }
          : t
      ),
    };

    // 목표 토지가 Lv.2(동일 등급)이고 상한도 여유 → 도로로 전환되면 안 됨!
    const kept = convertLowestLevelTileToRoad({
      snapshot: snap,
      preferredKey: `${ownedTileCoord.q},${ownedTileCoord.r}`,
      onlyWhenCapFullOrLowerThanLevel: 2,
    });
    expect(kept.converted).toBe(false);

    // 목표 토지가 Lv.4(더 높은 등급) 존재 → 낮은 등급(Lv.2) 토지를 도로로 전환!
    const upgraded = convertLowestLevelTileToRoad({
      snapshot: snap,
      preferredKey: `${ownedTileCoord.q},${ownedTileCoord.r}`,
      onlyWhenCapFullOrLowerThanLevel: 4,
    });
    expect(upgraded.converted).toBe(true);
    if (upgraded.converted) {
      expect(upgraded.tileKey).toBe(`${ownedTileCoord.q},${ownedTileCoord.r}`);
      expect(upgraded.patch.isRoad).toBe(true);
    }

    // 영지 상한이 가득 찬 상태(territoryCount >= fameMaxTiles) → 목표 등급 무관하게 자동 도로 전환!
    const capFullSnap: WorldSnapshotDto = {
      ...snap,
      myPlayer: { ...snap.myPlayer!, fameMaxTiles: 1 },
    };
    const capFullRes = convertLowestLevelTileToRoad({
      snapshot: capFullSnap,
      preferredKey: `${ownedTileCoord.q},${ownedTileCoord.r}`,
      onlyWhenCapFullOrLowerThanLevel: 1,
    });
    expect(capFullRes.converted).toBe(true);
  });

  test("2. 토지 점령 시 교전 승리 + 점령 완료 보너스 무장 경험치가 오르고, 서버 스냅샷 새로고침에서도 보존된다", () => {
    const base = buildSnapshot();
    const sq = base.mySquads[0]!;
    const commanderId = sq.commanderPgId!;
    const hq = base.myPlayer!.homeQ;
    const hr = base.myPlayer!.homeR;
    const targetQ = hq + 1;
    const targetR = hr;

    // 주장 초기 레벨/경험치 확인 및 타일 인접 설정
    const initialGeneral = base.myGenerals.find((g) => g.id === commanderId)!;
    const prepared: WorldSnapshotDto = {
      ...base,
      tiles: base.tiles.map((t) =>
        t.q === targetQ && t.r === targetR
          ? { ...t, ownerPlayerId: null, resourceLevel: 2, garrisonPower: 200 }
          : t
      ),
      myGenerals: base.myGenerals.map((g) =>
        g.id === commanderId ? { ...g, level: 1, exp: 0, stamina: 120 } : g
      ),
    };

    const nowMs = Date.now();
    const disp = guestDispatchMarch(prepared, {
      squadId: sq.id,
      targetQ,
      targetR,
      enforceAdjacencyRule: false,
      nowMs,
    });
    expect(disp.ok).toBe(true);
    if (!disp.ok) return;

    // 1단계: 행군 도착 → 10초 교전 페이즈 개시
    const arriveMs = nowMs + (disp.durationSec + 5) * 1000;
    const clashStarted = guestResolveArrivedMarches({
      snapshot: disp.snapshot,
      tilePatches: {},
      cityPatches: {},
      squadStreaks: {},
      capturingTiles: {},
      enableClashAndCapturePhases: true,
      nowMs: arriveMs,
    });
    const clashingMarch = clashStarted.snapshot.activeMarches.find((m) => m.squadId === sq.id);
    const battleDoneMs = clashingMarch?.battleEndsAt
      ? new Date(clashingMarch.battleEndsAt).getTime() + 1000
      : arriveMs + 15000;

    // 1-2단계: 교전 종료 → 교전 승리 경험치 획득 & 3분 점령 시작
    const resolved = guestResolveArrivedMarches({
      snapshot: clashStarted.snapshot,
      tilePatches: clashStarted.tilePatches,
      cityPatches: clashStarted.cityPatches,
      squadStreaks: clashStarted.squadStreaks,
      capturingTiles: clashStarted.capturingTiles,
      enableClashAndCapturePhases: true,
      nowMs: battleDoneMs,
    });
    const afterBattleGen = resolved.snapshot.myGenerals.find((g) => g.id === commanderId)!;
    expect(
      afterBattleGen.level > 1 || afterBattleGen.exp > 0
    ).toBe(true);
    expect(
      resolved.floatingTexts.some((ft) => ft.text.includes("EXP +") || ft.text.includes("Lv."))
    ).toBe(true);

    // 2단계: 점령 완료 틱 → 완료 보너스 경험치 + 점령 보호(protectedUntil) 10분 부여!
    const capKey = `${targetQ},${targetR}`;
    const cap = resolved.capturingTiles[capKey];
    expect(cap).toBeDefined();
    if (!cap) return;

    const completeMs = cap.completesAtMs + 1000;
    const capTick = guestTickCapturingTiles({
      snapshot: resolved.snapshot,
      tilePatches: resolved.tilePatches,
      squadStreaks: resolved.squadStreaks,
      capturingTiles: resolved.capturingTiles,
      nowMs: completeMs,
    });
    expect(capTick.captureCompletedCount).toBe(1);

    const afterCapGen = capTick.snapshot.myGenerals.find((g) => g.id === commanderId)!;
    const totalBefore = afterBattleGen.level * 10000 + afterBattleGen.exp;
    const totalAfter = afterCapGen.level * 10000 + afterCapGen.exp;
    expect(totalAfter).toBeGreaterThan(totalBefore);

    const capturedTile = capTick.snapshot.tiles.find((t) => t.q === targetQ && t.r === targetR)!;
    expect(capturedTile.ownerPlayerId).toBe(prepared.myPlayer!.id);
    expect(capturedTile.protectedUntil).toBeTruthy();
    expect(Date.parse(capturedTile.protectedUntil!)).toBeGreaterThan(completeMs);

    // 3단계: 서버 DB 폴링 스냅샷(exp: 0)이 덮어쓰려 해도 오버레이 병합으로 경험치/레벨 보존!
    const refreshedFromServer = mergePersistedOverlayIntoSnapshot(prepared, {
      tilesByKey: { [capKey]: capturedTile },
      squadTroopsById: {},
      generalProgressById: {
        [commanderId]: { level: afterCapGen.level, exp: afterCapGen.exp },
      },
      loopBuiltRoadCount: 0,
      updatedAt: completeMs,
    });
    const preservedGen = refreshedFromServer.myGenerals.find((g) => g.id === commanderId)!;
    expect(preservedGen.level).toBe(afterCapGen.level);
    expect(preservedGen.exp).toBe(afterCapGen.exp);
    expect(initialGeneral).toBeDefined();
  });

  test("3. 점령 보호(면전) 중인 적 토지는 공격이 차단되고, 내 토지는 도로 전환 및 3라인 토지 포기가 정상 동작한다", () => {
    const base = buildSnapshot();
    const myId = base.myPlayer!.id;
    const sq = base.mySquads[0]!;
    const hq = base.myPlayer!.homeQ;
    const hr = base.myPlayer!.homeR;
    const nowMs = Date.now();

    // 적 토지에 10분 점령 보호 부여
    const enemyQ = hq + 1;
    const enemyR = hr;
    const ownedQ = hq + 2;
    const ownedR = hr;

    const snap: WorldSnapshotDto = {
      ...base,
      tiles: base.tiles.map((t) => {
        if (t.q === enemyQ && t.r === enemyR) {
          return {
            ...t,
            ownerPlayerId: "enemy-warlord-1",
            protectedUntil: new Date(nowMs + 5 * 60 * 1000).toISOString(),
          };
        }
        if (t.q === ownedQ && t.r === ownedR) {
          return {
            ...t,
            ownerPlayerId: myId,
            isRoad: false,
            resourceLevel: 2,
          };
        }
        return t;
      }),
    };

    // 점령 보호 중인 적 토지 공격 차단 확인
    const blocked = guestDispatchMarch(snap, {
      squadId: sq.id,
      targetQ: enemyQ,
      targetR: enemyR,
      enforceAdjacencyRule: false,
      nowMs,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.error).toContain("점령 보호");
    }

    // 내 토지 원클릭 도로 전환 + 도로 취소(영지 복구) + 도로 포기(점령 취소) 확인
    const roadRes = guestConvertTileToRoad(snap, {}, ownedQ, ownedR);
    expect(roadRes.ok).toBe(true);
    if (roadRes.ok) {
      const roadTile = roadRes.snapshot.tiles.find((t) => t.q === ownedQ && t.r === ownedR)!;
      expect(roadTile.isRoad).toBe(true);
      expect(roadTile.ownerPlayerId).toBe(myId);

      // 도로 취소 → 다시 일반 자원 영지로 복구
      const cancelRoadRes = guestCancelTileRoad(roadRes.snapshot, roadRes.tilePatches, ownedQ, ownedR);
      expect(cancelRoadRes.ok).toBe(true);
      if (cancelRoadRes.ok) {
        const restored = cancelRoadRes.snapshot.tiles.find((t) => t.q === ownedQ && t.r === ownedR)!;
        expect(restored.isRoad).toBe(false);
        expect(restored.ownerPlayerId).toBe(myId);
      }

      // 도로 상태에서 바로 포기(점령 취소) → 무주지 복귀
      const abandonRoadRes = guestAbandonTile(roadRes.snapshot, roadRes.tilePatches, ownedQ, ownedR);
      expect(abandonRoadRes.ok).toBe(true);
      if (abandonRoadRes.ok) {
        const unowned = abandonRoadRes.snapshot.tiles.find((t) => t.q === ownedQ && t.r === ownedR)!;
        expect(unowned.ownerPlayerId).toBeNull();
        expect(unowned.isRoad).toBe(false);
      }
    }

    // 주성 본진 도로 전환 / 포기 차단 확인
    const homeRoadBlocked = guestConvertTileToRoad(snap, {}, hq, hr);
    expect(homeRoadBlocked.ok).toBe(false);
    const homeAbandonBlocked = guestAbandonTile(snap, {}, hq, hr);
    expect(homeAbandonBlocked.ok).toBe(false);

    // 3라인 확장 좌표(fallbackTile) 토지 포기 정상 동작 확인 (주성 2×2 외곽 좌표)
    const threeLaneTile: HexTileEntity = {
      seasonId: "season-s1",
      q: 28,
      r: 84,
      terrain: "FOREST",
      resourceType: "WOOD",
      resourceLevel: 3,
      ownerPlayerId: myId,
      ownerAllianceId: null,
      cityId: null,
      garrisonPower: 600,
      buildingType: "NONE",
      protectedUntil: new Date(nowMs + 60000).toISOString(),
    };
    const abandonRes = guestAbandonTile(snap, {}, 28, 84, {
      fallbackTile: threeLaneTile,
      overrideHomeCoord: { q: 26, r: 84 },
    });
    expect(abandonRes.ok).toBe(true);
    if (abandonRes.ok) {
      const abandoned = abandonRes.snapshot.tiles.find((t) => t.q === 28 && t.r === 84)!;
      expect(abandoned.ownerPlayerId).toBeNull();
      expect(abandoned.protectedUntil).toBeNull();
      expect(abandoned.isRoad).toBe(false);
    }
  });
});
