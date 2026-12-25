import type { Vec3 } from "./math3d";

export interface RawMeshData {
  readonly vertices: Float32Array; // interleaved: pos(3) + normal(3) + color(3) = 9 floats
  readonly indices: Uint16Array;
}

function pushConeTier(
  verts: number[],
  inds: number[],
  yBottom: number,
  yTop: number,
  rBottom: number,
  rTop: number,
  segments: number,
  colorBottom: [number, number, number],
  colorTop: [number, number, number]
): void {
  const baseIdx = verts.length / 9;
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const nx = ca * 0.85;
    const ny = 0.52;
    const nz = sa * 0.85;

    verts.push(
      ca * rBottom, yBottom, sa * rBottom,
      nx, ny, nz,
      colorBottom[0], colorBottom[1], colorBottom[2]
    );
    verts.push(
      ca * rTop, yTop, sa * rTop,
      nx, ny, nz,
      colorTop[0], colorTop[1], colorTop[2]
    );
  }
  for (let i = 0; i < segments; i++) {
    const b0 = baseIdx + i * 2;
    const t0 = b0 + 1;
    const b1 = b0 + 2;
    const t1 = b0 + 3;
    inds.push(b0, b1, t0, t0, b1, t1);
  }
}

function pushBox(
  verts: number[],
  inds: number[],
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  color: [number, number, number]
): void {
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const faces: Array<{ n: Vec3; pts: Vec3[] }> = [
    { n: [0, 1, 0], pts: [[-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz]] },
    { n: [0, 0, 1], pts: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, 0, -1], pts: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
    { n: [1, 0, 0], pts: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
    { n: [-1, 0, 0], pts: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
  ];
  for (const face of faces) {
    const base = verts.length / 9;
    for (const p of face.pts) {
      verts.push(
        cx + p[0], cy + p[1], cz + p[2],
        face.n[0], face.n[1], face.n[2],
        color[0], color[1], color[2]
      );
    }
    inds.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

export function buildPineTreeMesh(): RawMeshData {
  const verts: number[] = [];
  const inds: number[] = [];
  pushConeTier(verts, inds, 0.0, 0.45, 0.09, 0.06, 5, [0.24, 0.16, 0.10], [0.30, 0.20, 0.13]);
  pushConeTier(verts, inds, 0.30, 0.95, 0.46, 0.08, 6, [0.32, 0.38, 0.28], [0.46, 0.52, 0.38]);
  pushConeTier(verts, inds, 0.65, 1.32, 0.36, 0.06, 6, [0.36, 0.42, 0.30], [0.52, 0.58, 0.42]);
  pushConeTier(verts, inds, 0.98, 1.62, 0.24, 0.02, 6, [0.40, 0.46, 0.34], [0.58, 0.64, 0.48]);
  return { vertices: new Float32Array(verts), indices: new Uint16Array(inds) };
}

export function buildBoulderMesh(): RawMeshData {
  const verts: number[] = [];
  const inds: number[] = [];
  pushConeTier(verts, inds, -0.05, 0.40, 0.52, 0.38, 6, [0.34, 0.33, 0.30], [0.48, 0.47, 0.42]);
  pushConeTier(verts, inds, 0.38, 0.60, 0.38, 0.07, 6, [0.46, 0.45, 0.40], [0.58, 0.56, 0.50]);
  return { vertices: new Float32Array(verts), indices: new Uint16Array(inds) };
}

export function buildFortressMesh(): RawMeshData {
  const verts: number[] = [];
  const inds: number[] = [];
  // Stepped stone foundation & outer fortified perimeter wall
  pushBox(verts, inds, 0, 0.16, 0, 1.85, 0.32, 1.85, [0.46, 0.44, 0.39]);
  pushBox(verts, inds, 0, 0.46, 0, 1.56, 0.34, 1.56, [0.58, 0.55, 0.48]);
  // Dark arched gatehouse portals (East-West & North-South choke pass)
  pushBox(verts, inds, 0, 0.34, 0.79, 0.42, 0.42, 0.06, [0.14, 0.12, 0.10]);
  pushBox(verts, inds, 0, 0.34, -0.79, 0.42, 0.42, 0.06, [0.14, 0.12, 0.10]);
  pushBox(verts, inds, 0.79, 0.34, 0, 0.06, 0.42, 0.42, [0.14, 0.12, 0.10]);
  pushBox(verts, inds, -0.79, 0.34, 0, 0.06, 0.42, 0.42, [0.14, 0.12, 0.10]);

  // P3: Crenellated stone battlements (성가퀴/여장) along all 4 perimeter walls
  for (const offset of [-0.42, 0, 0.42]) {
    pushBox(verts, inds, offset, 0.68, 0.74, 0.16, 0.14, 0.12, [0.64, 0.60, 0.52]);
    pushBox(verts, inds, offset, 0.68, -0.74, 0.16, 0.14, 0.12, [0.64, 0.60, 0.52]);
    pushBox(verts, inds, 0.74, 0.68, offset, 0.12, 0.14, 0.16, [0.64, 0.60, 0.52]);
    pushBox(verts, inds, -0.74, 0.68, offset, 0.12, 0.14, 0.16, [0.64, 0.60, 0.52]);
  }

  // Central multi-story East Asian gatehouse keep (성루) + crimson palace colonnade
  pushBox(verts, inds, 0, 0.82, 0, 0.96, 0.44, 0.96, [0.68, 0.62, 0.52]);
  pushBox(verts, inds, 0, 0.82, 0.49, 0.78, 0.34, 0.04, [0.62, 0.18, 0.14]);
  pushBox(verts, inds, 0, 0.82, -0.49, 0.78, 0.34, 0.04, [0.62, 0.18, 0.14]);
  // Lower sweeping slate roof (1단 기와지붕)
  pushConeTier(verts, inds, 0.96, 1.32, 0.96, 0.48, 4, [0.22, 0.24, 0.29], [0.34, 0.35, 0.40]);
  // Upper watchtower floor & crown roof (2단 기와지붕 + 황금 용마루 장식)
  pushBox(verts, inds, 0, 1.44, 0, 0.56, 0.28, 0.56, [0.74, 0.66, 0.54]);
  pushConeTier(verts, inds, 1.54, 1.96, 0.64, 0.06, 4, [0.20, 0.22, 0.27], [0.38, 0.36, 0.40]);
  pushBox(verts, inds, 0, 1.98, 0, 0.24, 0.08, 0.08, [0.95, 0.78, 0.24]);

  // Four corner watch turrets (각루)
  const corners: Array<[number, number]> = [
    [0.68, 0.68],
    [-0.68, 0.68],
    [0.68, -0.68],
    [-0.68, -0.68],
  ];
  for (const [cx, cz] of corners) {
    pushBox(verts, inds, cx, 0.74, cz, 0.34, 0.54, 0.34, [0.56, 0.52, 0.45]);
    pushConeTier(verts, inds, 1.00, 1.30, 0.32, 0.04, 4, [0.26, 0.23, 0.22], [0.40, 0.32, 0.28]);
  }

  // Twin signal fire braziers (봉화대 화로)
  pushBox(verts, inds, 0.56, 0.72, 0.56, 0.14, 0.14, 0.14, [0.22, 0.20, 0.18]);
  pushConeTier(verts, inds, 0.78, 0.96, 0.09, 0.01, 4, [0.96, 0.44, 0.12], [1.0, 0.86, 0.32]);

  // Tall crimson & gold command banner
  pushBox(verts, inds, -0.58, 1.32, -0.58, 0.05, 1.25, 0.05, [0.30, 0.22, 0.14]);
  pushBox(verts, inds, -0.38, 1.76, -0.58, 0.42, 0.26, 0.05, [0.88, 0.20, 0.16]);
  pushBox(verts, inds, -0.38, 1.76, -0.57, 0.18, 0.12, 0.06, [0.96, 0.78, 0.24]);
  return { vertices: new Float32Array(verts), indices: new Uint16Array(inds) };
}

/** Ultra-lightweight fortress mesh (~38 tris vs ~356 tris) for LOW preset / software GPUs */
export function buildFortressMeshLow(): RawMeshData {
  const verts: number[] = [];
  const inds: number[] = [];
  pushBox(verts, inds, 0, 0.30, 0, 1.75, 0.60, 1.75, [0.54, 0.51, 0.45]);
  pushBox(verts, inds, 0, 0.84, 0, 1.00, 0.52, 1.00, [0.68, 0.62, 0.52]);
  pushConeTier(verts, inds, 1.06, 1.72, 1.02, 0.08, 4, [0.22, 0.24, 0.29], [0.38, 0.36, 0.40]);
  pushBox(verts, inds, -0.45, 1.50, -0.45, 0.36, 0.24, 0.06, [0.88, 0.20, 0.16]);
  return { vertices: new Float32Array(verts), indices: new Uint16Array(inds) };
}

export function buildBridgeMesh(): RawMeshData {
  const verts: number[] = [];
  const inds: number[] = [];
  // 3-segment gently arched timber/stone deck spanning the river tile
  pushBox(verts, inds, 0, 0.26, 0, 1.10, 0.18, 2.18, [0.62, 0.45, 0.26]);
  pushBox(verts, inds, -0.78, 0.18, 0, 0.62, 0.16, 2.18, [0.56, 0.40, 0.23]);
  pushBox(verts, inds, 0.78, 0.18, 0, 0.62, 0.16, 2.18, [0.56, 0.40, 0.23]);

  // Crimson-lacquered side railings & bridge posts (전통 목조 난간)
  pushBox(verts, inds, 0, 0.46, -0.96, 2.16, 0.14, 0.12, [0.62, 0.20, 0.16]);
  pushBox(verts, inds, 0, 0.46, 0.96, 2.16, 0.14, 0.12, [0.62, 0.20, 0.16]);
  for (const px of [-0.92, 0, 0.92]) {
    pushBox(verts, inds, px, 0.44, -0.96, 0.16, 0.36, 0.16, [0.46, 0.16, 0.12]);
    pushBox(verts, inds, px, 0.44, 0.96, 0.16, 0.36, 0.16, [0.46, 0.16, 0.12]);
  }

  // P3: Central traditional bridge gate pavilion (교량 문루)
  pushBox(verts, inds, 0, 0.62, -0.92, 0.16, 0.68, 0.16, [0.58, 0.18, 0.14]);
  pushBox(verts, inds, 0, 0.62, 0.92, 0.16, 0.68, 0.16, [0.58, 0.18, 0.14]);
  pushBox(verts, inds, 0, 0.96, 0, 0.32, 0.14, 2.10, [0.48, 0.16, 0.12]);
  pushConeTier(verts, inds, 1.02, 1.28, 0.42, 0.08, 4, [0.22, 0.24, 0.29], [0.36, 0.36, 0.40]);

  // Heavy stone river piers anchoring bridge into the water
  pushBox(verts, inds, -0.82, -0.35, -0.82, 0.28, 1.05, 0.28, [0.42, 0.40, 0.37]);
  pushBox(verts, inds, 0.82, -0.35, -0.82, 0.28, 1.05, 0.28, [0.42, 0.40, 0.37]);
  pushBox(verts, inds, -0.82, -0.35, 0.82, 0.28, 1.05, 0.28, [0.42, 0.40, 0.37]);
  pushBox(verts, inds, 0.82, -0.35, 0.82, 0.28, 1.05, 0.28, [0.42, 0.40, 0.37]);
  return { vertices: new Float32Array(verts), indices: new Uint16Array(inds) };
}
