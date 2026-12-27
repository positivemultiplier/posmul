/* eslint-disable no-restricted-imports */
import {
  guestDispatchMarch,
  guestRefillAllIdleSquads,
  guestSmartRefillSquad,
  previewSmartRefillSquad,
} from "@/application/guest-local-engine";
import { applyGuestPreviewSnapshot } from "@/application/guest-preview-snapshot";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { HexTileEntity } from "@/domain/entities/game-models";

function buildBaseSnapshot(): WorldSnapshotDto {
  const nowIso = new Date().toISOString();
  const tiles: HexTileEntity[] = [];
  for (let q = 1; q <= 20; q++) {
    for (let r = 1; r <= 20; r++) {
      tiles.push({
        seasonId: "season-s1",
        q,
        r,
        terrain: "FARM",
        resourceType: "FOOD",
        resourceLevel: 2,
        ownerPlayerId: null,
        ownerAllianceId: null,
        cityId: null,
        garrisonPower: 600,
        buildingType: "NONE",
      });
    }
  }
  const base: WorldSnapshotDto = {
    season: {
      id: "season-s1",
      code: "S1",
      name: "시즌 1 · 삼국정립",
      status: "ACTIVE",
      mapSize: 20,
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
  };
  return applyGuestPreviewSnapshot(base);
}

describe("《삼국지: 천하결전》 원클릭 스마트 만충 & 전 부대 일괄 만충 QoL", () => {
  test("예비병(무료) → 부상병 치료(식량) → 부족분 즉시 징병(식량·목재·철)을 1클릭으로 우선순위에 따라 만충한다", () => {
    const snap = buildBaseSnapshot();
    const player = snap.myPlayer!;
    const sq1 = snap.mySquads[0]!;

    const prepared: WorldSnapshotDto = {
      ...snap,
      myPlayer: {
        ...player,
        reserveTroops: 150,
        woundedTroops: 100,
        resources: { food: 5000, wood: 5000, iron: 5000, stone: 5000, gold: 1000 },
      },
      mySquads: snap.mySquads.map((s) =>
        s.id === sq1.id ? { ...s, status: "IDLE", troopsCount: 500, maxTroops: 1000 } : s
      ),
    };

    const preview = previewSmartRefillSquad(prepared, sq1.id);
    expect(preview.canRefit).toBe(true);
    expect(preview.need).toBe(500);
    expect(preview.fromReserve).toBe(150);
    expect(preview.fromWounded).toBe(100);
    expect(preview.fromRecruit).toBe(250);
    expect(preview.totalAdded).toBe(500);
    expect(preview.afterTroops).toBe(1000);

    const res = guestSmartRefillSquad(prepared, sq1.id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const afterSq = res.snapshot.mySquads.find((s) => s.id === sq1.id)!;
    expect(afterSq.troopsCount).toBe(1000);
    expect(res.snapshot.myPlayer!.reserveTroops).toBe(0);
    expect(res.snapshot.myPlayer!.woundedTroops).toBe(0);
    expect(res.snapshot.myPlayer!.resources.food).toBeLessThan(5000);
    expect(res.snapshot.myPlayer!.resources.wood).toBe(5000 - Math.round(250 * 1.2));
    expect(res.snapshot.myPlayer!.resources.iron).toBe(5000 - Math.round(250 * 1.2));
  });

  test("자원이 부족하면 보유 자원으로 가능한 최대치까지만 안전하게 보충하고 음수가 되지 않는다", () => {
    const snap = buildBaseSnapshot();
    const player = snap.myPlayer!;
    const sq1 = snap.mySquads[0]!;

    const prepared: WorldSnapshotDto = {
      ...snap,
      myPlayer: {
        ...player,
        reserveTroops: 0,
        woundedTroops: 0,
        resources: { food: 200, wood: 60, iron: 60, stone: 100, gold: 0 },
      },
      mySquads: snap.mySquads.map((s) =>
        s.id === sq1.id ? { ...s, status: "IDLE", troopsCount: 400, maxTroops: 1000 } : s
      ),
    };

    const res = guestSmartRefillSquad(prepared, sq1.id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    // wood=60 / 1.2 = 50명 상한
    expect(res.preview.fromRecruit).toBe(50);
    expect(res.snapshot.mySquads.find((s) => s.id === sq1.id)!.troopsCount).toBe(450);
    expect(res.snapshot.myPlayer!.resources.food).toBeGreaterThanOrEqual(0);
    expect(res.snapshot.myPlayer!.resources.wood).toBeGreaterThanOrEqual(0);
    expect(res.snapshot.myPlayer!.resources.iron).toBeGreaterThanOrEqual(0);
  });

  test("야전(본성·막사 외 일반 타일) 주둔 중인 부대는 무료 스마트 만충이 차단된다", () => {
    const snap = buildBaseSnapshot();
    const sq1 = snap.mySquads[0]!;
    const prepared: WorldSnapshotDto = {
      ...snap,
      mySquads: snap.mySquads.map((s) =>
        s.id === sq1.id
          ? {
              ...s,
              status: "GARRISONED",
              currentQ: snap.myPlayer!.homeQ + 4,
              currentR: snap.myPlayer!.homeR + 4,
              troopsCount: 400,
              maxTroops: 1000,
            }
          : s
      ),
    };
    const res = guestSmartRefillSquad(prepared, sq1.id);
    expect(res.ok).toBe(false);
  });

  test("전 부대 일괄 만충(guestRefillAllIdleSquads)이 본성 대기 중인 여러 부대를 1클릭으로 모두 채운다", () => {
    const snap = buildBaseSnapshot();
    const player = snap.myPlayer!;
    const prepared: WorldSnapshotDto = {
      ...snap,
      myPlayer: {
        ...player,
        reserveTroops: 500,
        woundedTroops: 0,
        resources: { food: 10000, wood: 10000, iron: 10000, stone: 10000, gold: 1000 },
      },
      mySquads: snap.mySquads.map((s, idx) =>
        idx < 2 ? { ...s, status: "IDLE", troopsCount: 600, maxTroops: 1000 } : s
      ),
    };

    const res = guestRefillAllIdleSquads(prepared);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.refilledCount).toBeGreaterThanOrEqual(2);
    expect(res.totalAdded).toBeGreaterThanOrEqual(800);
    expect(res.snapshot.mySquads[0]!.troopsCount).toBe(1000);
    expect(res.snapshot.mySquads[1]!.troopsCount).toBe(1000);
  });

  test("출진 직전 자동 만충 후 즉시 출진하면 만충 병력으로 행군이 개시된다", () => {
    const snap = buildBaseSnapshot();
    const player = snap.myPlayer!;
    const sq1 = snap.mySquads[0]!;
    const targetQ = player.homeQ + 2;
    const targetR = player.homeR;

    const prepared: WorldSnapshotDto = {
      ...snap,
      myPlayer: {
        ...player,
        reserveTroops: 800,
        resources: { food: 5000, wood: 5000, iron: 5000, stone: 5000, gold: 1000 },
      },
      mySquads: snap.mySquads.map((s) =>
        s.id === sq1.id ? { ...s, status: "IDLE", troopsCount: 400, maxTroops: 1000, stamina: 100 } : s
      ),
    };

    const refillRes = guestSmartRefillSquad(prepared, sq1.id);
    expect(refillRes.ok).toBe(true);
    if (!refillRes.ok) return;

    const marchRes = guestDispatchMarch(refillRes.snapshot, {
      squadId: sq1.id,
      targetQ,
      targetR,
      enforceAdjacencyRule: false,
    });
    expect(marchRes.ok).toBe(true);
    if (!marchRes.ok) return;
    const dispatched = marchRes.snapshot.mySquads.find((s) => s.id === sq1.id)!;
    expect(dispatched.troopsCount).toBe(1000);
    expect(dispatched.status).toBe("MARCHING");
  });
});
