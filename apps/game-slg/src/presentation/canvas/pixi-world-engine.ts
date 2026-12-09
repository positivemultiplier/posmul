import * as PIXI from "pixi.js";
import type {
  CityEntity,
  HexTileEntity,
  PlayerEntity,
  TerrainType,
} from "@/domain/entities/game-models";
import { HEX_DIRECTIONS, HexCoord } from "@/domain/value-objects/hex-coord";
import {
  getTerritoryStyle,
  resolveTileRelation,
  TERRAIN_GROUND_TINTS,
} from "./territory-palette";

export interface WorldCameraState {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export interface PixiWorldUpdateParams {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly myPlayerId: string | null;
  readonly showSupplyRange: boolean;
}

const ISO_Y = 0.86;
const HEX_SIZE = 34;

const IMPERIAL_ROADS: ReadonlyArray<readonly [[number, number], [number, number]]> = [
  [[20, 20], [25, 24]],
  [[20, 20], [18, 10]],
  [[18, 10], [27, 10]],
  [[20, 20], [12, 16]],
  [[12, 16], [9, 18]],
  [[25, 24], [31, 30]],
];

const DIR_TO_EDGE: ReadonlyArray<readonly [number, number]> = [
  [5, 0],
  [4, 5],
  [3, 4],
  [2, 3],
  [1, 2],
  [0, 1],
];

const PROP_URLS: Readonly<Record<Exclude<TerrainType, "PLAIN">, string>> = {
  FARM: "/assets/map/props/FARM.png?v=1",
  FOREST: "/assets/map/props/FOREST.png?v=1",
  IRON: "/assets/map/props/IRON.png?v=1",
  QUARRY: "/assets/map/props/QUARRY.png?v=1",
  MOUNTAIN: "/assets/map/props/MOUNTAIN.png?v=1",
  RIVER: "/assets/map/props/RIVER.png?v=1",
  PASS: "/assets/map/props/PASS.png?v=1",
  CITY: "/assets/map/props/CITY_V2.png?v=2",
};

type FieldStructureKey = "FORT" | "WATCHTOWER" | "BARRICADE";

const FORTIFICATION_URLS: Readonly<Record<FieldStructureKey, string>> = {
  FORT: "/assets/map/props/FORT_V2.png?v=2",
  WATCHTOWER: "/assets/map/props/WATCHTOWER.png?v=1",
  BARRICADE: "/assets/map/props/BARRICADE.png?v=1",
};

/** 고레벨 자원지(Lv.7~10) 전용 3D 대형 스프라이트 오버라이드 */
const HIGH_TIER_PROP_URLS: Partial<Record<Exclude<TerrainType, "PLAIN">, string>> = {
  FARM: "/assets/map/props/FARM_T3.png?v=2",
  IRON: "/assets/map/props/IRON_T3.png?v=2",
};

function getHexVertices(cx: number, cy: number, radius: number): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
  }
  return pts;
}

/**
 * PixiJS v8 WebGL 가속 4-Layer 중원 월드맵 엔진
 * - Layer 1 (Ground): Seamless 연속 저채도 올리브 초원 TilingSprite + 초미세 육각 가이드선
 * - Layer 2 (Props): 평야 66% 여백 유지 + 알파 페더링 투명 PNG 지형/자원 오브젝트 (변주·연결 블렌딩)
 * - Layer 3 (Territory): 중원 군사 도로망 + 병합된 외곽 세력 국경선(내부 격자 제거) + 공급 범위
 * - Layer 4 (Structures): Tier별 멀티타일 스케일 성채 & 군왕전 레벨별 진화 본성
 */
export class PixiWorldEngine {
  private app: PIXI.Application | null = null;
  private worldContainer: PIXI.Container | null = null;
  private layerGround: PIXI.Container | null = null;
  private gridGraphics: PIXI.Graphics | null = null;
  private layerRivers: PIXI.Graphics | null = null;
  private layerProps: PIXI.Container | null = null;
  private layerTerritory: PIXI.Graphics | null = null;
  private layerStructures: PIXI.Container | null = null;
  private layerAtmosphere: PIXI.Container | null = null;
  private groundTexture: PIXI.Texture | null = null;
  private propTextures: Partial<Record<Exclude<TerrainType, "PLAIN">, PIXI.Texture>> = {};
  private highTierPropTextures: Partial<Record<Exclude<TerrainType, "PLAIN">, PIXI.Texture>> = {};
  private structureTextures: Partial<Record<FieldStructureKey, PIXI.Texture>> = {};
  private destroyed = false;
  private initialized = false;

