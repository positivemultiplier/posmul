/**
 * 사각 다이아몬드(2:1 아이소메트릭) 격자 좌표 불변 값 객체
 * - DB 무파괴 전략: 기존 vertical_game.hex_tiles의 (q, r) 정수 좌표를 사각 직교 격자 (x, y)로 재해석
 * - 연지(인접) 판정: 4방향 (상·하·좌·우) / 거리: 맨해튼 거리
 * - 투영: x = (q - r) * W/2, y = (q + r) * H/2 (W = tileSize * 2, H = tileSize, 정확히 2:1 비율)
 * - 호환성을 위해 클래스명 HexCoord 및 HEX_DIRECTIONS 별칭을 유지합니다.
 */
export const SQUARE_DIRECTIONS: ReadonlyArray<{ readonly dq: number; readonly dr: number }> = [
  { dq: 1, dr: 0 },
  { dq: 0, dr: 1 },
  { dq: -1, dr: 0 },
  { dq: 0, dr: -1 },
];

/** 기존 코드 호환용 별칭 (4방향 사각 연지) */
export const HEX_DIRECTIONS = SQUARE_DIRECTIONS;

export class HexCoord {
  constructor(
    public readonly q: number,
    public readonly r: number
  ) {
    if (!Number.isInteger(q) || !Number.isInteger(r)) {
      throw new Error(`Invalid GridCoord: (${q}, ${r}) must be integers`);
    }
  }

  /** 기존 축 좌표 호환용 보조 getter */
  get s(): number {
    return -this.q - this.r;
  }

  key(): string {
    return `${this.q},${this.r}`;
  }

  equals(other: HexCoord): boolean {
    return this.q === other.q && this.r === other.r;
  }

  /** 사각 격자 맨해튼 거리 (4방향 연지 기준) */
  distanceTo(other: HexCoord): number {
    return Math.abs(this.q - other.q) + Math.abs(this.r - other.r);
  }

  /** 4방향(상·하·좌·우) 인접 타일 좌표 반환 */
  neighbors(): HexCoord[] {
    return SQUARE_DIRECTIONS.map((d) => new HexCoord(this.q + d.dq, this.r + d.dr));
  }

  isAdjacentTo(other: HexCoord): boolean {
    return this.distanceTo(other) === 1;
  }

  isInsideMap(mapSize: number): boolean {
    return this.q >= 0 && this.q < mapSize && this.r >= 0 && this.r < mapSize;
  }

  /**
   * 2:1 아이소메트릭 다이아몬드 타일 중심 픽셀 좌표 변환
   * - tileSize = H (세로 높이), W = tileSize * 2 (가로 폭)
   * - x = (q - r) * (W / 2) = (q - r) * tileSize
   * - y = (q + r) * (H / 2) = (q + r) * (tileSize / 2)
   */
  toPixel(tileSize: number): { x: number; y: number } {
    const x = (this.q - this.r) * tileSize;
    const y = (this.q + this.r) * (tileSize * 0.5);
    return { x, y };
  }

  /**
   * 2D 캔버스 픽셀 좌표를 가장 가까운 사각 다이아몬드 격자 (q, r)로 역변환 (0.00px 오차)
   */
  static fromPixel(x: number, y: number, tileSize: number): HexCoord {
    const u = x / tileSize;
    const v = (2 * y) / tileSize;
    const q = Math.round((u + v) * 0.5);
    const r = Math.round((v - u) * 0.5);
    return new HexCoord(q, r);
  }
}
