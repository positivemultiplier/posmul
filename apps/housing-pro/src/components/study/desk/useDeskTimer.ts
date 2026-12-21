"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const IDLE_PAUSE_MS = 45_000;

/**
 * 유휴(45초 무입력 / 화면 비활성) 시간을 자동 제외한 문항 순수 풀이 타이머 훅
 */
export function useDeskTimer(active: boolean) {
  const [activeMs, setActiveMs] = useState(0);
  const [isIdlePaused, setIsIdlePaused] = useState(false);
  const activeMsRef = useRef(0);
  const lastActivityRef = useRef(Date.now());

  const resetTimer = useCallback(() => {
    activeMsRef.current = 0;
    setActiveMs(0);
    setIsIdlePaused(false);
    lastActivityRef.current = Date.now();
  }, []);

  useEffect(() => {
    if (!active) return;

    const markActivity = () => {
      lastActivityRef.current = Date.now();
      setIsIdlePaused(false);
    };

    window.addEventListener("pointerdown", markActivity, { passive: true });
    window.addEventListener("keydown", markActivity, { passive: true });

    const interval = window.setInterval(() => {
      if (document.hidden || Date.now() - lastActivityRef.current > IDLE_PAUSE_MS) {
        setIsIdlePaused(true);
        return;
      }
      setIsIdlePaused(false);
      activeMsRef.current += 250;
      setActiveMs(activeMsRef.current);
    }, 250);

    return () => {
      window.removeEventListener("pointerdown", markActivity);
      window.removeEventListener("keydown", markActivity);
      window.clearInterval(interval);
    };
  }, [active]);

  return { activeMs, activeMsRef, isIdlePaused, resetTimer };
}
