"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { soundEngine } from "../assets/sound-engine";

interface SeamlessCinematicPlayerProps {
  /** 순차 재생할 3D 시네마틱 클립 배열 (1개면 단일 심리스, 2개면 듀얼버퍼 크로스페이드) */
  readonly clips: ReadonlyArray<string>;
  /** 시네마틱 종료 후 안착할 대기 루프 영상 (선택) */
  readonly idleLoopUrl?: string | null;
  /** 최종 안착 정지 일러스트 (영상 마지막 프레임과 100% 동일 풀프레임 무크롭!) */
  readonly posterUrl: string | null;
  readonly alt: string;
  /** true일 때 등장 시네마틱 재생, false일 때 최종 카드/대기 루프 유지 */
  readonly playEntrance: boolean;
  /** 동태 전체 ON/OFF */
  readonly motionEnabled: boolean;
  /** 다시보기 트리거용 카운터 */
  readonly replayKey?: number;
  /** 영상 내장 오케스트라·효과음 오디오 출력 여부 (기본 true, 음소거 설정 시 자동 뮤트) */
  readonly enableNativeAudio?: boolean;
  /** 재생 속도 (기본 1.0 영화 원속도) */
  readonly playbackRate?: number;
  /** 단일/마지막 클립 종료 시 반복 여부 (가챠 컷인 등) */
  readonly loopLast?: boolean;
  /** 등장 시네마틱 전체 완료 시 콜백 */
  readonly onEntranceComplete?: () => void;
  /** 현재 재생 중인 클립 인덱스 통지 */
  readonly onActiveClipChange?: (idx: number) => void;
  /** 컨테이너 내부 커스텀 오버레이 */
  readonly children?: React.ReactNode;
}

/**
 * 끊김(Flicker)·크기 점프 0px 듀얼-버퍼 심리스 3D 시네마틱 플레이어
 * - AI 워터마크 억지 크롭(scale-[1.16]) 전면 폐기 → 영상·정지 이미지 100% 동일 풀프레임(scale-100) 고정
 * - 모든 클립을 DOM에 동시 프리로드하고 opacity 크로스페이드(320ms)로 전환해 검은 프레임 0ms 달성
 * - Veo 3.1 네이티브 48kHz 오케스트라·효과음 오디오 자동 재생 (브라우저 정책 차단 시 안전 음소거 폴백)
 */
