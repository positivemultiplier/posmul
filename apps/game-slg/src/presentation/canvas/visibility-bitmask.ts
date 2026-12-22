/**
 * 상용 AAA SLG 클라이언트 아키텍처 P0 (§3.5 UnitVisibleTool 비트마스크 가시성 엔진):
 * 줌 티어(LOD) · 저사양 안전 모드 · 모달 열림 · 유저 토글이 겹쳐도
 * 원인(Reason) × 비트마스크(Bitmask) 스택으로 레이어 가시성이 절대 꼬이지 않게 제어합니다.
 */

export const VIS_GRID = 1 << 0;
export const VIS_PROPS = 1 << 1;
export const VIS_TERRITORY = 1 << 2;
export const VIS_TILE_LEVELS = 1 << 3;
export const VIS_PARTICLES = 1 << 4;
export const VIS_ATMOSPHERE = 1 << 5;
export const VIS_ROADS = 1 << 6;

export const VIS_ALL =
  VIS_GRID |
  VIS_PROPS |
  VIS_TERRITORY |
  VIS_TILE_LEVELS |
  VIS_PARTICLES |
  VIS_ATMOSPHERE |
  VIS_ROADS;

export type VisibilityReason =
  | "LOD_STRATEGIC"
  | "LOD_WORLD_ATLAS"
  | "LOW_PERF_TIER"
  | "USER_HIDE_LEVELS"
  | "MODAL_ACTIVE";

export class VisibilityBitmaskController {
  private readonly hiddenByReason = new Map<VisibilityReason, number>();

  /** 특정 원인으로 숨길 레이어 비트마스크 등록 (hideMask=0이면 해당 원인 해제) */
  setReason(reason: VisibilityReason, hideMask: number): void {
    if (hideMask === 0) {
      this.hiddenByReason.delete(reason);
      return;
    }
    this.hiddenByReason.set(reason, hideMask);
  }

  clearReason(reason: VisibilityReason): void {
    this.hiddenByReason.delete(reason);
  }

  clearAll(): void {
    this.hiddenByReason.clear();
  }

  getEffectiveMask(): number {
    let mask = VIS_ALL;
    for (const hidden of this.hiddenByReason.values()) {
      mask &= ~hidden;
    }
    return mask;
  }

  isVisible(flag: number): boolean {
    return (this.getEffectiveMask() & flag) === flag;
  }

  getActiveReasons(): ReadonlyArray<VisibilityReason> {
    return Array.from(this.hiddenByReason.keys());
  }
}
