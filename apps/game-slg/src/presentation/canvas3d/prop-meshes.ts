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
  pushBox(verts, inds, 0, 0.16, 0, 1.35, 0.32, 1.35, [0.52, 0.49, 0.43]);
  pushBox(verts, inds, 0, 0.48, 0, 0.96, 0.46, 0.96, [0.64, 0.60, 0.52]);
  pushConeTier(verts, inds, 0.68, 1.18, 0.80, 0.10, 4, [0.24, 0.25, 0.29], [0.36, 0.34, 0.36]);
  pushBox(verts, inds, 0.50, 0.56, 0.50, 0.28, 0.58, 0.28, [0.58, 0.54, 0.46]);
  pushConeTier(verts, inds, 0.84, 1.10, 0.25, 0.04, 4, [0.30, 0.22, 0.18], [0.44, 0.30, 0.22]);
  pushBox(verts, inds, -0.46, 0.85, -0.46, 0.05, 1.05, 0.05, [0.32, 0.24, 0.16]);
  pushBox(verts, inds, -0.32, 1.24, -0.46, 0.32, 0.20, 0.05, [0.92, 0.72, 0.22]);
  return { vertices: new Float32Array(verts), indices: new Uint16Array(inds) };
}

export function buildBridgeMesh(): RawMeshData {
  const verts: number[] = [];
  const inds: number[] = [];
  // Wooden plank deck spanning 1 tile width
  pushBox(verts, inds, 0, 0.18, 0, 2.15, 0.18, 2.15, [0.58, 0.42, 0.24]);
  // Stone/timber side rails
  pushBox(verts, inds, 0, 0.36, -0.96, 2.15, 0.22, 0.16, [0.42, 0.30, 0.18]);
  pushBox(verts, inds, 0, 0.36, 0.96, 2.15, 0.22, 0.16, [0.42, 0.30, 0.18]);
  // Support pilings into water
  pushBox(verts, inds, -0.82, -0.35, -0.82, 0.24, 0.95, 0.24, [0.32, 0.24, 0.16]);
  pushBox(verts, inds, 0.82, -0.35, -0.82, 0.24, 0.95, 0.24, [0.32, 0.24, 0.16]);
  pushBox(verts, inds, -0.82, -0.35, 0.82, 0.24, 0.95, 0.24, [0.32, 0.24, 0.16]);
  pushBox(verts, inds, 0.82, -0.35, 0.82, 0.24, 0.95, 0.24, [0.32, 0.24, 0.16]);
  return { vertices: new Float32Array(verts), indices: new Uint16Array(inds) };
}
