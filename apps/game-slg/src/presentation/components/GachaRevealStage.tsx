"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FastForward, Flame, RotateCcw, Shield, Sparkles, Star, Volume2, VolumeX } from "lucide-react";
import type { GachaPullItemDto } from "@/application/use-cases/progression.use-cases";
import type { GeneralEntity } from "@/domain/entities/game-models";
import { GENERAL_SUMMON_QUOTES } from "@/domain/services/gacha-policy";
import {
  buildGachaAutoFlipSchedule,
  resolvePullAgainLabel,
} from "@/domain/services/gacha-reveal-choreography";
import {
  resolveGeneralEntranceClips,
  resolveGeneralMotionVideoUrl,
  resolveGeneralPortraitUrl,
} from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import { SeamlessCinematicPlayer } from "./SeamlessCinematicPlayer";

const FACTION_ICON: Readonly<
  Record<GeneralEntity["faction"], { src: string; label: string; badge: string }>
> = {
  WEI: { src: "/assets/ui/factions/faction-wei.svg", label: "위", badge: "from-blue-900 to-blue-950 border-blue-400/70 text-blue-200" },
  SHU: { src: "/assets/ui/factions/faction-shu.svg", label: "촉", badge: "from-emerald-900 to-emerald-950 border-emerald-400/70 text-emerald-200" },
  WU: { src: "/assets/ui/factions/faction-wu.svg", label: "오", badge: "from-red-900 to-red-950 border-red-400/70 text-red-200" },
  QUN: { src: "/assets/ui/factions/faction-qun.svg", label: "군", badge: "from-purple-900 to-purple-950 border-purple-400/70 text-purple-200" },
};

const GACHA_CINEMATIC_URLS = {
  LEGENDARY: "/assets/gacha/GACHA_LEGENDARY.mp4",
  STANDARD: "/assets/gacha/GACHA_STANDARD.mp4",
} as const;

function getBestTroopIcon(general: GeneralEntity): string {
  const entries = Object.entries(general.aptitudes);
  const sEntry = entries.find(([, grade]) => grade === "S") ?? entries[0];
  const key = sEntry?.[0] ?? "CAVALRY";
  if (key === "SHIELD") return "/assets/ui/units/unit-shield.svg";
  if (key === "ARCHER") return "/assets/ui/units/unit-archer.svg";
  if (key === "SPEAR") return "/assets/ui/units/unit-spear.svg";
  if (key === "SIEGE") return "/assets/ui/units/unit-siege.svg";
  return "/assets/ui/units/unit-cavalry.svg";
}

type RevealPhase = "CINEMATIC" | "CUTIN" | "BOARD";

interface GachaRevealStageProps {
  readonly items: ReadonlyArray<GachaPullItemDto>;
  readonly triggeredPity: boolean;
  readonly isSimulation: boolean;
  readonly onDone: () => void;
  readonly forceFakeOut?: boolean;
  readonly fastMode?: boolean;
  readonly remainToPity?: number;
  readonly onPullAgain?: () => void;
}

/**
 * AAA 3D 시네마틱 주점 등용 연출 스테이지 v2
 * - SVG 봉인/유성/균열 전면 폐기 → Google Flow 3D CGI 소환 시네마틱 + 클래식 오케스트라 사운드
 * - 원본 풀프레임 무크롭(scale-100) + 듀얼버퍼 SeamlessCinematicPlayer로 크기 점프·깜빡임 0px
 */
