"use client";

import { useEffect, useState } from "react";

type ClockListener = (nowMs: number) => void;

/**
 * 전역 공유 타이머 허브 (성능 최적화: 18개 개별 setInterval → 단일 500ms 공유 타이머)
 * - 구독자가 1명 이상일 때만 단일 setInterval을 가동하고, 0명이 되면 즉시 정리한다.
 * - 500ms / 1000ms / 사용자 지정 간격(ms)별로 스로틀링해 불필요한 리렌더를 막는다.
 */
const listeners = new Set<ClockListener>();
let sharedTimerId: number | null = null;
const BASE_TICK_MS = 500;

function ensureSharedClockRunning(): void {
  if (sharedTimerId !== null || typeof window === "undefined") return;
  sharedTimerId = window.setInterval(() => {
    const now = Date.now();
    listeners.forEach((fn) => {
      try {
        fn(now);
      } catch {
        // 개별 구독자 예외가 다른 구독자 타이머를 멈추지 않도록 격리
      }
    });
  }, BASE_TICK_MS);
}

function stopSharedClockIfIdle(): void {
  if (listeners.size === 0 && sharedTimerId !== null) {
    window.clearInterval(sharedTimerId);
    sharedTimerId = null;
  }
}

/**
 * 공유 타이머에 직접 콜백을 등록한다.
 * @param listener 콜백 (nowMs 전달)
 * @param intervalMs 호출 최소 간격(ms). 기본 1000ms (BASE_TICK_MS의 배수 권장)
 */
export function subscribeSharedClock(
  listener: ClockListener,
  intervalMs: number = 1000
): () => void {
  let lastCalledMs = Date.now();
  const minGap = Math.max(BASE_TICK_MS, intervalMs);
  const wrapped: ClockListener = (nowMs) => {
    if (nowMs - lastCalledMs >= minGap - 40) {
      lastCalledMs = nowMs;
      listener(nowMs);
    }
  };
  listeners.add(wrapped);
  ensureSharedClockRunning();
  return () => {
    listeners.delete(wrapped);
    stopSharedClockIfIdle();
  };
}

/**
 * React 컴포넌트에서 공유 시계(Date.now())를 구독하는 훅.
 * @param intervalMs 갱신 주기(ms). 기본 1000ms
 * @param enabled false이면 타이머를 구독하지 않는다 (닫힌 모달 등)
 */
export function useSharedNowMs(intervalMs: number = 1000, enabled: boolean = true): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    setNowMs(Date.now());
    return subscribeSharedClock((now) => {
      setNowMs(now);
    }, intervalMs);
  }, [intervalMs, enabled]);

  return nowMs;
}
