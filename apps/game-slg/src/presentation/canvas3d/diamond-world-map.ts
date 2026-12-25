import { SEASON1_ACTIVE_BOUNDS } from "./continent-pathfinder";
import {
  CONTINENT_GRID_COUNT,
  CONTINENT_LANDMARKS,
  CONTINENT_WORLD_SIZE,
  isBridgeAtTile,
  sampleContinentHeight,
  type SeasonBiomeConfig,
} from "./heightmap-generator";
import { clamp } from "./math3d";

export interface DiamondMapFilters {
  readonly showCapitals: boolean;
  readonly showGates: boolean;
  readonly showBridges: boolean;
  readonly showAllianceColor: boolean;
  readonly showRoads: boolean;
}

const REGION_WATERMARKS: ReadonlyArray<{
  readonly name: string;
  readonly gx: number;
  readonly gz: number;
}> = [
  { name: "사예·낙양", gx: 512, gz: 512 },
  { name: "기주", gx: 528, gz: 489 },
  { name: "예주", gx: 528, gz: 534 },
  { name: "옹주", gx: 487, gz: 512 },
  { name: "유주", gx: 512, gz: 466 },
  { name: "청주", gx: 553, gz: 484 },
  { name: "서주", gx: 553, gz: 539 },
  { name: "양주", gx: 512, gz: 557 },
  { name: "익주", gx: 470, gz: 539 },
  { name: "량주", gx: 470, gz: 484 },
];

const ACTIVE_CLASHES: ReadonlyArray<{ readonly gx: number; readonly gz: number }> = [
  { gx: 520, gz: 500 }, // 맹진 (Lv.16)
  { gx: 523, gz: 521 }, // 호로관 (Lv.16)
  { gx: 497, gz: 512 }, // 동관 (Lv.16)
  { gx: 542, gz: 502 }, // 관도 (Lv.11)
];

function getZoneRgb(
  u: number,
  v: number,
  showAllianceColor: boolean
): [number, number, number] {
  if (!showAllianceColor) {
    return [92, 118, 72];
  }
  if (u < 0.44) {
    // 촉한 (서부) — 따뜻한 올리브/녹금색
    return v < 0.34 ? [82, 124, 78] : [132, 112, 58];
  }
  if (u > 0.56 && v < 0.66) {
    // 조위 (동북) — 깊은 자색/보라
    return [136, 76, 118];
  }
  if (u > 0.56) {
    // 손오 (동남) — 청람/황토금
    return [68, 108, 148];
  }
  // 중원 쟁탈지 (중앙) — 짙은 자주/와인색
  return v < 0.34 ? [116, 86, 142] : v > 0.72 ? [76, 102, 144] : [142, 74, 112];
}

/**
 * Renders the full 1,024x1,024 continent rotated 45 deg into a Cheonha-style
 * Diamond Strategic World Map with 3D mountain relief shading, alliance colors,
 * white regional borders, golden curved roads, region watermarks, and clash icons.
 */