export function GachaRevealStage({
  items,
  triggeredPity,
  isSimulation,
  onDone,
  forceFakeOut = false,
  fastMode = false,
  remainToPity,
  onPullAgain,
}: GachaRevealStageProps) {
  const maxRarity = useMemo(() => Math.max(...items.map((i) => i.general.rarity), 3), [items]);
  const hasFiveStar = maxRarity >= 5;
  const fiveStarItems = useMemo(() => items.filter((i) => i.general.rarity >= 5), [items]);

  const [phase, setPhase] = useState<RevealPhase>(() => {
    if (fastMode) return "BOARD";
    if (typeof window !== "undefined" && !hasFiveStar) {
      try {
        const raw = window.localStorage.getItem("posmul_slg_ui_options_v1");
        if (raw && (JSON.parse(raw) as { autoSkipWeakAnim?: boolean }).autoSkipWeakAnim) {
          return "BOARD";
        }
      } catch {
        // 기본값 유지
      }
    }
    return "CINEMATIC";
  });

  const [cutinIdx, setCutinIdx] = useState(0);
  const [flipped, setFlipped] = useState<boolean[]>(() => items.map(() => false));
  const flippedRef = useRef<boolean[]>(flipped);
  const [burstMap, setBurstMap] = useState<Readonly<Record<number, number>>>({});
  const [boardShake, setBoardShake] = useState(false);
  const [boardCutin, setBoardCutin] = useState<GachaPullItemDto | null>(null);
  const [videoMuted, setVideoMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [fakeOutStage, setFakeOutStage] = useState<"PURPLE" | "REVERSAL" | "NONE">(
    forceFakeOut && hasFiveStar ? "PURPLE" : "NONE"
  );
  const summonVideoRef = useRef<HTMLVideoElement | null>(null);
  const autoFlipTimersRef = useRef<number[]>([]);

  const clearAutoFlipTimers = useCallback(() => {
    for (const id of autoFlipTimersRef.current) {
      window.clearTimeout(id);
    }
    autoFlipTimersRef.current = [];
  }, []);

  useEffect(() => {
    flippedRef.current = flipped;
  }, [flipped]);

  const advanceFromCinematic = useCallback(() => {
    if (fiveStarItems.length > 0) {
      setCutinIdx(0);
      setPhase("CUTIN");
      soundEngine.playFanfare(true);
      soundEngine.playTreasureDrop();
    } else {
      setPhase("BOARD");
      soundEngine.playLevelupChime();
    }
  }, [fiveStarItems.length]);

  // 역전(Fake-out) 연출: 1.15초 보라빛 페이크 → 강진 + 황금 균열 섬광 + 성벽 파쇄음!
  useEffect(() => {
    if (phase !== "CINEMATIC" || fakeOutStage !== "PURPLE") return;
    const t = window.setTimeout(() => {
      setFakeOutStage("REVERSAL");
      if (!soundEngine.isMuted()) {
        soundEngine.playWallBreach();
        soundEngine.playWarDrum();
      }
    }, 1150);
    return () => window.clearTimeout(t);
  }, [phase, fakeOutStage]);

  // 소환 시네마틱 시작 시 메인 BGM 자동 덕킹 + 전고 임팩트 + 네이티브 오케스트라 오디오 재생
  useEffect(() => {
    if (phase !== "CINEMATIC") {
      soundEngine.setCinematicDucking(false);
      return;
    }
    soundEngine.setCinematicDucking(true);
    if (!soundEngine.isMuted() && hasFiveStar && fakeOutStage === "NONE") {
      soundEngine.playWarDrum();
    }
    const v = summonVideoRef.current;
    if (!v) return;
    v.muted = soundEngine.isMuted();
    setVideoMuted(v.muted);
    v.currentTime = 0;
    const p = v.play();
    if (p) {
      p.catch(() => {
        v.muted = true;
        setVideoMuted(true);
        void v.play().catch(() => advanceFromCinematic());
        if (!soundEngine.isMuted()) {
          soundEngine.playGachaSummonEpic();
        }
      });
    }
    return () => {
      soundEngine.setCinematicDucking(false);
      soundEngine.stopGachaPreview();
    };
  }, [phase, advanceFromCinematic, hasFiveStar, fakeOutStage]);

  const triggerCardBurst = useCallback((idx: number, isFiveStar: boolean) => {
    const stamp = Date.now();
    setBurstMap((prev) => ({ ...prev, [idx]: stamp }));
    if (isFiveStar) {
      setBoardShake(true);
      const shakeId = window.setTimeout(() => setBoardShake(false), 420);
      autoFlipTimersRef.current.push(shakeId);
    }
  }, []);

  // BOARD 진입 시 영웅패 자동 순차 뒤집기 (도미노 연출 + 4★/5★ 텐션 템포 & 섬광·사운드)
  useEffect(() => {
    if (phase !== "BOARD") return;
    if (flippedRef.current.every(Boolean)) return;
    clearAutoFlipTimers();
    const schedule = buildGachaAutoFlipSchedule(
      items.map((it) => it.general.rarity),
      { fastMode }
    );
    for (const step of schedule) {
      if (flippedRef.current[step.index]) continue;
      const tid = window.setTimeout(() => {
        if (flippedRef.current[step.index]) return;
        const next = flippedRef.current.map((v, i) => (i === step.index ? true : v));
        flippedRef.current = next;
        setFlipped(next);
        triggerCardBurst(step.index, step.impact === "LEGENDARY");
        if (step.impact === "LEGENDARY") {
          soundEngine.playFanfare(true);
          soundEngine.playTreasureDrop();
        } else if (step.impact === "EPIC") {
          soundEngine.playLevelupChime();
        } else {
          soundEngine.playClick();
        }
      }, step.delayMs);
      autoFlipTimersRef.current.push(tid);
    }
    return () => clearAutoFlipTimers();
  }, [phase, items, fastMode, clearAutoFlipTimers, triggerCardBurst]);

  const skipToBoard = useCallback(() => {
    clearAutoFlipTimers();
    soundEngine.stopGachaPreview();
    soundEngine.setCinematicDucking(false);
    const allOpen = items.map(() => true);
    flippedRef.current = allOpen;
    setFlipped(allOpen);
    setPhase("BOARD");
    if (hasFiveStar) {
      soundEngine.playFanfare(true);
    } else {
      soundEngine.playLevelupChime();
    }
  }, [clearAutoFlipTimers, items, hasFiveStar]);

  const handleNextCutin = useCallback(() => {
    if (cutinIdx + 1 < fiveStarItems.length) {
      setCutinIdx((v) => v + 1);
      soundEngine.playFanfare(true);
      soundEngine.playTreasureDrop();
    } else {
      setPhase("BOARD");
    }
  }, [cutinIdx, fiveStarItems.length]);

  const flipCard = (idx: number) => {
    if (flippedRef.current[idx]) {
      const target = items[idx];
      if (target && target.general.rarity >= 5) {
        setBoardCutin(target);
        soundEngine.playFanfare(true);
      }
      return;
    }
    const item = items[idx];
    if (!item) return;
    const next = flippedRef.current.map((v, i) => (i === idx ? true : v));
    flippedRef.current = next;
    setFlipped(next);
    triggerCardBurst(idx, item.general.rarity >= 5);
    if (item.general.rarity >= 5) {
      soundEngine.playFanfare(true);
      soundEngine.playTreasureDrop();
      setBoardCutin(item);
    } else if (item.general.rarity === 4) {
      soundEngine.playLevelupChime();
    } else {
      soundEngine.playClick();
    }
  };

  const revealAll = useCallback(() => {
    clearAutoFlipTimers();
    const allOpen = items.map(() => true);
    flippedRef.current = allOpen;
    setFlipped(allOpen);
    if (hasFiveStar) {
      soundEngine.playWallBreach();
      soundEngine.playFanfare(true);
    } else {
      soundEngine.playLevelupChime();
    }
  }, [clearAutoFlipTimers, items, hasFiveStar]);

  // Space / Enter 키로 시네마틱·컷인·자동 공개 즉시 진행
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      if (phase === "CINEMATIC") {
        advanceFromCinematic();
      } else if (phase === "CUTIN") {
        handleNextCutin();
      } else if (boardCutin) {
        setBoardCutin(null);
      } else if (!flippedRef.current.every(Boolean)) {
        revealAll();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, boardCutin, advanceFromCinematic, handleNextCutin, revealAll]);

  const activeCutin: GachaPullItemDto | null =
    phase === "CUTIN" ? (fiveStarItems[cutinIdx] ?? null) : boardCutin;

  const summonVideoUrl =
    fakeOutStage === "PURPLE"
      ? GACHA_CINEMATIC_URLS.STANDARD
      : hasFiveStar
        ? GACHA_CINEMATIC_URLS.LEGENDARY
        : GACHA_CINEMATIC_URLS.STANDARD;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-[#05070B]">
      {/* 상단 고정 스킵 / 닫기 바 */}
      <div className="absolute left-0 right-0 top-0 z-40 flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="rounded border border-amber-400/45 bg-black/70 px-2.5 py-1 text-[11px] font-bold tracking-wider text-amber-200 backdrop-blur-xs">
            {isSimulation ? "시뮬레이션 소환" : "천명 명장 등용"}
          </span>
          {triggeredPity && (
            <span className="rounded bg-amber-500/35 px-2 py-1 text-[11px] font-black text-amber-200">
              ★ 천장 확정
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {phase === "CINEMATIC" && (
            <button
              type="button"
              onClick={() => {
                const v = summonVideoRef.current;
                const next = !videoMuted;
                setVideoMuted(next);
                if (v) v.muted = next;
              }}
              className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-black/70 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-950/80"
            >
              {videoMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {videoMuted ? "오케스트라 켜기" : "사운드 ON"}
            </button>
          )}
          {phase !== "BOARD" && (
            <button
              type="button"
              onClick={skipToBoard}
              className="inline-flex items-center gap-1 rounded-full border border-slate-500/50 bg-black/70 px-3.5 py-1.5 text-xs font-bold text-slate-200 hover:border-amber-400 hover:text-amber-200"
            >
              <FastForward className="h-3.5 w-3.5" />
              스킵
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.stopGachaPreview();
              soundEngine.setCinematicDucking(false);
              onDone();
            }}
            className="rounded-full border border-slate-600/60 bg-black/70 px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
          >
            닫기
          </button>
        </div>
      </div>

      {/* ============================================================
          PHASE 1: Google Flow 3D CGI 천명 소환 시네마틱 + 보라→황금 역전 연출
         ============================================================ */}
      {phase === "CINEMATIC" && (
        <div
          onClick={advanceFromCinematic}
          className={`relative flex h-full w-full cursor-pointer items-center justify-center overflow-hidden bg-black ${
            fakeOutStage === "REVERSAL"
              ? "animate-gacha-shake-hard"
              : hasFiveStar && fakeOutStage === "NONE"
                ? "animate-gacha-shake-soft"
                : ""
          }`}
        >
          {/* 영화 레터박스 */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-10 bg-gradient-to-b from-black to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-24 bg-gradient-to-t from-black via-black/60 to-transparent" />

          {/* 역전 페이크아웃 보라빛 장막 → 황금 섬광 파쇄 */}
          {fakeOutStage === "PURPLE" && (
            <div className="pointer-events-none absolute inset-0 z-10 bg-radial from-purple-600/25 via-purple-950/20 to-black/50 transition-opacity duration-500" />
          )}
          {fakeOutStage === "REVERSAL" && (
            <>
              <div className="animate-flash-burst pointer-events-none absolute inset-0 z-30 bg-gradient-to-r from-amber-200/80 via-yellow-100/95 to-amber-300/80" />
              <div className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.38)_0%,rgba(245,158,11,0.12)_45%,transparent_75%)]" />
            </>
          )}

          {/* 3D 시네마틱 영상 (원본 풀프레임 무크롭 유지) */}
          <video
            ref={summonVideoRef}
            src={summonVideoUrl}
            autoPlay
            playsInline
            preload="auto"
            muted={videoMuted}
            onEnded={advanceFromCinematic}
            onError={advanceFromCinematic}
            className={`h-full max-h-[92vh] w-auto max-w-full rounded-sm object-contain transition-shadow duration-300 ${
              fakeOutStage === "PURPLE"
                ? "shadow-[0_0_110px_rgba(168,85,247,0.45)]"
                : "shadow-[0_0_120px_rgba(245,158,11,0.42)]"
            }`}
          />

          <div className="pointer-events-none absolute bottom-7 inset-x-0 z-30 flex flex-col items-center text-center">
            {fakeOutStage === "REVERSAL" && (
              <span className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-500/30 px-3 py-0.5 text-xs font-black tracking-widest text-amber-100 shadow-[0_0_20px_rgba(251,191,36,0.8)]">
                ⚡ 천명 역전! 5★ 강림!
              </span>
            )}
            <p
              className={`font-serif text-lg font-black tracking-[0.26em] drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)] sm:text-xl ${
                fakeOutStage === "PURPLE" ? "text-purple-200" : "text-[#FFF4D1]"
              }`}
            >
              {fakeOutStage === "PURPLE"
                ? "보라빛 기운이 감돈다..."
                : fakeOutStage === "REVERSAL"
                  ? "★ 황금빛으로 천명이 뒤집힌다 ★"
                  : hasFiveStar
                    ? "★ 천명이 황금빛으로 강림한다 ★"
                    : "천명의 별빛이 내려온다..."}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-amber-200/80">
              클릭하여 즉시 공개
            </p>
          </div>
        </div>
      )}

      {/* ============================================================
          PHASE 2: 5★ 명장 3:4 AAA 풀스크린 강림 컷인 (후광 선버스트 + 섬광 + NEW/천장 인장)
         ============================================================ */}
      {activeCutin && (
        <div
          key={`${activeCutin.general.code}-${cutinIdx}`}
          onClick={() => (phase === "CUTIN" ? handleNextCutin() : setBoardCutin(null))}
          className="fixed inset-0 z-30 flex cursor-pointer items-center justify-center overflow-hidden bg-black/92 p-4"
        >
          {/* 진입 황금 섬광 + 회전 선버스트 후광 */}
          <div className="animate-flash-burst pointer-events-none fixed inset-0 z-40 bg-gradient-to-tr from-amber-200/75 via-yellow-50/90 to-amber-300/75" />
          <div
            className="animate-sunburst-spin pointer-events-none fixed h-[110vmax] w-[110vmax] opacity-25"
            style={{
              background:
                "repeating-conic-gradient(from 0deg, rgba(251,191,36,0.55) 0deg 8deg, transparent 8deg 24deg)",
            }}
          />

          <div className="pointer-events-none fixed left-0 right-0 top-0 z-40 h-7 bg-black" />
          <div className="pointer-events-none fixed bottom-0 left-0 right-0 z-40 h-7 bg-black" />

          <div className="animate-cutin relative z-10 grid w-full max-w-3xl grid-cols-1 items-center gap-6 rounded-2xl border-2 border-amber-400/85 bg-gradient-to-br from-stone-900/95 via-[#131720]/96 to-black p-5 shadow-[0_0_120px_rgba(245,158,11,0.55)] sm:grid-cols-[270px_1fr] sm:p-7">
            {/* 좌측: 3:4 원본 풀프레임 3D 등장 시네마틱 (크기 점프 0px!) */}
            <div className="relative mx-auto aspect-[3/4] w-60 overflow-hidden rounded-xl border-2 border-amber-300 shadow-[0_0_45px_rgba(250,204,21,0.55)] sm:w-full">
              <SeamlessCinematicPlayer
                clips={resolveGeneralEntranceClips(activeCutin.general)}
                idleLoopUrl={resolveGeneralMotionVideoUrl(activeCutin.general)}
                posterUrl={resolveGeneralPortraitUrl(activeCutin.general)}
                alt={activeCutin.general.name}
                playEntrance={true}
                motionEnabled={true}
                enableNativeAudio={true}
                playbackRate={1.0}
              >
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 to-transparent" />
                <div className="pointer-events-none absolute inset-x-2 bottom-8 z-10 flex justify-center">
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-amber-300/80 bg-[#201308]/90 px-2.5 py-0.5 font-serif text-[11px] font-black tracking-widest text-[#FFF3D1] shadow-lg">
                    <Flame className="h-3 w-3 text-amber-300" />
                    {activeCutin.general.skillName}
                  </span>
                </div>
                <div className="absolute left-2 top-2 flex items-center gap-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={FACTION_ICON[activeCutin.general.faction].src}
                    alt={FACTION_ICON[activeCutin.general.faction].label}
                    className="h-8 w-8 drop-shadow"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getBestTroopIcon(activeCutin.general)}
                    alt="주력 병종"
                    className="h-8 w-8 drop-shadow"
                  />
                </div>
                <div className="absolute bottom-2 left-2 right-2 flex items-center justify-center gap-0.5">
                  {Array.from({ length: activeCutin.general.rarity }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-amber-300 text-amber-300 drop-shadow" />
                  ))}
                </div>
              </SeamlessCinematicPlayer>
            </div>

            {/* 우측: 명장 정보 · 4대 스탯 · 고유 전법 · 대사 */}
            <div className="text-left">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/75 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-black tracking-wider text-amber-200">
                  <Sparkles className="h-3 w-3" />
                  5★ 명장 강림
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-black tracking-wider ${
                    activeCutin.isDuplicate
                      ? "border-sky-400/70 bg-sky-500/20 text-sky-200"
                      : "border-emerald-400/80 bg-emerald-500/25 text-emerald-200"
                  }`}
                >
                  {activeCutin.isDuplicate ? "돌파 +1" : "NEW"}
                </span>
                {triggeredPity && (
                  <span className="rounded-full border border-amber-300 bg-gradient-to-r from-amber-600/80 to-yellow-500/80 px-2 py-0.5 text-[10px] font-black text-black">
                    ★ 천장 확정
                  </span>
                )}
                {phase === "CUTIN" && fiveStarItems.length > 1 && (
                  <span className="ml-auto rounded-full border border-slate-600/70 bg-black/60 px-2 py-0.5 text-[10px] font-bold tabular-nums text-amber-200">
                    {cutinIdx + 1} / {fiveStarItems.length}
                  </span>
                )}
              </div>

              <h3 className="mt-3 text-4xl font-black tracking-tight text-white">
                {activeCutin.general.name}
              </h3>
              <p className="mt-1 text-sm font-bold text-amber-300">
                고유 전법 · [{activeCutin.general.skillName}]
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-amber-400/20 bg-black/45 p-3 text-xs">
                {[
                  { label: "무력", val: activeCutin.general.might, color: "bg-red-500" },
                  { label: "지력", val: activeCutin.general.intellect, color: "bg-sky-400" },
                  { label: "통솔", val: activeCutin.general.leadership, color: "bg-emerald-400" },
                  { label: "속도", val: activeCutin.general.speed, color: "bg-amber-400" },
                ].map((stat) => (
                  <div key={stat.label}>
                    <div className="flex justify-between font-bold">
                      <span className="text-slate-300">{stat.label}</span>
                      <span className="text-white">{stat.val}</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${stat.color}`}
                        style={{ width: `${Math.min(100, stat.val)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <p className="mt-3 rounded-xl border border-amber-400/25 bg-black/50 px-4 py-2.5 text-sm italic text-amber-100">
                &ldquo;
                {GENERAL_SUMMON_QUOTES[activeCutin.general.code] ??
                  "주군의 천하 대업을 위해 이 한 몸 바치겠소!"}
                &rdquo;
              </p>

              <p className="mt-4 text-right text-xs font-semibold text-amber-300/80">
                클릭하여 계속 ▸
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          PHASE 3: 3D 플립 영웅패 공개판 (원본 풀프레임 3:4 카드 그리드)
         ============================================================ */}
      {phase === "BOARD" && (
        <div className={`relative z-20 mx-auto w-full max-w-5xl px-4 ${boardShake ? "animate-gacha-shake-hard" : ""}`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-black text-white sm:text-2xl">등용 영웅패</h2>
                {fiveStarItems.length >= 2 ? (
                  <span className="rounded-full border border-amber-300 bg-gradient-to-r from-amber-600 to-rose-600 px-3 py-0.5 text-xs font-black text-white shadow-[0_0_18px_rgba(251,191,36,0.7)]">
                    🔥 5★ {fiveStarItems.length}장 동시 강림
                  </span>
                ) : fiveStarItems.length === 1 ? (
                  <span className="rounded-full border border-amber-300/80 bg-amber-500/25 px-3 py-0.5 text-xs font-black text-amber-200">
                    ✨ 5★ 명장 획득
                  </span>
                ) : (
                  <span className="rounded-full border border-slate-500/70 bg-slate-800/85 px-3 py-0.5 text-xs font-bold text-slate-200">
                    영웅패 공개
                  </span>
                )}
                {typeof remainToPity === "number" && (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      remainToPity <= 5
                        ? "border-amber-300/80 bg-amber-500/20 text-amber-200"
                        : "border-slate-600/70 bg-black/50 text-slate-300"
                    }`}
                  >
                    천장까지 {remainToPity}회
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                {flipped.every(Boolean)
                  ? "전체 공개 완료 · 5★ 카드 클릭 시 강림 컷인 다시 보기"
                  : "영웅패 자동 순차 공개 중... · 클릭 또는 Space로 즉시 공개"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!flipped.every(Boolean) && (
                <button
                  type="button"
                  onClick={revealAll}
                  className="tactics-btn-gold rounded-lg px-4 py-2 text-xs font-black"
                >
                  즉시 전체 공개 ⚡
                </button>
              )}
              {onPullAgain && (
                <button
                  type="button"
                  onClick={onPullAgain}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/80 bg-gradient-to-r from-amber-900/85 to-rose-900/75 px-4 py-2 text-xs font-black text-amber-100 shadow hover:brightness-115"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {resolvePullAgainLabel(items.length)}
                </button>
              )}
              <button
                type="button"
                onClick={onDone}
                className="rounded-lg border border-slate-600 bg-slate-900/80 px-4 py-2 text-xs font-semibold text-slate-200 hover:text-white"
              >
                확인 완료
              </button>
            </div>
          </div>

          <div
            className={`grid items-stretch gap-3.5 ${
              items.length === 1
                ? "mx-auto max-w-[240px] grid-cols-1"
                : items.length > 5
                  ? "max-h-[70vh] grid-cols-2 overflow-y-auto px-1 py-1 sm:grid-cols-5"
                  : "grid-cols-2 sm:grid-cols-5"
            }`}
          >
            {items.map((item, idx) => {
              const isOpen = flipped[idx] ?? false;
              const is5 = item.general.rarity >= 5;
              const is4 = item.general.rarity === 4;
              const imgUrl = resolveGeneralPortraitUrl(item.general);
              const fac = FACTION_ICON[item.general.faction];

              return (
                <button
                  key={`${item.general.id}-${idx}`}
                  type="button"
                  onClick={() => flipCard(idx)}
                  style={{ animationDelay: `${idx * 70}ms` }}
                  className="animate-card-deal perspective-1000 group relative block aspect-[3/4] w-full text-left focus:outline-none"
                >
                  <div
                    className={`preserve-3d relative h-full w-full transition-[transform,filter] duration-500 ${
                      isOpen ? "rotate-y-180" : "group-hover:brightness-115"
                    }`}
                  >
                    <div
                      className={`backface-hidden absolute inset-0 flex flex-col items-center justify-center rounded-xl border-2 p-3 ${
                        is5
                          ? "animate-gold-pulse border-amber-300 bg-gradient-to-b from-amber-700/70 via-stone-950 to-black"
                          : is4
                            ? "border-purple-400/80 bg-gradient-to-b from-purple-900/70 via-stone-950 to-black shadow-[0_0_24px_rgba(168,85,247,0.4)]"
                            : "border-slate-500/60 bg-gradient-to-b from-slate-800/80 via-stone-950 to-black"
                      }`}
                    >
                      <Shield
                        className={`h-10 w-10 ${
                          is5 ? "text-amber-300" : is4 ? "text-purple-300" : "text-sky-300"
                        }`}
                      />
                      <span
                        className={`mt-3 text-base font-black tracking-widest ${
                          is5 ? "text-amber-200" : is4 ? "text-purple-200" : "text-sky-200"
                        }`}
                      >
                        {is5 ? "★ 전설 ★" : is4 ? "영웅 4★" : "정예 3★"}
                      </span>
                      <span className="mt-1 text-[10px] font-semibold text-amber-200/85">자동 공개 중...</span>
                    </div>

                    <div
                      className={`backface-hidden rotate-y-180 absolute inset-0 overflow-hidden rounded-xl border-2 bg-stone-950 ${
                        is5
                          ? "border-amber-300 shadow-[0_0_32px_rgba(250,204,21,0.6)]"
                          : is4
                            ? "border-purple-400/80 shadow-[0_0_18px_rgba(168,85,247,0.4)]"
                            : "border-slate-500/60"
                      }`}
                    >
                      {burstMap[idx] && (is5 || is4) && (
                        <div
                          key={burstMap[idx]}
                          className={`animate-gacha-flip-burst pointer-events-none absolute inset-0 z-20 rounded-xl ${
                            is5
                              ? "bg-gradient-to-tr from-amber-300/80 via-yellow-100/95 to-amber-400/75"
                              : "bg-gradient-to-tr from-purple-500/55 via-fuchsia-200/65 to-purple-400/50"
                          }`}
                        />
                      )}
                      {imgUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={imgUrl}
                          alt={item.general.name}
                          className="h-full w-full object-cover object-center"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-stone-900 text-2xl font-black text-amber-200">
                          {item.general.name}
                        </div>
                      )}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black via-black/75 to-transparent" />
                      <span
                        className={`absolute left-1.5 top-1.5 rounded border bg-gradient-to-b px-1.5 py-0.5 text-[10px] font-black ${fac.badge}`}
                      >
                        {fac.label}
                      </span>
                      {item.isDuplicate && !isSimulation ? (
                        <span className="absolute right-1.5 top-1.5 rounded bg-emerald-600/95 px-1.5 py-0.5 text-[9px] font-black text-white">
                          돌파★+1
                        </span>
                      ) : (
                        <span className="absolute right-1.5 top-1.5 flex items-center gap-0.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                          <Star className="h-2.5 w-2.5 fill-amber-300" />
                          {item.general.rarity}
                        </span>
                      )}
                      <div className="absolute inset-x-0 bottom-0 p-2.5">
                        <p className="truncate text-sm font-black text-white drop-shadow">
                          {item.general.name}
                        </p>
                        <p className="truncate text-[10px] font-semibold text-amber-300">
                          {item.general.skillName}
                        </p>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
