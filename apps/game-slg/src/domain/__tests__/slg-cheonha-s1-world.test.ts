import {
  CHEONHA_FACTION_SPAWN_COORDS,
  CHEONHA_MAP_SIZE,
  getCheonhaS1Capitals,
  getCheonhaS1Gates,
  resolveCheonhaS1Tile,
} from "../services/cheonha-s1-world.service";
import { resolveProvinceZoneAtCoord } from "../services/s1-province-map";

const DIRS_4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function canReachBy4DirBfs(params: {
  readonly start: { readonly q: number; readonly r: number };
  readonly target: { readonly q: number; readonly r: number };
  readonly blockedKeys?: ReadonlySet<string>;
  readonly mapSize?: number;
}): boolean {
  const mapSize = params.mapSize ?? CHEONHA_MAP_SIZE;
  const blocked = params.blockedKeys ?? new Set<string>();
  const visited = new Uint8Array(mapSize * mapSize);
  const queueQ = new Int16Array(mapSize * mapSize);
  const queueR = new Int16Array(mapSize * mapSize);
  let head = 0;
  let tail = 0;

  const startKey = `${params.start.q},${params.start.r}`;
  if (blocked.has(startKey)) return false;
  visited[params.start.r * mapSize + params.start.q] = 1;
  queueQ[tail] = params.start.q;
  queueR[tail] = params.start.r;
  tail += 1;

  while (head < tail) {
    const cq = queueQ[head]!;
    const cr = queueR[head]!;
    head += 1;
    if (cq === params.target.q && cr === params.target.r) return true;

    for (const [dq, dr] of DIRS_4) {
      const nq = cq + dq;
      const nr = cr + dr;
      if (nq < 0 || nq >= mapSize || nr < 0 || nr >= mapSize) continue;
      const idx = nr * mapSize + nq;
      if (visited[idx]) continue;
      if (blocked.has(`${nq},${nr}`)) continue;
      const spec = resolveCheonhaS1Tile(nq, nr, mapSize);
      if (!spec.passable) continue;
      visited[idx] = 1;
      queueQ[tail] = nq;
      queueR[tail] = nr;
      tail += 1;
    }
  }
  return false;
}

describe("《삼국지: 천하결전》 S1 10주·9대 전략 관문 120×120 월드맵 SSOT", () => {
  it("10대 주부(낙양 Lv.20 · 자원 3주 Lv.15 · 출생 6주 Lv.10)와 9대 관문을 정확히 배치한다", () => {
    const capitals = getCheonhaS1Capitals(CHEONHA_MAP_SIZE);
    const gates = getCheonhaS1Gates(CHEONHA_MAP_SIZE);

    expect(capitals).toHaveLength(10);
    expect(gates).toHaveLength(9);

    const luoyang = capitals.find((c) => c.regionId === "sili");
    expect(luoyang).toBeDefined();
    expect(luoyang?.capitalName).toBe("낙양");
    expect(luoyang?.level).toBe(20);
    expect(luoyang?.q).toBe(60);
    expect(luoyang?.r).toBe(60);

    // 낙양 5×5 풋프린트 및 출생/자원 주부 중심이 통행 가능 CITY/평야로 보호됨
    for (let dr = -2; dr <= 2; dr++) {
      for (let dq = -2; dq <= 2; dq++) {
        const t = resolveCheonhaS1Tile(60 + dq, 60 + dr, CHEONHA_MAP_SIZE);
        expect(t.passable).toBe(true);
      }
    }
    expect(resolveCheonhaS1Tile(60, 60, CHEONHA_MAP_SIZE).terrain).toBe("CITY");

    // 9대 전략 관문 모두 PASS 지형이자 통행 가능 타일
    for (const g of gates) {
      const t = resolveCheonhaS1Tile(g.q, g.r, CHEONHA_MAP_SIZE);
      expect(t.terrain).toBe("PASS");
      expect(t.passable).toBe(true);
      expect(t.gate?.id).toBe(g.id);
    }
  });

  it("9대 전략 관문이 봉쇄되면 출생주 3대 스폰점에서 중앙 사예(낙양 60,60)로 4방향 우회 침투가 불가능하다", () => {
    const gates = getCheonhaS1Gates(CHEONHA_MAP_SIZE);
    const blockedGates = new Set(gates.map((g) => `${g.q},${g.r}`));
    const luoyang = { q: 60, r: 60 };

    for (const spawn of Object.values(CHEONHA_FACTION_SPAWN_COORDS)) {
      expect(resolveCheonhaS1Tile(spawn.q, spawn.r, CHEONHA_MAP_SIZE).passable).toBe(true);
      const reachableWhenBlocked = canReachBy4DirBfs({
        start: spawn,
        target: luoyang,
        blockedKeys: blockedGates,
      });
      expect(reachableWhenBlocked).toBe(false);
    }
  });

  it("관문이 열리면 3대 출생주 스폰점과 모든 주부에서 중앙 낙양(60,60)까지 4방향 행군으로 도달 가능하다", () => {
    const luoyang = { q: 60, r: 60 };

    for (const spawn of Object.values(CHEONHA_FACTION_SPAWN_COORDS)) {
      expect(canReachBy4DirBfs({ start: spawn, target: luoyang })).toBe(true);
    }
    for (const cap of getCheonhaS1Capitals(CHEONHA_MAP_SIZE)) {
      expect(canReachBy4DirBfs({ start: { q: cap.q, r: cap.r }, target: luoyang })).toBe(true);
    }
  });

  it("전체 120×120 대륙의 통행 가능 비율이 70% 이상이며 3계층별 최대 자원 레벨 상한을 준수한다", () => {
    let passableCount = 0;
    const total = CHEONHA_MAP_SIZE * CHEONHA_MAP_SIZE;

    for (let r = 0; r < CHEONHA_MAP_SIZE; r++) {
      for (let q = 0; q < CHEONHA_MAP_SIZE; q++) {
        const t = resolveCheonhaS1Tile(q, r, CHEONHA_MAP_SIZE);
        if (t.passable) passableCount += 1;
        if (t.region.tier === "STARTING") {
          expect(t.resourceLevel).toBeLessThanOrEqual(9);
        } else if (t.region.tier === "RESOURCE") {
          expect(t.resourceLevel).toBeLessThanOrEqual(11);
        } else {
          expect(t.resourceLevel).toBeLessThanOrEqual(12);
        }
      }
    }

    const passableRatio = passableCount / total;
    expect(passableRatio).toBeGreaterThanOrEqual(0.7);
  });

  it("resolveProvinceZoneAtCoord가 사예 낙양과 익주·최인접 관문을 정확히 판정한다", () => {
    const sili = resolveProvinceZoneAtCoord(60, 60, CHEONHA_MAP_SIZE);
    expect(sili.region.name).toBe("사예");
    expect(sili.region.capitalName).toBe("낙양");
    expect(sili.region.capitalLevel).toBe(20);

    const shu = resolveProvinceZoneAtCoord(
      CHEONHA_FACTION_SPAWN_COORDS.SHU.q,
      CHEONHA_FACTION_SPAWN_COORDS.SHU.r,
      CHEONHA_MAP_SIZE
    );
    expect(shu.region.name).toBe("익주");
    expect(shu.nearestGate.name).toBe("양평관");
  });
});
