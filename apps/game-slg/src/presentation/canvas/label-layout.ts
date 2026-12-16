export interface LabelRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly priority: number;
}

/**
 * 23차 #18 이름표 우선순위 단계 (밀집 구역에서 중요한 부대 우선 표시, 겹치면 하위 숨김)
 * - MY_UNIT (5): 내 부대 · 내 본성
 * - KILL_STREAK (4): 연참·천하무쌍 진행 중 부대
 * - SIEGE_TARGET (3): 공성 중 성채 · 상태 표식
 * - BOSS (2): 중원 보스
 * - AI_UNIT (1): 일반 AI 부대 · AI 본성
 */
export const LABEL_PRIORITY = {
  MY_UNIT: 5,
  KILL_STREAK: 4,
  SIEGE_TARGET: 3,
  BOSS: 2,
  AI_UNIT: 1,
} as const;

export type LabelPriorityLevel = (typeof LABEL_PRIORITY)[keyof typeof LABEL_PRIORITY];

/**
 * 월드맵 3단계 이름표 LOD (Level of Detail)
 * - STRATEGIC (`zoom < 0.62`, 0.50x): 도시명 1줄 · 대지명 · 경로선 · 군단 덩어리만 표시 (×N 배지·타이머·개별 이름표·레벨 숫자 숨김)
 * - DEFAULT (`0.62 <= zoom < 1.25`, 1.00x): 도시명 2줄 · 우선순위별 이름표 · ×N(×10+ 단일 배너) · 타이머(충돌 시 내 부대만) · 타일 레벨 숫자
 * - DETAIL (`zoom >= 1.25`): 기본 줌 전체 + 성문 서브 배지 + 성채 전략 특성 타이틀
 */
export type MapLabelLod = "STRATEGIC" | "DEFAULT" | "DETAIL";

export function resolveMapLabelLod(zoom: number): MapLabelLod {
  if (zoom < 0.62) return "STRATEGIC";
  if (zoom >= 1.25) return "DETAIL";
  return "DEFAULT";
}

/**
 * 월드맵 캔버스 내 이름표·상태 표식·도착 타이머 간 충돌 검사 및 우선순위 기반 숨김 레지스트리
 * - 높은 우선순위부터 등록: 내 부대(4) > 보스(3) > 공성 목표(2) > AI(1)
 * - hideOnOverlap=true일 때 회피 불가 시 null을 반환해 낮은 우선순위 라벨을 깔끔하게 숨김
 */
export class LabelCollisionRegistry {
  private readonly boxes: LabelRect[] = [];

  overlaps(x: number, y: number, w: number, h: number, gap = 5): boolean {
    return this.boxes.some(
      (b) =>
        x < b.x + b.w + gap &&
        x + w + gap > b.x &&
        y < b.y + b.h + gap &&
        y + h + gap > b.y
    );
  }

  reserve(x: number, y: number, w: number, h: number, priority: number = LABEL_PRIORITY.MY_UNIT): void {
    this.boxes.push({ x, y, w, h, priority });
  }

  /**
   * 우선순위 기반 배치 (겹침 시 hideOnOverlap=true면 최대 maxShiftSteps회만 시도 후 숨김)
   */
  tryPlace(
    desiredX: number,
    desiredY: number,
    w: number,
    h: number,
    options?: {
      readonly priority?: number;
      readonly minY?: number;
      readonly maxY?: number;
      readonly gap?: number;
      readonly maxShiftSteps?: number;
      readonly hideOnOverlap?: boolean;
      readonly preferUpFirst?: boolean;
    }
  ): { readonly x: number; readonly y: number } | null {
    const priority = options?.priority ?? LABEL_PRIORITY.AI_UNIT;
    const gap = options?.gap ?? 5;
    const minY = options?.minY ?? Number.NEGATIVE_INFINITY;
    const maxY = options?.maxY ?? Number.POSITIVE_INFINITY;
    const maxShiftSteps = options?.maxShiftSteps ?? 2;
    const hideOnOverlap = options?.hideOnOverlap ?? true;
    const preferUpFirst = options?.preferUpFirst ?? false;

    const clampedY = Math.max(minY, Math.min(maxY - h, desiredY));
    if (!this.overlaps(desiredX, clampedY, w, h, gap)) {
      this.boxes.push({ x: desiredX, y: clampedY, w, h, priority });
      return { x: desiredX, y: clampedY };
    }

    const stepY = h + gap;
    for (let k = 1; k <= maxShiftSteps; k++) {
      const candidates = preferUpFirst
        ? [clampedY - stepY * k, clampedY + stepY * k]
        : [clampedY + stepY * k, clampedY - stepY * k];
      for (const cy of candidates) {
        if (cy >= minY && cy + h <= maxY && !this.overlaps(desiredX, cy, w, h, gap)) {
          this.boxes.push({ x: desiredX, y: cy, w, h, priority });
          return { x: desiredX, y: cy };
        }
      }
    }

    if (hideOnOverlap) {
      return null;
    }

    // 내 부대/최우선 라벨은 숨기지 않고 수평 오프셋 또는 원위치 보존
    for (const dx of [w + gap, -(w + gap)]) {
      if (!this.overlaps(desiredX + dx, clampedY, w, h, gap)) {
        this.boxes.push({ x: desiredX + dx, y: clampedY, w, h, priority });
        return { x: desiredX + dx, y: clampedY };
      }
    }

    this.boxes.push({ x: desiredX, y: clampedY, w, h, priority });
    return { x: desiredX, y: clampedY };
  }

  /** 기존 호환성 헬퍼 (항상 좌표 반환, 최우선 라벨용) */
  place(
    desiredX: number,
    desiredY: number,
    w: number,
    h: number,
    options?: { readonly minY?: number; readonly maxY?: number; readonly gap?: number; readonly priority?: number }
  ): { readonly x: number; readonly y: number } {
    return (
      this.tryPlace(desiredX, desiredY, w, h, {
        ...options,
        maxShiftSteps: 4,
        hideOnOverlap: false,
      }) ?? { x: desiredX, y: desiredY }
    );
  }
}
