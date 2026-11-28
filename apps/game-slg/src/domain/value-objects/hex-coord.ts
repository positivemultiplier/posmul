/**
 * 육각 그리드(Pointy-Top Axial Coordinates) 불변 값 객체
 * - 6방향 인접 좌표, 육각 맨해튼 거리, 픽셀↔육각 좌표 변환 제공
 */
export const HEX_DIRECTIONS: ReadonlyArray<{ readonly dq: number; readonly dr: number }> = [
  { dq: 1, dr: 0 },
  { dq: 1, dr: -1 },
  { dq: 0, dr: -1 },
  { dq: -1, dr: 0 },
  { dq: -1, dr: 1 },
  { dq: 0, dr: 1 },
];

export class HexCoord {
  constructor(
    public readonly q: number,
    public readonly r: number
  ) {
    if (!Number.isInteger(q) || !Number.isInteger(r)) {
      throw new Error(`Invalid HexCoord: (${q}, ${r}) must be integers`);
    }
  }

  get s(): number {
    return -this.q - this.r;
  }

  key(): string {
    return `${this.q},${this.r}`;
  }

  equals(other: HexCoord): boolean {
    return this.q === other.q && this.r === other.r;
  }

  distanceTo(other: HexCoord): number {
    const dq = Math.abs(this.q - other.q);
    const dr = Math.abs(this.r - other.r);
    const ds = Math.abs(this.s - other.s);
    return Math.max(dq, dr, ds);
  }

  neighbors(): HexCoord[] {
    return HEX_DIRECTIONS.map((d) => new HexCoord(this.q + d.dq, this.r + d.dr));
  }

  isAdjacentTo(other: HexCoord): boolean {
    return this.distanceTo(other) === 1;
  }

  isInsideMap(mapSize: number): boolean {
    return this.q >= 0 && this.q < mapSize && this.r >= 0 && this.r < mapSize;
  }

  /** Pointy-top 육각 좌표를 2D 캔버스 픽셀 중심 좌표로 변환 */
  toPixel(hexSize: number): { x: number; y: number } {
    const x = hexSize * (Math.sqrt(3) * this.q + (Math.sqrt(3) / 2) * this.r);
    const y = hexSize * ((3 / 2) * this.r);
    return { x, y };
  }

  /** 2D 캔버스 픽셀 좌표를 가장 가까운 육각 좌표로 반올림 변환 */
  static fromPixel(x: number, y: number, hexSize: number): HexCoord {
    const qFrac = ((Math.sqrt(3) / 3) * x - (1 / 3) * y) / hexSize;
    const rFrac = ((2 / 3) * y) / hexSize;
    return HexCoord.roundAxial(qFrac, rFrac);
  }

  private static roundAxial(qFrac: number, rFrac: number): HexCoord {
    const sFrac = -qFrac - rFrac;
    let q = Math.round(qFrac);
    let r = Math.round(rFrac);
    const s = Math.round(sFrac);

    const qDiff = Math.abs(q - qFrac);
    const rDiff = Math.abs(r - rFrac);
    const sDiff = Math.abs(s - sFrac);

    if (qDiff > rDiff && qDiff > sDiff) {
      q = -r - s;
    } else if (rDiff > sDiff) {
      r = -q - s;
    }
    return new HexCoord(q, r);
  }
}
