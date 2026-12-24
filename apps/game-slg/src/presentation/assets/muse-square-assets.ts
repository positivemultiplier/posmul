/**
 * Muse 제작 사각 다이아몬드 기본 에셋 29종 통합 카탈로그 (SSOT)
 * - 경로: /assets/muse-square/*.png (PR #20 .png.b64 디코딩 산출물)
 * - 지형 단품: 512×256 (2:1 다이아몬드 투명 PNG)
 * - 프롭 단품: 512×512 (투명 PNG, 접지점 앵커: 가로 0.5 / 세로 0.825)
 */

export const MUSE_PROP_ANCHOR_X = 0.5;
export const MUSE_PROP_ANCHOR_Y = 0.825;

export const MUSE_SQUARE_ASSETS = {
  // 1. 지형 타일 7종 (512×256, 2:1 다이아몬드 / 산맥·숲 512×512 입체 프롭)
  terrainGrassRoad: "/assets/muse-square/terrain-grass-road.png",
  terrainRoadStraight: "/assets/muse-square/terrain-road-straight.png",
  terrainForest: "/assets/muse-square/terrain-forest.png?v=2",
  terrainMountain: "/assets/muse-square/terrain-mountain.png?v=2",
  terrainRiver: "/assets/muse-square/terrain-river.png",
  terrainDesert: "/assets/muse-square/terrain-desert.png",
  terrainSnow: "/assets/muse-square/terrain-snow.png",

  // 2. 성채 · 주성 · 막사 · 방어물 (512×512, 앵커 y=0.825)
  mainCastle: "/assets/muse-square/main-castle.png?v=2",
  relocationPlot2x2: "/assets/muse-square/relocation-plot-2x2.png",
  chokepointFortress2x2: "/assets/muse-square/chokepoint-fortress-2x2.png",
  cityLuoyang: "/assets/cities/city-luoyang-imperial.png",
  cityBuff: "/assets/cities/city-buff-fortress.png",
  cityStandard: "/assets/cities/city-standard-fortress.png",
  castle: "/assets/muse-square/castle.png",
  gate: "/assets/muse-square/gate.png",
  wall: "/assets/muse-square/wall.png",
  beacon: "/assets/muse-square/beacon.png",
  campTile: "/assets/muse-square/camp-tile.png",
  campConstruction: "/assets/muse-square/camp-construction.png",
  campDestroyed: "/assets/muse-square/camp-destroyed.png",

  // 3. 자원지 · 촌락 · 수상 거점 (512×512, 앵커 y=0.825)
  village: "/assets/muse-square/village.png",
  farm: "/assets/muse-square/farm.png?v=2",
  resourceWood: "/assets/muse-square/resource-wood.png?v=2",
  resourceIron: "/assets/muse-square/resource-iron.png?v=2",
  resourceStone: "/assets/muse-square/resource-stone.png",
  bridge: "/assets/muse-square/bridge.png",
  port: "/assets/muse-square/port.png",

  // 4. 공성병기 · 병종 · 운송 · 정찰 유닛 8종 (512×512, 앵커 y=0.825)
  ram: "/assets/muse-square/ram.png",
  catapult: "/assets/muse-square/catapult.png",
  cavalry: "/assets/muse-square/cavalry.png",
  infantry: "/assets/muse-square/infantry.png",
  archer: "/assets/muse-square/archer.png",
  engineer: "/assets/muse-square/engineer.png",
  convoy: "/assets/muse-square/convoy.png",
  scout: "/assets/muse-square/scout.png",
} as const;

export type MuseSquareAssetKey = keyof typeof MUSE_SQUARE_ASSETS;
