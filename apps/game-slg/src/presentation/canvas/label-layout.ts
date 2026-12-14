export interface LabelRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * 월드맵 캔버스 내 이름표·주둔 칩·보스 명패 간 상호 겹침(Overlapping) 방지 레지스트리
 * - 등록된 명패 사각 영역과 충돌하면 수직(아래 → 위)으로 안전 여백(padY)만큼 밀어내 글자 가림을 차단한다.
 */
export class LabelCollisionRegistry {
  private readonly boxes: LabelRect[] = [];

  place(
    desiredX: number,
    desiredY: number,
    w: number,
    h: number,
    options?: { readonly minY?: number; readonly maxY?: number; readonly gap?: number }
  ): { readonly x: number; readonly y: number } {
    const gap = options?.gap ?? 4;
    const minY = options?.minY ?? Number.NEGATIVE_INFINITY;
    const maxY = options?.maxY ?? Number.POSITIVE_INFINITY;

    const overlapsAny = (cx: number, cy: number): boolean =>
      this.boxes.some(
        (b) =>
          cx < b.x + b.w + gap &&
          cx + w + gap > b.x &&
          cy < b.y + b.h + gap &&
          cy + h + gap > b.y
      );

    let chosenY = Math.max(minY, Math.min(maxY - h, desiredY));
    if (overlapsAny(desiredX, chosenY)) {
      const step = h + gap;
      let resolved = false;
      for (let k = 1; k <= 6; k++) {
        const downY = desiredY + step * k;
        if (downY + h <= maxY && !overlapsAny(desiredX, downY)) {
          chosenY = downY;
          resolved = true;
          break;
        }
        const upY = desiredY - step * k;
        if (upY >= minY && !overlapsAny(desiredX, upY)) {
          chosenY = upY;
          resolved = true;
          break;
        }
      }
      if (!resolved) {
        chosenY = Math.max(minY, Math.min(maxY - h, desiredY + step));
      }
    }

    this.boxes.push({ x: desiredX, y: chosenY, w, h });
    return { x: desiredX, y: chosenY };
  }
}