  async init(host: HTMLElement): Promise<void> {
    const app = new PIXI.Application();
    await app.init({
      resizeTo: host,
      backgroundColor: 0x162019,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      preference: "webgl",
    });

    if (this.destroyed) {
      app.destroy(true, { children: true });
      return;
    }

    host.innerHTML = "";
    const canvas = app.canvas;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    host.appendChild(canvas);

    this.app = app;

    const [groundTex, propEntries, highTierEntries, fortEntries] = await Promise.all([
      PIXI.Assets.load<PIXI.Texture>("/assets/map/ground-seamless.jpg?v=1").catch(() => null),
      Promise.all(
        (Object.entries(PROP_URLS) as Array<[Exclude<TerrainType, "PLAIN">, string]>).map(
          async ([key, url]) => {
            const tex = await PIXI.Assets.load<PIXI.Texture>(url).catch(() => null);
            return [key, tex] as const;
          }
        )
      ),
      Promise.all(
        (Object.entries(HIGH_TIER_PROP_URLS) as Array<[Exclude<TerrainType, "PLAIN">, string]>).map(
          async ([key, url]) => {
            if (!url) return [key, null] as const;
            const tex = await PIXI.Assets.load<PIXI.Texture>(url).catch(() => null);
            return [key, tex] as const;
          }
        )
      ),
      Promise.all(
        (Object.entries(FORTIFICATION_URLS) as Array<[FieldStructureKey, string]>).map(
          async ([key, url]) => {
            const tex = await PIXI.Assets.load<PIXI.Texture>(url).catch(() => null);
            return [key, tex] as const;
          }
        )
      ),
    ]);

    if (this.destroyed) {
      app.destroy(true, { children: true });
      return;
    }

    this.groundTexture = groundTex;
    for (const [k, tex] of propEntries) {
      if (tex) this.propTextures[k] = tex;
    }
    for (const [k, tex] of highTierEntries) {
      if (tex) this.highTierPropTextures[k] = tex;
    }
    for (const [k, tex] of fortEntries) {
      if (tex) this.structureTextures[k] = tex;
    }

    const world = new PIXI.Container();
    const layerGround = new PIXI.Container();
    const layerRivers = new PIXI.Graphics();
    const layerProps = new PIXI.Container();
    const layerTerritory = new PIXI.Graphics();
    const layerStructures = new PIXI.Container();
    const layerAtmosphere = new PIXI.Container();

    // 살아 숨 쉬는 월드맵 대기 연출: 은은하게 흘러가는 60fps 구름 그림자 패치
    const cloudShadows: PIXI.Graphics[] = [];
    for (let i = 0; i < 14; i++) {
      const g = new PIXI.Graphics();
      const rx = 140 + (i % 4) * 55;
      const ry = 70 + (i % 3) * 30;
      g.ellipse(0, 0, rx, ry).fill({ color: 0x0b1218, alpha: 0.11 });
      g.ellipse(rx * 0.35, -ry * 0.25, rx * 0.65, ry * 0.65).fill({ color: 0x0b1218, alpha: 0.08 });
      g.x = ((i * 430) % 3400) - 300;
      g.y = ((i * 290) % 2400) - 100;
      layerAtmosphere.addChild(g);
      cloudShadows.push(g);
    }
    app.ticker.add((ticker) => {
      const dt = ticker.deltaTime;
      for (let i = 0; i < cloudShadows.length; i++) {
        const c = cloudShadows[i]!;
        c.x += (0.28 + (i % 3) * 0.1) * dt;
        c.y += 0.08 * dt;
        if (c.x > 3300) c.x = -350;
        if (c.y > 2500) c.y = -150;
      }
    });

    if (this.groundTexture) {
      const tiling = new PIXI.TilingSprite({
        texture: this.groundTexture,
        width: 5600,
        height: 4600,
      });
      tiling.x = -800;
      tiling.y = -600;
      tiling.tileScale.set(1.15, 1.15);
      layerGround.addChild(tiling);
    }

    // 다중 옥타브 대지 명암 패치 (초원 타일링 반복 무늬 완전 은폐 + 자연 구릉 햇살/그림자)
    const macroNoise = new PIXI.Graphics();
    for (let i = 0; i < 42; i++) {
      const nx = ((i * 521 + 190) % 3600) - 200;
      const ny = ((i * 389 + 140) % 2800) - 100;
      const rx = 180 + (i % 5) * 85;
      const ry = 130 + ((i * 3) % 4) * 65;
      const tone = i % 3 === 0 ? 0x1c2b1e : i % 3 === 1 ? 0x5d6d42 : 0x3b492c;
      macroNoise.ellipse(nx, ny, rx, ry).fill({ color: tone, alpha: 0.16 });
    }
    layerGround.addChild(macroNoise);

    const gridGraphics = new PIXI.Graphics();
    layerGround.addChild(gridGraphics);

    world.addChild(layerGround, layerRivers, layerProps, layerTerritory, layerStructures, layerAtmosphere);
    app.stage.addChild(world);

    this.worldContainer = world;
    this.layerGround = layerGround;
    this.gridGraphics = gridGraphics;
    this.layerRivers = layerRivers;
    this.layerProps = layerProps;
    this.layerTerritory = layerTerritory;
    this.layerStructures = layerStructures;
    this.layerAtmosphere = layerAtmosphere;
    this.initialized = true;
  }

