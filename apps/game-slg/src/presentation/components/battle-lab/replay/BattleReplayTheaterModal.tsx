"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Flame,
  Pause,
  Play,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  buildReplayTimelineV3,
  type CombatV3Result,
  type ReplaySfxHint,
} from "@/domain/services/combat-v2-engine";
import type { TroopType } from "@/domain/value-objects/troop-type";
import { resolveGeneralPortraitUrl } from "@/presentation/assets/portrait-resolver";
import { soundEngine } from "@/presentation/assets/sound-engine";
import { ReplayTopHud } from "./ReplayTopHud";
import { ReplayBattleStage } from "./ReplayBattleStage";

interface BattleReplayTheaterModalProps {
  readonly open: boolean;
  readonly attackerName: string;
  readonly defenderName: string;
  readonly attackerTroopType: TroopType;
  readonly defenderTroopType: TroopType;
  readonly result: CombatV3Result;
  readonly onClose: () => void;
  readonly onSwitchToInfoTab: () => void;
}

type ReplaySpeed = 1 | 2 | 4;

const SPEED_INTERVAL_MS: Readonly<Record<ReplaySpeed, number>> = {
  1: 1100,
  2: 550,
  4: 275,
};

function playFrameSfx(hint: ReplaySfxHint): void {
  if (hint === "SWORD_CLASH") soundEngine.playSwordClash();
  else if (hint === "CATAPULT_HIT") soundEngine.playCatapultHit();
  else if (hint === "HEAL_CHIME") soundEngine.playHealChime();
  else if (hint === "WAR_DRUM") soundEngine.playWarDrum();
  else if (hint === "SHUTDOWN") soundEngine.playShutdownReverse();
}

/**
 * 천하결전식 풀스크린 3vs3 전투 리플레이 극장 모달
 * - 상단 HUD + 좌측 행동순서 레일 + 중앙 3vs3 전장 + 우측 범례 + 하단 컨트롤/실시간 로그/컷인
 */
