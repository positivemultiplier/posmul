"use client";

import { useEffect, useRef } from "react";

interface CloudMistTransitionProps {
  /** 트리거 시 고유 번호 (0이면 비활성) */
  readonly triggerNonce: number;
  /** 운무 라벨 (예: "내성 입장", "천하 출성") */
  readonly label?: string;
  /** 운무가 화면을 완전히 덮은 시점(~270ms)에 호출 */
  readonly onMidpoint?: () => void;
  /** 운무가 완전히 걷힌 시점(~750ms)에 호출 */
  readonly onComplete?: () => void;
}

/**
 * 《삼국지: 천하결전》 스타일 3겹 수묵 운무(연기) 화면 전환 오버레이
 * - 좌·우·중앙 3겹 GPU 가속 안개 레이어가 0.28s간 화면을 덮고,
 *   장면 교체 직후 양옆으로 갈라지며 풀스크린 내성/월드맵을 드러냄.
 */
export function CloudMistTransition({
  triggerNonce,
  label,
  onMidpoint,
  onComplete,
}: CloudMistTransitionProps) {
  const onMidpointRef = useRef(onMidpoint);
  const onCompleteRef = useRef(onComplete);
  onMidpointRef.current = onMidpoint;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (triggerNonce <= 0) return;
    const midTimer = window.setTimeout(() => {
      onMidpointRef.current?.();
    }, 260);
    const doneTimer = window.setTimeout(() => {
      onCompleteRef.current?.();
    }, 760);
    return () => {
      window.clearTimeout(midTimer);
      window.clearTimeout(doneTimer);
    };
  }, [triggerNonce]);

  if (triggerNonce <= 0) return null;

  return (
    <div
      key={triggerNonce}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[95] overflow-hidden select-none"
    >
      {/* 중앙 수묵·금빛 안개 장막 */}
      <div
        className="animate-cloud-mist-center absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 95% 85% at 50% 50%, rgba(235,230,214,0.96) 0%, rgba(196,204,210,0.92) 42%, rgba(36,46,58,0.88) 84%, rgba(16,22,30,0.94) 100%)",
        }}
      />
      {/* 좌측 운무 구름 커튼 */}
      <div
        className="animate-cloud-mist-left absolute -inset-y-12 -left-1/4 w-[90%]"
        style={{
          background:
            "radial-gradient(circle at 28% 35%, rgba(250,245,232,0.96) 0%, rgba(226,222,208,0.88) 38%, rgba(148,163,184,0.35) 68%, transparent 86%), radial-gradient(circle at 62% 72%, rgba(242,236,220,0.94) 0%, rgba(203,213,225,0.72) 44%, transparent 78%)",
          filter: "blur(18px)",
        }}
      />
      {/* 우측 운무 구름 커튼 */}
      <div
        className="animate-cloud-mist-right absolute -inset-y-12 -right-1/4 w-[90%]"
        style={{
          background:
            "radial-gradient(circle at 72% 40%, rgba(250,245,232,0.96) 0%, rgba(224,220,206,0.88) 38%, rgba(148,163,184,0.35) 68%, transparent 86%), radial-gradient(circle at 38% 68%, rgba(244,238,224,0.92) 0%, rgba(203,213,225,0.72) 44%, transparent 78%)",
          filter: "blur(18px)",
        }}
      />
      {/* 중앙 한자풍 전환 각인 */}
      {label && (
        <div className="animate-cloud-mist-center absolute inset-0 flex items-center justify-center">
          <div className="rounded-full border border-[#D4AF37]/75 bg-[#121822]/85 px-6 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.65)] backdrop-blur-md">
            <span className="text-sm font-black tracking-[0.28em] text-[#FEF08A]">
              {label}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
