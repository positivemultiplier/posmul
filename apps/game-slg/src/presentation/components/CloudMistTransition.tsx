"use client";

import { useEffect, useRef } from "react";

interface CloudMistTransitionProps {
  /** 트리거 시 고유 번호 (0이면 비활성) */
  readonly triggerNonce: number;
  /** 운무 라벨 (예: "내성 입장", "천하 출성") */
  readonly label?: string;
  /** 전환 시점에 호출 */
  readonly onMidpoint?: () => void;
  /** 전환 완료 시점에 호출 */
  readonly onComplete?: () => void;
}

/**
 * 초경량 즉시 전환 핸들러
 * - 기존 3겹 CSS blur(18px) 구름 커튼과 760ms 대기 지연을 전면 제거하고
 *   내성 ↔ 월드맵 전환을 지연 없이 즉시 실행한다.
 */
export function CloudMistTransition({
  triggerNonce,
  onMidpoint,
  onComplete,
}: CloudMistTransitionProps) {
  const onMidpointRef = useRef(onMidpoint);
  const onCompleteRef = useRef(onComplete);
  onMidpointRef.current = onMidpoint;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (triggerNonce <= 0) return;
    const timer = window.setTimeout(() => {
      onMidpointRef.current?.();
      onCompleteRef.current?.();
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [triggerNonce]);

  return null;
}