export function BattleReplayTheaterModal({
  open,
  attackerName,
  defenderName,
  attackerTroopType,
  defenderTroopType,
  result,
  onClose,
  onSwitchToInfoTab,
}: BattleReplayTheaterModalProps) {
  const timeline = useMemo(
    () =>
      buildReplayTimelineV3({
        result,
        attackerTroopType,
        defenderTroopType,
        defenderDisplayName: defenderName,
      }),
    [result, attackerTroopType, defenderTroopType, defenderName]
  );

  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [bestCursor, setBestCursor] = useState(0);
  const logBoxRef = useRef<HTMLDivElement | null>(null);

  // 모달이 열리거나 결과가 바뀌면 0프레임부터 자동 재생 시작
  useEffect(() => {
    if (!open) return;
    setFrameIdx(0);
    setPlaying(true);
    setBestCursor(0);
  }, [open, timeline]);

  // 자동 재생 타이머 (x1 / x2 / x4)
  useEffect(() => {
    if (!open || !playing) return;
    if (frameIdx >= timeline.frames.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setFrameIdx((prev) => Math.min(timeline.frames.length - 1, prev + 1));
    }, SPEED_INTERVAL_MS[speed]);
    return () => window.clearTimeout(timer);
  }, [open, playing, frameIdx, speed, timeline.frames.length]);

  const currentFrame = timeline.frames[frameIdx] ?? timeline.frames[0]!;

  // 프레임 진입 시 SFX 재생 + 하단 실시간 로그 자동 스크롤
  useEffect(() => {
    if (!open) return;
    if (!muted && currentFrame.sfxHint !== "NONE") {
      playFrameSfx(currentFrame.sfxHint);
    }
    const box = logBoxRef.current;
    if (box) {
      box.scrollTop = box.scrollHeight;
    }
  }, [open, frameIdx, muted, currentFrame.sfxHint]);

  // ESC로 닫기
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const lastIdx = timeline.frames.length - 1;
  const maxTurn = result.roundsPlayed;
  const jumpToTurn = (targetTurn: number) => {
    const clamped = Math.max(0, Math.min(maxTurn, targetTurn));
    const idx = timeline.turnStartFrameIndices[clamped];
    if (idx !== undefined) setFrameIdx(idx);
  };

  const jumpNextBestTurn = () => {
    if (timeline.bestTurnMarkers.length === 0) return;
    const nextIdx = bestCursor % timeline.bestTurnMarkers.length;
    const marker = timeline.bestTurnMarkers[nextIdx]!;
    setBestCursor((nextIdx + 1) % timeline.bestTurnMarkers.length);
    setFrameIdx(marker.frameIndex);
  };

  const cycleSpeed = () => {
    setSpeed((prev) => (prev === 1 ? 2 : prev === 2 ? 4 : 1));
  };

  const handleToggleMute = () => {
    const next = soundEngine.toggleMute();
    setMuted(next);
  };

  const recentFrames = timeline.frames.slice(Math.max(0, frameIdx - 12), frameIdx + 1);
  const cutinPortraitUrl = currentFrame.actorCode
    ? resolveGeneralPortraitUrl({ code: currentFrame.actorCode, portraitUrl: null })
    : null;

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-[#070A10] text-slate-100 backdrop-blur-md"
      style={{
        backgroundImage:
          "linear-gradient(180deg, rgba(7,10,16,0.72) 0%, rgba(12,16,24,0.58) 50%, rgba(7,10,16,0.88) 100%), url('/assets/scenes/battle-replay-canyon-bg.jpg')",
        backgroundSize: "cover",
        backgroundPosition: "center 45%",
      }}
    >
      {/* 1. 상단 HUD */}
      <ReplayTopHud
        attackerName={attackerName}
        defenderName={defenderName}
        attackerInitialTroops={timeline.attackerInitialTroops}
        defenderInitialTroops={timeline.defenderInitialTroops}
        frame={currentFrame}
        shutdownTriggered={result.shutdownTriggered}
        onClose={onClose}
      />

      {/* 2·3·4. 좌측 행동 순서 레일 + 중앙 3vs3 전장 + 우측 접이식 범례 */}
      <ReplayBattleStage frame={currentFrame} />

      {/* 5. 하단 컨트롤 & 실시간 동기화 로그 + 시전자 컷인 */}
      <footer className="border-t border-[#BDA06E]/45 bg-[#0C121B]/98 px-3 py-2.5 sm:px-5">
        <div className="mx-auto flex max-w-7xl flex-col gap-2.5 lg:flex-row lg:items-center">
          {/* 좌하단: [정보] / [스킵] */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onSwitchToInfoTab}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-950/70 px-3 py-2 text-xs font-black text-amber-100 hover:bg-amber-900/75"
            >
              <BookOpenText className="h-3.5 w-3.5" />
              정보
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setFrameIdx(lastIdx);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:border-amber-400/60"
            >
              <SkipForward className="h-3.5 w-3.5" />
              스킵
            </button>
          </div>

          {/* 중앙: 실시간 동기화 로그 창 + 시전자 컷인 초상화 */}
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-black/55 px-3 py-2">
            <div ref={logBoxRef} className="h-16 min-w-0 flex-1 space-y-1 overflow-y-auto pr-1 text-[11px]">
              {recentFrames.map((f) => {
                const isLatest = f.index === frameIdx;
                return (
                  <p
                    key={f.index}
                    className={`leading-snug ${
                      isLatest
                        ? f.isBestMoment
                          ? "font-black text-amber-200"
                          : "font-bold text-white"
                        : "text-slate-400"
                    }`}
                  >
                    <span className="mr-1.5 rounded bg-slate-800 px-1 py-px font-mono text-[9.5px] text-amber-300">
                      {f.turn === 0 ? "포진" : `${f.turn}T`}
                    </span>
                    {f.headline}
                  </p>
                );
              })}
            </div>

            {currentFrame.actorName && (
              <div className="hidden shrink-0 items-center gap-2 rounded-lg border border-amber-400/50 bg-amber-950/45 px-2.5 py-1.5 sm:flex">
                <div className="h-11 w-11 overflow-hidden rounded-lg border border-amber-300 bg-slate-900">
                  {cutinPortraitUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={cutinPortraitUrl}
                      alt={currentFrame.actorName}
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-sm font-black text-amber-200">
                      {currentFrame.actorName.slice(0, 1)}
                    </span>
                  )}
                </div>
                <div className="max-w-[110px]">
                  <div className="truncate text-[11px] font-black text-amber-200">
                    {currentFrame.actorName}
                  </div>
                  <div className="truncate text-[9.5px] text-slate-300">
                    {currentFrame.bannerText ?? (currentFrame.actorSide === "ATTACKER" ? "아군 시전" : "적군 시전")}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 우하단: 베스트 턴 · < N번째 턴 > · 재생/정지 · 배속 · 음소거 */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={timeline.bestTurnMarkers.length === 0}
              onClick={jumpNextBestTurn}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-orange-400/70 bg-orange-950/75 px-2.5 py-2 text-[11px] font-black text-orange-100 hover:bg-orange-900/75 disabled:opacity-40"
            >
              <Flame className="h-3.5 w-3.5 text-orange-300" />
              베스트 턴{" "}
              {timeline.bestTurnMarkers.length > 0
                ? `${(bestCursor % timeline.bestTurnMarkers.length) + 1}/${timeline.bestTurnMarkers.length}`
                : "0/0"}
              &gt;&gt;
            </button>

            <div className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900">
              <button
                type="button"
                onClick={() => jumpToTurn(currentFrame.turn - 1)}
                aria-label="이전 턴"
                className="px-2 py-2 text-slate-300 hover:text-amber-200"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="whitespace-nowrap px-1.5 text-[11px] font-black text-amber-200">
                {currentFrame.turn === 0 ? "포진" : `${currentFrame.turn}번째 턴`}
              </span>
              <button
                type="button"
                onClick={() => jumpToTurn(currentFrame.turn + 1)}
                aria-label="다음 턴"
                className="px-2 py-2 text-slate-300 hover:text-amber-200"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (frameIdx >= lastIdx) {
                  setFrameIdx(0);
                  setPlaying(true);
                } else {
                  setPlaying((p) => !p);
                }
              }}
              aria-label={playing ? "일시정지" : "재생"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-amber-400 text-stone-950 hover:brightness-110"
            >
              {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
            </button>

            <button
              type="button"
              onClick={cycleSpeed}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/60 bg-sky-950/75 px-2.5 py-2 font-mono text-xs font-black text-sky-200 hover:bg-sky-900/75"
            >
              <FastForward className="h-3.5 w-3.5" />x{speed}
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? "음소거 해제" : "음소거"}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${
                muted
                  ? "border-rose-400/60 bg-rose-950/70 text-rose-300"
                  : "border-slate-600 bg-slate-900 text-amber-200 hover:border-amber-400"
              }`}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
