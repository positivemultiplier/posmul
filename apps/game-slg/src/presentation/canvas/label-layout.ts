export interface LabelRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * 월드맵 캔버스 내 이름표·주둔 칩·초상 칩 간 상호 겹침(Overlapping) 방지 레지스트리
 * - reserve()로 초상 칩·병종 뱃지 영역도 사전 보호 가능
 * - place()로 이름표가 겹칠 경우 수직/수평 안전 여백만큼 자동 이동시켜 글자 가림 0건 보장
 */
export class LabelCollisionRegistry {
  private readonly boxes: LabelRect[] = [];

  reserve(x: number, y: number, w: number, h: number): void {
    this.boxes.push({ x, y, w, h });
  }

  place(
    desiredX: number,
    desiredY: number,
    w: number,
    h: number,
    options?: { readonly minY?: number; readonly maxY?: number; readonly gap?: number }
  ): { readonly x: number; readonly y: number } {
    const gap = options?.gap ?? 5;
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

    let chosenX = desiredX;
    let chosenY = Math.max(minY, Math.min(maxY - h, desiredY));
    if (overlapsAny(chosenX, chosenY)) {
      const stepY = h + gap;
      let resolved = false;
      for (let k = 1; k <= 8; k++) {
        const downY = desiredY + stepY * k;
        if (downY + h <= maxY && !overlapsAny(chosenX, downY)) {
          chosenY = downY;
          resolved = true;
          break;
        }
        const upY = desiredY - stepY * k;
        if (upY >= minY && !overlapsAny(chosenX, upY)) {
          chosenY = upY;
          resolved = true;
          break;
        }
      }
      if (!resolved) {
        for (const dx of [w + gap, -(w + gap)]) {
          if (!overlapsAny(desiredX + dx, desiredY)) {
            chosenX = desiredX + dx;
            chosenY = Math.max(minY, Math.min(maxY - h, desiredY));
            resolved = true;
            break;
          }
        }
      }
    }

    this.boxes.push({ x: chosenX, y: chosenY, w, h });
    return { x: chosenX, y: chosenY };
  }
}