export function SeamlessCinematicPlayer({
  clips,
  idleLoopUrl = null,
  posterUrl,
  alt,
  playEntrance,
  motionEnabled,
  replayKey = 0,
  enableNativeAudio = true,
  playbackRate = 1.0,
  loopLast = false,
  onEntranceComplete,
  onActiveClipChange,
  children,
}: SeamlessCinematicPlayerProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [phase, setPhase] = useState<"ENTRANCE" | "ENTRANCE_HOLD" | "IDLE" | "STILL">(() =>
    playEntrance && motionEnabled && clips.length > 0
      ? "ENTRANCE"
      : motionEnabled && idleLoopUrl
        ? "IDLE"
        : "STILL"
  );
  const [audioMuted, setAudioMuted] = useState<boolean>(
    () => !enableNativeAudio || soundEngine.isMuted()
  );
  const [failed, setFailed] = useState(false);

  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const idleRef = useRef<HTMLVideoElement | null>(null);
  const clipsKey = clips.join("|");

  // 무장 전환 또는 다시보기 시 처음부터 부드럽게 재시작
  useEffect(() => {
    setFailed(false);
    setActiveIdx(0);
    if (playEntrance && motionEnabled && clips.length > 0) {
      setPhase("ENTRANCE");
    } else if (motionEnabled && idleLoopUrl) {
      setPhase("IDLE");
    } else {
      setPhase("STILL");
    }
  }, [clipsKey, playEntrance, motionEnabled, replayKey, idleLoopUrl, clips.length]);

  useEffect(() => {
    onActiveClipChange?.(activeIdx);
  }, [activeIdx, onActiveClipChange]);

  // 현재 활성 클립 재생 + 다음 클립 0초 사전 버퍼 대기
  useEffect(() => {
    if (phase !== "ENTRANCE" || failed || clips.length === 0) return;

    const currentVid = videoRefs.current[activeIdx];
    const nextVid = videoRefs.current[activeIdx + 1];

    if (nextVid) {
      nextVid.pause();
      try {
        nextVid.currentTime = 0;
      } catch {
        // 메타데이터 로드 전 무시
      }
    }

    if (!currentVid) return;
    currentVid.playbackRate = playbackRate;
    currentVid.muted = audioMuted;
    try {
      currentVid.currentTime = 0;
    } catch {
      // 무시
    }

    const playPromise = currentVid.play();
    if (playPromise) {
      playPromise.catch(() => {
        // 브라우저 자동재생 정책으로 유성 재생이 막힌 경우 음소거 폴백으로 무조건 부드럽게 재생
        currentVid.muted = true;
        setAudioMuted(true);
        void currentVid.play().catch(() => {
          setFailed(true);
          setPhase("STILL");
        });
      });
    }
  }, [phase, activeIdx, replayKey, clipsKey, playbackRate, audioMuted, failed, clips.length]);

  // 대기 루프 재생 관리
  useEffect(() => {
    const idleVid = idleRef.current;
    if (!idleVid) return;
    if (phase === "IDLE" && motionEnabled && idleLoopUrl) {
      idleVid.muted = true;
      void idleVid.play().catch(() => {
        // 폴백: 정지 이미지 유지
      });
    } else {
      idleVid.pause();
    }
  }, [phase, motionEnabled, idleLoopUrl]);

  const handleClipEnded = (endedIdx: number) => {
    if (endedIdx !== activeIdx) return;
    if (endedIdx + 1 < clips.length) {
      setActiveIdx(endedIdx + 1);
      return;
    }
    if (loopLast) {
      const v = videoRefs.current[endedIdx];
      if (v) {
        v.currentTime = 0;
        void v.play().catch(() => {});
      }
      return;
    }
    if (motionEnabled && idleLoopUrl) {
      setPhase("IDLE");
    } else {
      // 핵심: 9:16 영상 종료 후 3:4 정지 이미지로 교체하지 않고 마지막 프레임에 그대로 정지 홀드 → 0.00px 크기 점프!
      setPhase("ENTRANCE_HOLD");
    }
    onEntranceComplete?.();
  };

  const toggleClipAudio = () => {
    const nextMuted = !audioMuted;
    setAudioMuted(nextMuted);
    const v = videoRefs.current[activeIdx];
    if (v) {
      v.muted = nextMuted;
      if (!nextMuted && v.paused && phase === "ENTRANCE") {
        void v.play().catch(() => {});
      }
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0D1016]">
      {/* 베이스 레이어: 최종 무크롭 풀프레임 일러스트 (영상 종료 시 0px 점프 없이 완벽 안착) */}
      {posterUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={posterUrl}
          alt={alt}
          className="absolute inset-0 h-full w-full object-cover object-[50%_18%]"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-slate-800 to-stone-950 text-6xl font-black text-amber-200/40">
          {alt}
        </div>
      )}

      {/* 대기 루프 레이어 (있을 경우 동일 풀프레임 object-cover object-center) */}
      {idleLoopUrl && motionEnabled && (
        <video
          ref={idleRef}
          src={idleLoopUrl}
          poster={posterUrl ?? undefined}
          loop
          muted
          playsInline
          preload="auto"
          className={`absolute inset-0 h-full w-full object-cover object-[50%_18%] transition-opacity duration-500 ${
            phase === "IDLE" ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        />
      )}

      {/* 듀얼/멀티 버퍼 3D 시네마틱 클립 레이어 (DOM 파괴 없이 opacity 300ms 크로스페이드 + 마지막 프레임 0px 홀드!) */}
      {!failed &&
        motionEnabled &&
        clips.map((src, i) => {
          const isVisible =
            (phase === "ENTRANCE" || phase === "ENTRANCE_HOLD") && activeIdx === i;
          return (
            <video
              key={src}
              ref={(el) => {
                videoRefs.current[i] = el;
              }}
              src={src}
              poster={i === 0 ? (posterUrl ?? undefined) : undefined}
              playsInline
              preload="auto"
              muted={audioMuted}
              onEnded={() => handleClipEnded(i)}
              onError={() => {
                setFailed(true);
                setPhase("STILL");
              }}
              className={`absolute inset-0 h-full w-full object-cover object-[50%_18%] transition-opacity duration-300 ${
                isVisible ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            />
          );
        })}

      {/* 시네마틱 네이티브 오디오 빠른 토글 버튼 (등장 연출 재생 중에만 노출) */}
      {phase === "ENTRANCE" && enableNativeAudio && clips.length > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleClipAudio();
          }}
          title={audioMuted ? "시네마틱 오케스트라 사운드 켜기" : "시네마틱 사운드 음소거"}
          className="absolute bottom-3 right-3 z-20 flex h-7 w-7 items-center justify-center rounded-full border border-amber-300/60 bg-black/70 text-amber-200 shadow backdrop-blur-xs transition hover:bg-amber-950/90"
        >
          {audioMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>
      )}

      {children}
    </div>
  );
}
