import type { TerrainType } from "@/domain/entities/game-models";

/**
 * K-RPG / 모던 판타지 하이브리드 타일 텍스처 로더
 * - 1순위: public/assets/tiles/tiles-3x3.jpg (3x3 9종 타일 시트) 자동 9등분 슬라이스 적용
 * - 2순위: public/assets/tiles/{TERRAIN}.jpg 개별 파일
 * - 폴백: 깔끔한 모던 판타지 그라데이션 텍스처
 */
export interface TileSpriteAtlas {
  readonly terrainSprites: Record<TerrainType, HTMLCanvasElement | HTMLImageElement>;
}

const DIM = 128;

const SHEET_ORDER: ReadonlyArray<TerrainType> = [
  "PLAIN",
  "FARM",
  "FOREST",
  "IRON",
  "QUARRY",
  "MOUNTAIN",
  "RIVER",
  "PASS",
  "CITY",
];

function makeCanvas(w = DIM, h = DIM): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D context unavailable");
  return { canvas, ctx };
}

function buildFallbackTile(terrain: TerrainType): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas();
  const palettes: Record<TerrainType, [string, string]> = {
    PLAIN: ["#2D4030", "#1E2B21"],
    FARM: ["#4D5B27", "#323D19"],
    FOREST: ["#1D4433", "#122C21"],
    IRON: ["#293B4E", "#1A2633"],
    QUARRY: ["#4B4742", "#2F2C29"],
    MOUNTAIN: ["#26313E", "#141A22"],
    RIVER: ["#135173", "#0B324A"],
    PASS: ["#57432B", "#36291A"],
    CITY: ["#5A3F1E", "#33220F"],
  };
  const [c1, c2] = palettes[terrain];
  const grad = ctx.createRadialGradient(DIM * 0.42, DIM * 0.36, 10, DIM * 0.5, DIM * 0.5, DIM * 0.72);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, DIM, DIM);
  return canvas;
}

function sliceSheetIntoCanvas(img: HTMLImageElement, index: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(DIM, DIM);
  const col = index % 3;
  const row = Math.floor(index / 3);
  const cellW = img.naturalWidth / 3;
  const cellH = img.naturalHeight / 3;
  // 시트 경계선(3% 여백)을 안쪽으로 살짝 크롭해 이음새 없는 깨끗한 타일 추출
  const padX = cellW * 0.03;
  const padY = cellH * 0.03;
  ctx.drawImage(
    img,
    col * cellW + padX,
    row * cellH + padY,
    cellW - padX * 2,
    cellH - padY * 2,
    0,
    0,
    DIM,
    DIM
  );
  return canvas;
}

let cachedAtlas: TileSpriteAtlas | null = null;

export function getTileSpriteAtlas(onExternalAssetLoaded?: () => void): TileSpriteAtlas {
  if (cachedAtlas) return cachedAtlas;

  const terrainSprites: Record<TerrainType, HTMLCanvasElement | HTMLImageElement> = {
    PLAIN: buildFallbackTile("PLAIN"),
    FARM: buildFallbackTile("FARM"),
    FOREST: buildFallbackTile("FOREST"),
    IRON: buildFallbackTile("IRON"),
    QUARRY: buildFallbackTile("QUARRY"),
    MOUNTAIN: buildFallbackTile("MOUNTAIN"),
    RIVER: buildFallbackTile("RIVER"),
    PASS: buildFallbackTile("PASS"),
    CITY: buildFallbackTile("CITY"),
  };

  cachedAtlas = { terrainSprites };

  // 3x3 K-RPG 통합 지형 시트 자동 9등분 로드 (?v=2 캐시 버스팅)
  const sheetImg = new Image();
  sheetImg.onload = () => {
    if (!cachedAtlas) return;
    SHEET_ORDER.forEach((terrain, idx) => {
      cachedAtlas!.terrainSprites[terrain] = sliceSheetIntoCanvas(sheetImg, idx);
    });
    onExternalAssetLoaded?.();
  };
  sheetImg.src = "/assets/tiles/tiles-3x3.jpg?v=2";

  return cachedAtlas;
}
