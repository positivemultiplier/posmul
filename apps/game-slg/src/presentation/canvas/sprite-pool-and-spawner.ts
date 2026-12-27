/**
 * 프레임 예산 기반 분산 처리 큐 (순수 TypeScript — 외부 WebGL/Pixi 의존성 0)
 * - 프레임 예산(LOADING 20ms / IN_GAME 4ms) 내에서만 항목을 순차 처리하고
 *   예산에 도달하면 즉시 루프를 탈출(break)해 다음 프레임으로 이월한다.
 */

export interface BudgetProcessParams<T> {
  readonly budgetMs: number;
  readonly maxItems: number;
  readonly spawnOne: (item: T) => void;
  readonly nowFn?: () => number;
}

export class FrameBudgetSpawnQueue<T> {
  private items: T[] = [];
  private cursor = 0;

  replaceQueue(nextItems: ReadonlyArray<T>): void {
    this.items = [...nextItems];
    this.cursor = 0;
  }

  clear(): void {
    this.items = [];
    this.cursor = 0;
  }

  pendingCount(): number {
    return Math.max(0, this.items.length - this.cursor);
  }

  processBudget(params: BudgetProcessParams<T>): {
    readonly spawned: number;
    readonly remaining: number;
  } {
    const { budgetMs, maxItems, spawnOne } = params;
    const nowFn =
      params.nowFn ??
      (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
    const remainingStart = this.pendingCount();
    if (remainingStart === 0) {
      return { spawned: 0, remaining: 0 };
    }

    const startMs = nowFn();
    const cap = Math.max(1, maxItems);
    let spawned = 0;

    while (this.cursor < this.items.length && spawned < cap) {
      const next = this.items[this.cursor];
      this.cursor += 1;
      if (next !== undefined) {
        spawnOne(next);
        spawned += 1;
      }
      if (spawned >= 1 && budgetMs > 0 && nowFn() - startMs >= budgetMs) {
        break;
      }
    }

    const remaining = this.pendingCount();
    if (remaining === 0) {
      this.items = [];
      this.cursor = 0;
    }
    return { spawned, remaining };
  }
}
