import * as PIXI from "pixi.js";

/**
 * 상용 AAA SLG 클라이언트 아키텍처 P0:
 * - Zero-Allocation PixiJS Sprite 객체 풀 (AOI 리빌드마다 destroy/new 반복으로 생기는 GC 스파이크 제거)
 * - 프레임 예산 기반 AOI 분산 스폰 큐 (AOILodMgr:LateUpdate break 패턴)
 */

export class PixiSpritePool {
  private readonly inactive: PIXI.Sprite[] = [];
  private readonly active: PIXI.Sprite[] = [];

  acquire(texture: PIXI.Texture): PIXI.Sprite {
    const reused = this.inactive.pop();
    if (reused) {
      reused.texture = texture;
      reused.visible = true;
      reused.alpha = 1;
      reused.tint = 0xffffff;
      reused.rotation = 0;
      reused.scale.set(1, 1);
      reused.anchor.set(0.5, 0.5);
      this.active.push(reused);
      return reused;
    }
    const created = new PIXI.Sprite(texture);
    this.active.push(created);
    return created;
  }

  releaseAll(container: PIXI.Container | null): void {
    if (container) {
      container.removeChildren();
    }
    while (this.active.length > 0) {
      const sp = this.active.pop();
      if (!sp) continue;
      sp.visible = false;
      this.inactive.push(sp);
    }
  }

  getStats(): { readonly active: number; readonly pooled: number } {
    return { active: this.active.length, pooled: this.inactive.length };
  }

  destroyAll(): void {
    while (this.active.length > 0) {
      this.active.pop()?.destroy();
    }
    while (this.inactive.length > 0) {
      this.inactive.pop()?.destroy();
    }
  }
}

export interface BudgetProcessParams<T> {
  readonly budgetMs: number;
  readonly maxItems: number;
  readonly spawnOne: (item: T) => void;
  readonly nowFn?: () => number;
}

/**
 * 프레임 예산(LOADING 20ms / IN_GAME 4ms) 내에서만 프롭/스프라이트를 순차 생성하고
 * 예산에 도달하면 즉시 루프를 탈출(break)해 다음 프레임으로 이월하는 분산 스폰 큐
 */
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
