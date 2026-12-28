/**
 * PosMul SLG 사각 다이아몬드(1:1 월드 타일 / 2:1 등각 투영) 통합 에셋 카탈로그 (SSOT)
 * - 저상형 성채·주성·관문·막사·망루 9종 + 3티어 자원지 12종: /assets/hybrid-25d/*.png (v1.6.1, 512×512 1:1 정규화, 486px 풋프린트)
 * - 지형 단품: 512×256 (2:1 다이아몬드 투명 PNG)
 * - 일반 프롭 단품: 512×512 (투명 PNG, 기본 접지점 앵커: 가로 0.5 / 세로 0.825)
 */

export const MUSE_PROP_ANCHOR_X = 0.5;
export const MUSE_PROP_ANCHOR_Y = 0.825;

/** 512×512 정규화 저상형 스프라이트 내부 486px 아트워크를 타일 경계(100%)에 정확히 밀착시키는 1:1 배율 (≈ 1.0535) */
export const LOW_PROFILE_FILL_RATIO = 512 / 486;

/** v1.6.2 실측 픽셀 기반 저상형 스프라이트 남쪽 꼭짓점 접지 앵커 Y */
export const LOW_PROFILE_ANCHOR_Y = {
  imperialCapital: 0.855,
  gate: 0.854,
  mainCastle: 0.869,
  city: 0.867,
  fort: 0.869,
  keypointFort: 0.867,
  arrowTower: 0.879,
  resource: 0.835,
} as const;

export const MUSE_SQUARE_ASSETS = {
  // 1. 지형 타일 7종 (512×256, 2:1 다이아몬드 / 산맥·숲 512×512 입체 프롭)
  terrainGrassRoad: "/assets/muse-square/terrain-grass-road.png",
  terrainRoadStraight: "/assets/muse-square/terrain-road-straight.png",
  terrainForest: "/assets/muse-square/terrain-forest.png?v=2",
  terrainMountain: "/assets/muse-square/terrain-mountain.png?v=2.3.0",
  terrainRiver: "/assets/muse-square/terrain-river.png",
  terrainDesert: "/assets/muse-square/terrain-desert.png",
  terrainSnow: "/assets/muse-square/terrain-snow.png",

  // 2. 저상형 성채 · 주성 · 관문 · 막사 · 망루 (v2.3.0 AAA 리마스터 + 2:1 다이아몬드 정밀 보정 완료)
  mainCastle: "/assets/hybrid-25d/main-castle.png?v=2.1.0",
  mainCastleElite: "/assets/hybrid-25d/main-castle-lv3.png?v=2.3.0",
  relocationPlot2x2: "/assets/muse-square/relocation-plot-2x2.png?v=2.4.0",
  chokepointFortress2x2: "/assets/hybrid-25d/keypoint-fort.png?v=2.4.0",
  cityLuoyang: "/assets/hybrid-25d/imperial-capital.png?v=2.1.0",
  cityBuff: "/assets/hybrid-25d/buff-fortress.png?v=2.4.0",
  cityStandard: "/assets/hybrid-25d/regional-fortress.png?v=2.1.0",
  castle: "/assets/hybrid-25d/regional-fortress.png?v=2.1.0",
  gate: "/assets/hybrid-25d/season-gate.png?v=2.2.0",
  wall: "/assets/muse-square/wall.png?v=2.7.0",
  beacon: "/assets/hybrid-25d/arrow-tower.png?v=2.2.0",
  campTile: "/assets/hybrid-25d/player-fort.png?v=2.2.0",
  campConstruction: "/assets/muse-square/camp-construction.png?v=2.7.0",
  campDestroyed: "/assets/muse-square/camp-destroyed.png?v=2.7.0",

  // 3. AAA 3티어 경량 오픈에어 자원지 (v2.6.0, T1 Lv.1~3 · T2 Lv.4~6 · T3 Lv.7~10 단계별 외형 + 영지 색상 투과) · 촌락 · 수상 거점
  grainT1: "/assets/hybrid-25d/grain-t1.png?v=2.6.0",
  grainT2: "/assets/hybrid-25d/grain-t2.png?v=2.5.0",
  grainT3: "/assets/hybrid-25d/grain-t3.png?v=2.6.0",
  timberT1: "/assets/hybrid-25d/timber-t1.png?v=2.6.0",
  timberT2: "/assets/hybrid-25d/timber-t2.png?v=2.5.0",
  timberT3: "/assets/hybrid-25d/timber-t3.png?v=2.6.0",
  ironT1: "/assets/hybrid-25d/iron-t1.png?v=2.6.0",
  ironT2: "/assets/hybrid-25d/iron-t2.png?v=2.5.0",
  ironT3: "/assets/hybrid-25d/iron-t3.png?v=2.6.0",
  stoneT1: "/assets/hybrid-25d/stone-t1.png?v=2.6.0",
  stoneT2: "/assets/hybrid-25d/stone-t2.png?v=2.5.0",
  stoneT3: "/assets/hybrid-25d/stone-t3.png?v=2.6.0",
  village: "/assets/muse-square/village.png?v=2.4.0",
  farm: "/assets/hybrid-25d/grain-t2.png?v=2.5.0",
  resourceWood: "/assets/hybrid-25d/timber-t2.png?v=2.5.0",
  resourceIron: "/assets/hybrid-25d/iron-t2.png?v=2.5.0",
  resourceStone: "/assets/hybrid-25d/stone-t2.png?v=2.5.0",
  bridge: "/assets/muse-square/bridge.png?v=2.4.0",
  port: "/assets/muse-square/port.png?v=2.4.0",

  // 4. 공성병기 · 병종 · 운송 · 정찰 유닛 8종 (v2.7.0 100% AAA 리마스터 완료, 512×512, 앵커 y=0.825)
  ram: "/assets/muse-square/ram.png?v=2.2.0",
  catapult: "/assets/muse-square/catapult.png?v=2.2.0",
  cavalry: "/assets/muse-square/cavalry.png?v=2.0.0",
  infantry: "/assets/muse-square/infantry.png?v=2.0.0",
  archer: "/assets/muse-square/archer.png?v=2.2.0",
  engineer: "/assets/muse-square/engineer.png?v=2.7.0",
  convoy: "/assets/muse-square/convoy.png?v=2.7.0",
  scout: "/assets/muse-square/scout.png?v=2.7.0",
} as const;

export type MuseSquareAssetKey = keyof typeof MUSE_SQUARE_ASSETS;