export function renderDiamondWorldMap(
  canvas: HTMLCanvasElement,
  biome: SeasonBiomeConfig,
  cameraGx: number,
  cameraGz: number,
  filters: DiamondMapFilters
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(320, Math.floor(rect.width * dpr));
  const h = Math.max(240, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  // Dark atmospheric mountain-cloud backdrop (like 천하결전 Stage 6)
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
  bg.addColorStop(0, "#1c2b24");
  bg.addColorStop(0.55, "#15201c");
  bg.addColorStop(1, "#0d1214");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient cloud wisps outside the diamond
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const cx = w * (0.14 + (i % 3) * 0.36);
    const cy = h * (i < 3 ? 0.16 : 0.84);
    const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, h * 0.34);
    rg.addColorStop(0, "rgba(180, 198, 206, 0.13)");
    rg.addColorStop(1, "rgba(180, 198, 206, 0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  // Build 256x256 offscreen continent relief texture
  const texSize = 256;
  const off = document.createElement("canvas");
  off.width = texSize;
  off.height = texSize;
  const octx = off.getContext("2d");
  if (!octx) return;
  const img = octx.createImageData(texSize, texSize);
  const data = img.data;

  const stepWorld = CONTINENT_WORLD_SIZE / texSize;

  for (let py = 0; py < texSize; py++) {
    const v = (py + 0.5) / texSize;
    const gz = Math.floor(v * CONTINENT_GRID_COUNT);
    const wz = (v - 0.5) * CONTINENT_WORLD_SIZE;

    for (let px = 0; px < texSize; px++) {
      const u = (px + 0.5) / texSize;
      const gx = Math.floor(u * CONTINENT_GRID_COUNT);
      const wx = (u - 0.5) * CONTINENT_WORLD_SIZE;
      const idx = (py * texSize + px) * 4;

      const hC = sampleContinentHeight(wx, wz, biome);
      const hR = sampleContinentHeight(wx + stepWorld, wz, biome);
      const hD = sampleContinentHeight(wx, wz + stepWorld, biome);

      // Directional 3D relief shading (sun from top-left)
      const dx = (hR - hC) / stepWorld;
      const dz = (hD - hC) / stepWorld;
      const shade = clamp(0.92 - dx * 0.55 - dz * 0.55, 0.34, 1.38);

      const bridge = isBridgeAtTile(gx, gz, biome);
      if (bridge) {
        data[idx] = 242;
        data[idx + 1] = 204;
        data[idx + 2] = 112;
      } else if (hC < biome.waterLevel) {
        // River water
        data[idx] = 48;
        data[idx + 1] = 92;
        data[idx + 2] = 132;
      } else {
        const [zr, zg, zb] = getZoneRgb(u, v, filters.showAllianceColor);
        let r = zr * shade;
        let g = zg * shade;
        let b = zb * shade;

        // Emphasize 3D mountain ridges cleanly through alliance tint
        if (hC > 2.65) {
          const mFac = clamp((hC - 2.65) / 8.5, 0, 1);
          r = r * (1 - mFac * 0.42) + 46 * shade * mFac;
          g = g * (1 - mFac * 0.42) + 44 * shade * mFac;
          b = b * (1 - mFac * 0.42) + 42 * shade * mFac;
        }

        // Crisp white regional boundary lines along zone seams
        const onZoneBorder =
          Math.abs(u - 0.44) < 0.004 ||
          Math.abs(u - 0.56) < 0.004 ||
          (u > 0.56 && Math.abs(v - 0.66) < 0.004);
        if (onZoneBorder) {
          r = r * 0.35 + 235 * 0.65;
          g = g * 0.35 + 232 * 0.65;
          b = b * 0.35 + 220 * 0.65;
        }

        data[idx] = clamp(Math.round(r), 0, 255);
        data[idx + 1] = clamp(Math.round(g), 0, 255);
        data[idx + 2] = clamp(Math.round(b), 0, 255);
      }
      data[idx + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);

  // Draw 45-degree rotated Diamond Continent centered on canvas
  const side = Math.min(w * 0.62, h * 0.64);
  const cx = w * 0.5;
  const cy = h * 0.5;

  const tileToScreen = (gx: number, gz: number): [number, number] => {
    const lx = (gx / CONTINENT_GRID_COUNT - 0.5) * side;
    const ly = (gz / CONTINENT_GRID_COUNT - 0.5) * side;
    const cos45 = Math.SQRT1_2;
    return [cx + (lx - ly) * cos45, cy + (lx + ly) * cos45];
  };

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
  ctx.shadowBlur = 32 * dpr;
  ctx.drawImage(off, -side * 0.5, -side * 0.5, side, side);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(245, 222, 165, 0.45)";
  ctx.lineWidth = 2 * dpr;
  ctx.strokeRect(-side * 0.5, -side * 0.5, side, side);

  // Season 1 256x256 Active Battleground Highlight Border (384..639)
  const s1MinU = SEASON1_ACTIVE_BOUNDS.minGx / CONTINENT_GRID_COUNT - 0.5;
  const s1MinV = SEASON1_ACTIVE_BOUNDS.minGz / CONTINENT_GRID_COUNT - 0.5;
  const s1Span = (SEASON1_ACTIVE_BOUNDS.maxGx - SEASON1_ACTIVE_BOUNDS.minGx) / CONTINENT_GRID_COUNT;
  ctx.strokeStyle = "rgba(251, 191, 36, 0.92)";
  ctx.lineWidth = 2.4 * dpr;
  ctx.setLineDash([6 * dpr, 4 * dpr]);
  ctx.strokeRect(s1MinU * side, s1MinV * side, s1Span * side, s1Span * side);
  ctx.fillStyle = "rgba(251, 191, 36, 0.08)";
  ctx.fillRect(s1MinU * side, s1MinV * side, s1Span * side, s1Span * side);
  ctx.setLineDash([]);
  ctx.restore();

  // Season 1 Active Zone Tag
  const [s1TopX, s1TopY] = tileToScreen(SEASON1_ACTIVE_BOUNDS.minGx, SEASON1_ACTIVE_BOUNDS.minGz);
  ctx.save();
  ctx.font = `700 ${Math.round(10 * dpr)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(254, 243, 199, 0.92)";
  ctx.fillText("시즌 1 활성 전장 (256×256)", s1TopX, s1TopY - 8 * dpr);
  ctx.restore();

  // Golden curved strategic road lines connecting the 3 lanes
  if (filters.showRoads) {
    ctx.save();
    ctx.strokeStyle = "rgba(251, 214, 120, 0.72)";
    ctx.lineWidth = 1.6 * dpr;
    const drawRoute = (pts: Array<[number, number]>) => {
      ctx.beginPath();
      pts.forEach(([gx, gz], i) => {
        const [sx, sy] = tileToScreen(gx, gz);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    };
    drawRoute([[148, 512], [280, 220], [512, 174], [740, 215], [876, 468]]);
    drawRoute([[148, 512], [392, 504], [512, 512], [632, 518], [876, 468]]);
    drawRoute([[148, 512], [318, 834], [512, 842], [716, 838], [856, 792]]);
    ctx.restore();
  }

  // Large Korean Region Watermarks (like 남군 / 형양 / 영릉 in 천하결전)
  ctx.save();
  ctx.font = `800 ${Math.round(14 * dpr)}px serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const r of REGION_WATERMARKS) {
    const [sx, sy] = tileToScreen(r.gx, r.gz);
    ctx.fillStyle = "rgba(12, 12, 14, 0.65)";
    ctx.fillText(r.name, sx + 1.5 * dpr, sy + 1.5 * dpr);
    ctx.fillStyle = "rgba(245, 236, 214, 0.78)";
    ctx.fillText(r.name, sx, sy);
  }
  ctx.restore();

  // Landmarks (Capitals / Gates / Bridges)
  for (const lm of CONTINENT_LANDMARKS) {
    if (lm.kind === "CAPITAL" && !filters.showCapitals) continue;
    if (lm.kind === "FORTRESS" && !filters.showGates) continue;
    if (lm.kind === "BRIDGE" && !filters.showBridges) continue;

    const [sx, sy] = tileToScreen(lm.gx, lm.gz);
    const r = (lm.kind === "CAPITAL" ? 6.5 : 4.8) * dpr;

    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.beginPath();
    ctx.arc(sx + 1.5 * dpr, sy + 2 * dpr, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle =
      lm.kind === "CAPITAL"
        ? "#f59e0b"
        : lm.kind === "BRIDGE"
          ? "#38bdf8"
          : "#e2e8f0";
    ctx.strokeStyle = "#1c1917";
    ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = `700 ${Math.round(10 * dpr)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = "#fef3c7";
    ctx.fillText(lm.name.split(" ")[0], sx, sy - r - 4 * dpr);
    ctx.restore();
  }

  // Frontline combat clash indicators
  for (const c of ACTIVE_CLASHES) {
    const [sx, sy] = tileToScreen(c.gx, c.gz);
    ctx.save();
    ctx.fillStyle = "rgba(239, 68, 68, 0.34)";
    ctx.beginPath();
    ctx.arc(sx, sy, 11 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f87171";
    ctx.lineWidth = 1.4 * dpr;
    ctx.stroke();
    ctx.restore();
  }

  // Current camera crosshair inside the diamond
  const [camX, camY] = tileToScreen(cameraGx, cameraGz);
  ctx.save();
  ctx.strokeStyle = "#fde047";
  ctx.lineWidth = 2 * dpr;
  ctx.strokeRect(camX - 10 * dpr, camY - 10 * dpr, 20 * dpr, 20 * dpr);
  ctx.restore();
}

export function diamondClickToTile(
  clientX: number,
  clientY: number,
  rect: DOMRect
): [number, number] | null {
  const side = Math.min(rect.width * 0.62, rect.height * 0.64);
  const dx = clientX - rect.left - rect.width * 0.5;
  const dy = clientY - rect.top - rect.height * 0.5;
  // Inverse 45-degree rotation
  const cos45 = Math.SQRT1_2;
  const lx = (dx + dy) * cos45;
  const ly = (-dx + dy) * cos45;
  const u = lx / side + 0.5;
  const v = ly / side + 0.5;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return [
    clamp(Math.floor(u * CONTINENT_GRID_COUNT), 8, CONTINENT_GRID_COUNT - 9),
    clamp(Math.floor(v * CONTINENT_GRID_COUNT), 8, CONTINENT_GRID_COUNT - 9),
  ];
}