  isReady(): boolean {
    return this.initialized && !this.destroyed;
  }

  rebuildWorld(params: PixiWorldUpdateParams): void {
    if (!this.isReady() || !this.gridGraphics || !this.layerProps || !this.layerTerritory || !this.layerStructures) {
      return;
    }

    const { tiles, cities, players, myPlayerId, showSupplyRange } = params;
    const citiesById = new Map(cities.map((c) => [c.id, c]));
    const playersById = new Map(players.map((p) => [p.id, p]));
    const myPlayer = myPlayerId ? playersById.get(myPlayerId) ?? null : null;

    const ownerGroupByCoord = new Map<string, string>();
    const friendlyKeys = new Set<string>();
    const myAllianceId = myPlayer?.allianceId ?? null;
    for (const t of tiles) {
      if (t.ownerPlayerId) {
        const owner = playersById.get(t.ownerPlayerId);
        const rel = resolveTileRelation({
          ownerPlayerId: t.ownerPlayerId,
          ownerAllianceId: t.ownerAllianceId ?? owner?.allianceId,
          ownerFactionType: owner?.factionType,
          myPlayerId,
          myAllianceId,
        });
        // 내 영토(SELF)는 동맹 영토(ALLY)와도 외곽 경계가 구분되도록 별도 그룹 키 부여
        const groupKey =
          rel === "SELF"
            ? "SELF"
            : rel === "ALLY"
              ? `ALLY:${t.ownerAllianceId ?? myAllianceId ?? ""}`
              : `${rel}:${t.ownerAllianceId ?? t.ownerPlayerId}`;
        ownerGroupByCoord.set(`${t.q},${t.r}`, groupKey);
        if (rel === "SELF" || rel === "ALLY") friendlyKeys.add(`${t.q},${t.r}`);
      }
    }

    // 1. 지형별 은은한 바닥 틴트 + 또렷한 육각 전술 가이드선 (지형 구분력 + 타일 경계 시인성 향상)
    this.gridGraphics.clear();
    for (const tile of tiles) {
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      const verts = getHexVertices(x, y, HEX_SIZE);
      const flat = verts.flatMap((v) => [v.x, v.y]);
      const terrainTint = TERRAIN_GROUND_TINTS[tile.terrain];
      if (terrainTint && !tile.ownerPlayerId) {
        this.gridGraphics.poly(flat, true).fill({ color: terrainTint.color, alpha: terrainTint.alpha });
      }
      this.gridGraphics.poly(flat, true);
    }
    this.gridGraphics.stroke({ width: 0.95, color: 0xefe2c2, alpha: 0.16 });

    // 1.5 연속 강물 리본 (인접 RIVER/PASS 타일을 모래 강둑 + 청록 강줄기 + 물결로 하나로 매끄럽게 연결!)
    if (this.layerRivers) {
      const rg = this.layerRivers;
      rg.clear();
      const waterCoords = new Set<string>();
      for (const t of tiles) {
        if (t.terrain === "RIVER" || t.terrain === "PASS") {
          waterCoords.add(`${t.q},${t.r}`);
        }
      }
      const drawRiverLayer = (width: number, color: number, alpha: number) => {
        for (const t of tiles) {
          if (t.terrain !== "RIVER" && t.terrain !== "PASS") continue;
          const p1 = new HexCoord(t.q, t.r).toPixel(HEX_SIZE);
          rg.circle(p1.x, p1.y, width * 0.5).fill({ color, alpha });
          for (const d of HEX_DIRECTIONS) {
            const nq = t.q + d.dq;
            const nr = t.r + d.dr;
            if (waterCoords.has(`${nq},${nr}`) && (nq > t.q || (nq === t.q && nr > t.r))) {
              const p2 = new HexCoord(nq, nr).toPixel(HEX_SIZE);
              rg.moveTo(p1.x, p1.y).lineTo(p2.x, p2.y).stroke({ width, color, alpha, cap: "round" });
            }
          }
        }
      };
      drawRiverLayer(50, 0x7d7453, 0.52); // 자연스러운 모래 강둑
      drawRiverLayer(38, 0x1e5c78, 0.94); // 깊은 청록 강물
      drawRiverLayer(22, 0x2f88a8, 0.72); // 맑은 중앙 수류
      drawRiverLayer(8, 0x99e0f5, 0.32); // 은빛 물결 하이라이트
    }

    // 2. Pass 2: 알파 페더링 투명 PNG 오브젝트 (PLAIN·RIVER는 연속 대지/리본으로 매끄럽게 처리!)
    this.layerProps.removeChildren().forEach((c) => c.destroy());
    const sortedTiles = [...tiles].sort((a, b) => a.r - b.r || a.q - b.q);

    for (const tile of sortedTiles) {
      if (tile.terrain === "PLAIN" || tile.terrain === "CITY" || tile.terrain === "RIVER") continue;
      const isHighTier = tile.resourceLevel >= 7;
      const tex =
        (isHighTier ? this.highTierPropTextures[tile.terrain] : undefined) ??
        this.propTextures[tile.terrain];
      if (!tex) continue;

      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      const sprite = new PIXI.Sprite(tex);
      sprite.anchor.set(0.5, 0.54);
      sprite.x = x;
      sprite.y = y;

      const hash = Math.abs(tile.q * 31 + tile.r * 17);
      const flipX = hash % 2 === 0 ? 1 : -1;
      const jitter = 0.96 + (hash % 9) * 0.01;

      // 토지 레벨(Lv.1~10)에 비례해 시각적 크기가 확실히 커지는 성장 곡선!
      const lv = Math.max(1, Math.min(10, tile.resourceLevel || 1));
      const levelScaleMult = 0.74 + (lv - 1) * 0.068; // Lv.1: 0.74x → Lv.5: 1.01x → Lv.10: 1.35x

      let baseDiameter = HEX_SIZE * 1.85 * levelScaleMult;
      if (tile.terrain === "MOUNTAIN") {
        baseDiameter = HEX_SIZE * 2.55;
        sprite.y = y - 6;
      } else if (tile.terrain === "PASS") {
        baseDiameter = HEX_SIZE * 2.18;
      } else if (tile.terrain === "FOREST") {
        baseDiameter = HEX_SIZE * 2.02 * levelScaleMult;
      }

      // 고레벨 자원지(Lv.7+) 입체 바닥 그림자 + 은은한 황금 햇살 강조
      if (
        isHighTier &&
        (tile.terrain === "FARM" ||
          tile.terrain === "FOREST" ||
          tile.terrain === "IRON" ||
          tile.terrain === "QUARRY")
      ) {
        const shadow = new PIXI.Graphics();
        shadow
          .ellipse(x + 3, y + 6, baseDiameter * 0.36, baseDiameter * 0.22)
          .fill({ color: 0x090d0a, alpha: 0.34 });
        this.layerProps.addChild(shadow);
        if (lv >= 8 && !this.highTierPropTextures[tile.terrain]) {
          sprite.tint = 0xfff3cc;
        }
      }

      const scale = (baseDiameter / tex.width) * jitter;
      sprite.scale.set(scale * flipX, scale);
      this.layerProps.addChild(sprite);
    }

    // 3. Pass 3: 중원 도로망 + 병합된 외곽 세력 경계선 + 공급 범위
    const tg = this.layerTerritory;
    tg.clear();

    for (const [[q1, r1], [q2, r2]] of IMPERIAL_ROADS) {
      const p1 = new HexCoord(q1, r1).toPixel(HEX_SIZE);
      const p2 = new HexCoord(q2, r2).toPixel(HEX_SIZE);
      tg.moveTo(p1.x, p1.y).lineTo(p2.x, p2.y);
    }
    tg.stroke({ width: 2.2, color: 0xdfc186, alpha: 0.22 });

    for (const tile of tiles) {
      const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
      const owner = tile.ownerPlayerId ? playersById.get(tile.ownerPlayerId) : null;

      if (owner) {
        const style = getTerritoryStyle({
          ownerPlayerId: tile.ownerPlayerId,
          ownerAllianceId: tile.ownerAllianceId ?? owner.allianceId,
          ownerFactionType: owner.factionType,
          ownerAiTier: owner.aiTier,
          myPlayerId,
          myAllianceId,
        });
        const verts = getHexVertices(x, y, HEX_SIZE - 0.6);
        const flat = verts.flatMap((v) => [v.x, v.y]);

        if (tile.isRoad) {
          // 도로 타일: 관계색 바탕 + 황금 가도 테두리
          tg.poly(flat, true).fill({ color: style.roadFillNum, alpha: 0.28 });
          tg.poly(flat, true).stroke({ width: 1.8, color: 0xfde68a, alpha: 0.78 });
        } else {
          // 점령 바닥타일: 고대비 시맨틱 채움 + 은은한 내부 육각선
          tg.poly(flat, true).fill({ color: style.fillNum, alpha: style.fillAlpha });
          tg.poly(flat, true).stroke({ width: 1.0, color: style.borderNum, alpha: 0.34 });

          // 적군(상대 플레이어 / AI 군웅) 타일은 대각선 사선 패턴 추가로 색약/저대비 환경에서도 즉시 판별!
          if (style.hatch) {
            const r = HEX_SIZE * 0.44;
            tg.moveTo(x - r, y - r * 0.35)
              .lineTo(x + r * 0.35, y + r)
              .moveTo(x - r * 0.35, y - r)
              .lineTo(x + r, y + r * 0.35)
              .stroke({ width: 1.35, color: style.borderNum, alpha: 0.28 });
          }
        }

        // 병합된 외곽 세력 국경선 (어두운 외곽 아웃라인 + 선명한 네온 관계색 2중 스트로크!)
        const myGroup = ownerGroupByCoord.get(`${tile.q},${tile.r}`);
        for (let i = 0; i < 6; i++) {
          const d = HEX_DIRECTIONS[i];
          if (!d) continue;
          const nGroup = ownerGroupByCoord.get(`${tile.q + d.dq},${tile.r + d.dr}`);
          if (nGroup !== myGroup) {
            const edge = DIR_TO_EDGE[i];
            if (!edge) continue;
            const p1 = verts[edge[0]];
            const p2 = verts[edge[1]];
            if (p1 && p2) {
              tg.moveTo(p1.x, p1.y)
                .lineTo(p2.x, p2.y)
                .stroke({ width: 5.2, color: style.outerBorderNum, alpha: 0.75, cap: "round" });
              tg.moveTo(p1.x, p1.y)
                .lineTo(p2.x, p2.y)
                .stroke({ width: 2.9, color: style.borderNum, alpha: 0.98, cap: "round" });
            }
          }
        }
      } else if (
        showSupplyRange &&
        myPlayerId &&
        tile.terrain !== "MOUNTAIN" &&
        tile.terrain !== "RIVER" &&
        new HexCoord(tile.q, tile.r).neighbors().some((n) => friendlyKeys.has(n.key()))
      ) {
        // 인접 확장 가능(연지) 타일: 연한 하늘/에메랄드 가이드 테두리
        const verts = getHexVertices(x, y, HEX_SIZE - 2.4);
        tg.poly(verts.flatMap((v) => [v.x, v.y]), true).stroke({
          width: 1.5,
          color: 0x7dd3fc,
          alpha: 0.52,
        });
      }
    }

    // 4. Pass 4: Tier별 멀티타일 스케일 성채 & 군왕전 레벨 진화 본성
    this.layerStructures.removeChildren().forEach((c) => c.destroy());
    const cityTex = this.propTextures.CITY;

    if (cityTex) {
      for (const city of cities) {
        const { x, y } = new HexCoord(city.centerQ, city.centerR).toPixel(HEX_SIZE);
        const sprite = new PIXI.Sprite(cityTex);
        sprite.anchor.set(0.5, 0.58);
        sprite.x = x;
        sprite.y = y - 6;

        const mult = city.tier === 1 ? 2.15 : city.tier === 2 ? 1.68 : 1.38;
        const scale = (HEX_SIZE * 2 * mult) / cityTex.width;
        sprite.scale.set(scale);
        if (city.tier === 1) sprite.tint = 0xfff0b8;
        else if (city.tier === 2) sprite.tint = 0xd8f3ec;
        else sprite.tint = 0xdbe5f0;

        this.layerStructures.addChild(sprite);
      }

      for (const p of players) {
        if (citiesById.size > 0 && cities.some((c) => c.centerQ === p.homeQ && c.centerR === p.homeR)) {
          continue;
        }
        const { x, y } = new HexCoord(p.homeQ, p.homeR).toPixel(HEX_SIZE);
        const sprite = new PIXI.Sprite(cityTex);
        sprite.anchor.set(0.5, 0.56);
        sprite.x = x;
        sprite.y = y - 4;
        const hallLv = p.buildings.hall ?? 1;
        const mult = p.factionType === "AI" ? 1.32 : hallLv >= 6 ? 1.48 : hallLv >= 3 ? 1.24 : 1.04;
        const scale = (HEX_SIZE * 2 * mult) / cityTex.width;
        sprite.scale.set(scale);
        sprite.tint = p.factionType === "AI" ? 0xf5b4b4 : hallLv >= 6 ? 0xffe8a3 : 0xe8edf5;
        this.layerStructures.addChild(sprite);
      }

      // 유저가 건설한 야전 축성물 3종 (전진 막사 FORT / 화살탑 WATCHTOWER / 거마책 BARRICADE) 전용 스프라이트 시각화
      for (const tile of tiles) {
        if (tile.cityId) continue;
        const bt = tile.buildingType;
        if (bt !== "FORT" && bt !== "WATCHTOWER" && bt !== "BARRICADE") continue;
        const tex = this.structureTextures[bt] ?? this.propTextures.PASS ?? cityTex;
        const { x, y } = new HexCoord(tile.q, tile.r).toPixel(HEX_SIZE);
        const sprite = new PIXI.Sprite(tex);
        sprite.anchor.set(0.5, 0.58);
        sprite.x = x;
        sprite.y = y - (bt === "WATCHTOWER" ? 7 : 3);
        const diameter = bt === "FORT" ? HEX_SIZE * 2.05 : bt === "WATCHTOWER" ? HEX_SIZE * 1.95 : HEX_SIZE * 1.78;
        const scale = diameter / tex.width;
        sprite.scale.set(scale);
        this.layerStructures.addChild(sprite);
      }
    }
  }

  syncCamera(camera: WorldCameraState, width: number, height: number): void {
    if (!this.worldContainer) return;
    this.worldContainer.x = width / 2 + camera.x;
    this.worldContainer.y = height / 2 + camera.y;
    this.worldContainer.scale.set(camera.zoom, camera.zoom * ISO_Y);

    if (this.gridGraphics) {
      this.gridGraphics.alpha = camera.zoom < 0.65 ? 0.0 : Math.min(1, (camera.zoom - 0.65) * 2.2);
    }
    // 줌아웃 시에도 점령 바닥색과 경계선이 증발하지 않고 선명히 유지되도록 보정 (최소 0.88)
    if (this.layerTerritory) {
      this.layerTerritory.alpha = camera.zoom < 0.72 ? 0.88 : 1.0;
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.initialized = false;
    if (this.app) {
      this.app.destroy(true, { children: true });
      this.app = null;
    }
    this.worldContainer = null;
    this.layerGround = null;
    this.gridGraphics = null;
    this.layerProps = null;
    this.layerTerritory = null;
    this.layerStructures = null;
    this.layerAtmosphere = null;
  }
}
