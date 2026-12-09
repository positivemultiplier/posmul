"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FastForward, RotateCcw, Sparkles, Star, Swords, Shield, Flame } from "lucide-react";
import type { GachaPullItemDto } from "@/application/use-cases/progression.use-cases";
import type { GeneralEntity } from "@/domain/entities/game-models";
import { GENERAL_SUMMON_QUOTES } from "@/domain/services/gacha-policy";
import {
  resolveGeneralEntranceClips,
  resolveGeneralPortraitUrl,
} from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import { GachaParticleCanvas, type GachaCanvasMode } from "./GachaParticleCanvas";

const FACTION_ICON: Readonly<Record<GeneralEntity["faction"], { src: string; label: string; badge: string }>> = {
  WEI: { src: "/assets/ui/factions/faction-wei.svg", label: "위", badge: "from-blue-900 to-blue-950 border-blue-400/70 text-blue-200" },
  SHU: { src: "/assets/ui/factions/faction-shu.svg", label: "촉", badge: "from-emerald-900 to-emerald-950 border-emerald-400/70 text-emerald-200" },
  WU: { src: "/assets/ui/factions/faction-wu.svg", label: "오", badge: "from-red-900 to-red-950 border-red-400/70 text-red-200" },
  QUN: { src: "/assets/ui/factions/faction-qun.svg", label: "군", badge: "from-purple-900 to-purple-950 border-purple-400/70 text-purple-200" },
};

function resolveBestPortrait(general: GeneralEntity): string | null {
  return resolveGeneralPortraitUrl(general);
}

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

type RevealPhase = "SEAL" | "METEOR" | "FAKEOUT" | "CUTIN" | "BOARD";

interface GachaRevealStageProps {
  readonly items: ReadonlyArray<GachaPullItemDto>;
  readonly triggeredPity: boolean;
  readonly isSimulation: boolean;
  readonly onDone: () => void;
  /** true일 때 5★이 있으면 100% 보라→황금 역전 승급(Fake-Out) 발동 */
  readonly forceFakeOut?: boolean;
  /** 결과 화면에서 바로 다시 뽑기 버튼 연결용 */
  readonly onPullAgain?: () => void;
}

/**
 * 대기업 AAA SLG 스타일 5단계 시네마틱 뽑기 연출 스테이지
 * 1. SEAL    : 황금 봉인 꾹 눌러(Hold) 또는 클릭으로 기 모으기 (Canvas 소용돌이 + 진동 + 북소리)
 * 2. METEOR  : 운명의 빛기둥 낙하 (등급 예고 컬러)
 * 3. FAKEOUT : (5★ 보유 시) 보라색 봉인이 황금 균열과 함께 산산조각 나며 전설로 역전 승급!
 * 4. CUTIN   : 5★ 명장 3:4 AAA 풀스크린 강림 컷인 (영화 레터박스 + 회전 광륜 + 4스탯 게이지)
 * 5. BOARD   : 3D 카드 뒤집기 영웅패 공개판
 */
export function GachaRevealStage({
  items,
  triggeredPity,
  isSimulation,
  onDone,
  forceFakeOut = false,
  onPullAgain,
}: GachaRevealStageProps) {
  const maxRarity = useMemo(() => Math.max(...items.map((i) => i.general.rarity), 3), [items]);
  const hasFiveStar = maxRarity >= 5;
  const shouldFakeOut = useMemo(() => {
    if (!hasFiveStar) return false;
    if (forceFakeOut) return true;
    const sum = items.reduce((acc, it) => acc + it.general.might, 0);
    return sum % 2 === 0;
  }, [hasFiveStar, forceFakeOut, items]);

  const fiveStarItems = useMemo(() => items.filter((i) => i.general.rarity >= 5), [items]);

  const [phase, setPhase] = useState<RevealPhase>(() => {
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
    return "SEAL";
  });
  const [allowShake] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      const raw = window.localStorage.getItem("posmul_slg_ui_options_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as { screenShake?: boolean };
        if (typeof parsed.screenShake === "boolean") return parsed.screenShake;
      }
    } catch {
      // 기본값 유지
    }
    return true;
  });
  const [charge, setCharge] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [fakeoutBroken, setFakeoutBroken] = useState(false);
  const [cutinIdx, setCutinIdx] = useState(0);
  const [cutinClipIdx, setCutinClipIdx] = useState(0);
  const [flipped, setFlipped] = useState<boolean[]>(() => items.map(() => false));
  const [boardCutin, setBoardCutin] = useState<GachaPullItemDto | null>(null);
  const holdTimerRef = useRef<number | null>(null);

  const startMeteorSequence = useCallback(() => {
    setIsHolding(false);
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setCharge(100);
    setPhase("METEOR");
    soundEngine.playWarDrum();
  }, []);

  // SEAL: 꾹 누르기(Hold) 차징 진행
  useEffect(() => {
    if (phase !== "SEAL" || !isHolding) return;
    soundEngine.playWarDrum();
    holdTimerRef.current = window.setInterval(() => {
      setCharge((prev) => {
        const next = prev + 6;
        if (next >= 100) {
          startMeteorSequence();
          return 100;
        }
        return next;
      });
    }, 55);
    return () => {
      if (holdTimerRef.current !== null) {
        window.clearInterval(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    };
  }, [phase, isHolding, startMeteorSequence]);

  // METEOR -> FAKEOUT or CUTIN or BOARD 자동 전환
  useEffect(() => {
    if (phase !== "METEOR") return;
    const t = window.setTimeout(() => {
      if (shouldFakeOut) {
        setFakeoutBroken(false);
        setPhase("FAKEOUT");
        soundEngine.playLastStandHorn();
      } else if (fiveStarItems.length > 0) {
        setCutinIdx(0);
        setPhase("CUTIN");
        soundEngine.playFanfare(true);
      } else {
        setPhase("BOARD");
        soundEngine.playLevelupChime();
      }
    }, 980);
    return () => window.clearTimeout(t);
  }, [phase, shouldFakeOut, fiveStarItems.length]);

  // FAKEOUT: 보라색 정적(0.65s) → 황금 균열 산산조각 폭발(0.85s) → 5★ 강림 컷인!
  useEffect(() => {
    if (phase !== "FAKEOUT") return;
    const t1 = window.setTimeout(() => {
      setFakeoutBroken(true);
      soundEngine.playWallBreach();
    }, 650);
    const t2 = window.setTimeout(() => {
      setCutinIdx(0);
      setPhase("CUTIN");
      soundEngine.playFanfare(true);
    }, 1750);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [phase]);

  const skipToBoard = () => {
    setFlipped(items.map(() => true));
    setPhase("BOARD");
    soundEngine.playLevelupChime();
  };

  const handleNextCutin = () => {
    if (cutinIdx + 1 < fiveStarItems.length) {
      setCutinIdx((v) => v + 1);
      soundEngine.playFanfare(true);
    } else {
      setPhase("BOARD");
      // 1연차에서 5★ 컷인을 이미 봤으면 카드 자동 오픈
      if (items.length === 1) {
        setFlipped([true]);
      }
    }
  };

  const flipCard = (idx: number) => {
    if (flipped[idx]) {
      const target = items[idx];
      if (target && target.general.rarity >= 5) {
        setBoardCutin(target);
        soundEngine.playFanfare(true);
      }
      return;
    }
    const item = items[idx];
    if (!item) return;
    setFlipped((prev) => prev.map((v, i) => (i === idx ? true : v)));
    if (item.general.rarity >= 5) {
      soundEngine.playFanfare(true);
      setBoardCutin(item);
    } else if (item.general.rarity === 4) {
      soundEngine.playLevelupChime();
    } else {
      soundEngine.playClick();
    }
  };

  const revealAll = () => {
    setFlipped(items.map(() => true));
    soundEngine.playFanfare(hasFiveStar);
  };

  // 현재 캔버스 모드 & 예고 색상 결정
  const meteorColor: "GOLD" | "PURPLE" | "BLUE" = shouldFakeOut
    ? "PURPLE"
    : maxRarity >= 5
      ? "GOLD"
      : maxRarity === 4
        ? "PURPLE"
        : "BLUE";

  const canvasMode: GachaCanvasMode =
    phase === "SEAL"
      ? "CHARGE"
      : phase === "METEOR"
        ? "METEOR"
        : phase === "FAKEOUT" && fakeoutBroken
          ? "FAKEOUT_SHATTER"
          : maxRarity >= 5
            ? "AMBIENT_GOLD"
            : maxRarity === 4
              ? "AMBIENT_PURPLE"
              : "AMBIENT_BLUE";

  const activeCutin: GachaPullItemDto | null =
    phase === "CUTIN" ? (fiveStarItems[cutinIdx] ?? null) : boardCutin;

  return (
    <div
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-[#080B10]/96 backdrop-blur-md ${
        !allowShake
          ? ""
          : phase === "SEAL" && isHolding
            ? "animate-gacha-shake-soft"
            : phase === "METEOR" || (phase === "FAKEOUT" && fakeoutBroken)
              ? "animate-gacha-shake-hard"
              : ""
      }`}
    >
      {/* 배경 방사형 빛 & Canvas 파티클 */}
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          phase === "FAKEOUT" && !fakeoutBroken
            ? "bg-[radial-gradient(circle_at_center,rgba(168,85,247,0.28),transparent_65%)]"
            : maxRarity >= 5 && phase !== "SEAL" && phase !== "METEOR"
              ? "bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.28),transparent_68%)]"
              : "bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.14),transparent_65%)]"
        }`}
      />
      <GachaParticleCanvas
        mode={canvasMode}
        intensity={phase === "SEAL" ? Math.max(20, charge) : 85}
        tierColor={phase === "FAKEOUT" && fakeoutBroken ? "GOLD" : meteorColor}
      />

      {/* 상단 고정 스킵 / 닫기 바 */}
      <div className="absolute left-0 right-0 top-0 z-30 flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="rounded border border-amber-400/40 bg-amber-950/60 px-2.5 py-1 text-[11px] font-bold tracking-wider text-amber-200">
            {isSimulation ? "시뮬레이션 소환" : "명장 등용"}
          </span>
          {triggeredPity && (
            <span className="rounded bg-amber-500/30 px-2 py-1 text-[11px] font-black text-amber-200">
              ★ 30회 천장 확정
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {phase !== "BOARD" && (
            <button
              type="button"
              onClick={skipToBoard}
              className="inline-flex items-center gap-1 rounded-full border border-slate-500/50 bg-black/60 px-3.5 py-1.5 text-xs font-bold text-slate-200 hover:border-amber-400 hover:text-amber-200"
            >
              <FastForward className="h-3.5 w-3.5" />
              스킵
            </button>
          )}
          <button
            type="button"
            onClick={onDone}
            className="rounded-full border border-slate-600/60 bg-black/60 px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
          >
            닫기
          </button>
        </div>
      </div>

      {/* ============================================================
          PHASE 1: 인터랙티브 봉인 해제 (꾹 눌러 차징 OR 원클릭 즉시 소환)
         ============================================================ */}
      {phase === "SEAL" && (
        <div className="relative z-20 flex flex-col items-center px-4 text-center">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.28em] text-amber-300/90">
            IMPERIAL SUMMON SEAL
          </p>
          <h2 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
            전장의 봉인을 해제하세요
          </h2>
          <p className="mt-1.5 text-xs text-slate-300">
            인장을 <strong className="text-amber-300">꾹 눌러 기를 모으거나</strong> 아래 버튼으로 즉시 소환합니다
          </p>

          {/* 인터랙티브 황금 룬 인장 */}
          <button
            type="button"
            onPointerDown={() => setIsHolding(true)}
            onPointerUp={() => {
              if (charge < 100) startMeteorSequence();
            }}
            onPointerLeave={() => {
              if (isHolding) setIsHolding(false);
            }}
            className="group relative mt-8 flex h-56 w-56 select-none items-center justify-center rounded-full focus:outline-none"
          >
            {/* 외곽 회전 룬 링 */}
            <div
              className="absolute inset-0 rounded-full border-2 border-dashed border-amber-400/60 transition-transform"
              style={{ animation: `spin ${isHolding ? "2.4s" : "14s"} linear infinite` }}
            />
            {/* 차징 원형 프로그레스 SVG */}
            <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                stroke="#FACC15"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${(charge / 100) * 276.4} 276.4`}
              />
            </svg>
            {/* 중앙 옥새 코어 */}
            <div
              className={`flex h-36 w-36 flex-col items-center justify-center rounded-full border-2 border-amber-300/90 bg-gradient-to-br from-amber-900/90 via-stone-900 to-black shadow-[0_0_55px_rgba(245,158,11,0.45)] transition-transform duration-150 ${
                isHolding ? "scale-95 shadow-[0_0_95px_rgba(250,204,21,0.85)]" : "group-hover:scale-105"
              }`}
            >
              <Swords className="h-12 w-12 text-amber-300 drop-shadow-[0_0_12px_rgba(250,204,21,0.9)]" />
              <span className="mt-2 text-xs font-black tracking-widest text-amber-200">
                {isHolding ? `기운 응축 ${charge}%` : "HOLD / TAP"}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={startMeteorSequence}
            className="tactics-btn-gold mt-8 rounded-full px-7 py-2.5 text-sm font-black tracking-wider"
          >
            즉시 천명 내리기 ⚡
          </button>
        </div>
      )}

      {/* ============================================================
          PHASE 2: 운명의 유성/빛기둥 강타
         ============================================================ */}
      {phase === "METEOR" && (
        <div className="relative z-20 flex flex-col items-center justify-center text-center">
          <div className="pointer-events-none fixed inset-0 animate-flash-burst bg-white/40" />
          <div
            className={`h-24 w-24 animate-ping rounded-full ${
              meteorColor === "GOLD"
                ? "bg-amber-400/70"
                : meteorColor === "PURPLE"
                  ? "bg-purple-500/70"
                  : "bg-sky-400/70"
            }`}
          />
          <p className="mt-8 text-lg font-black tracking-[0.3em] text-white drop-shadow">
            천명이 내려온다...
          </p>
        </div>
      )}

      {/* ============================================================
          PHASE 3: 😱 도파민 끝판왕 — 보라(4★) → 황금(5★) 역전 승급 깨짐!
         ============================================================ */}
      {phase === "FAKEOUT" && (
        <div className="relative z-20 flex flex-col items-center justify-center text-center">
          {fakeoutBroken && (
            <div className="pointer-events-none fixed inset-0 animate-flash-burst bg-amber-200/85" />
          )}
          <div
            className={`relative flex h-64 w-48 items-center justify-center rounded-2xl border-2 transition-all duration-300 ${
              fakeoutBroken
                ? "scale-110 border-amber-300 bg-gradient-to-b from-amber-500/60 via-amber-900/90 to-black shadow-[0_0_120px_rgba(250,204,21,0.95)]"
                : "border-purple-400 bg-gradient-to-b from-purple-700/50 via-purple-950 to-black shadow-[0_0_50px_rgba(168,85,247,0.65)]"
            }`}
          >
            {/* 황금 균열 크랙 SVG */}
            <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 120 160">
              <path
                d="M60 8 L48 52 L72 78 L42 118 L66 154"
                fill="none"
                stroke={fakeoutBroken ? "#FEF08A" : "#E9D5FF"}
                strokeWidth={fakeoutBroken ? "4.5" : "2"}
                strokeLinecap="round"
                className="drop-shadow-[0_0_10px_rgba(250,204,21,1)]"
              />
              <path
                d="M15 62 L52 72 L106 48"
                fill="none"
                stroke={fakeoutBroken ? "#FACC15" : "#C084FC"}
                strokeWidth={fakeoutBroken ? "3.5" : "1.5"}
              />
            </svg>
            <div className="relative z-10 px-3">
              {fakeoutBroken ? (
                <>
                  <Flame className="mx-auto h-12 w-12 text-amber-200" />
                  <p className="mt-2 text-lg font-black tracking-widest text-amber-200">
                    전설 각성!!
                  </p>
                  <p className="text-[11px] font-bold text-amber-100">★ 5성 명장 강림 ★</p>
                </>
              ) : (
                <>
                  <Sparkles className="mx-auto h-10 w-10 text-purple-200" />
                  <p className="mt-2 text-sm font-bold tracking-widest text-purple-200">4★ 영웅...?</p>
                </>
              )}
            </div>
          </div>
          <p className="mt-6 text-sm font-black tracking-widest text-amber-200">
            {fakeoutBroken ? "⚡ 운명이 뒤집혔습니다!! 황금빛 전설 돌파!!" : "잠깐... 봉인에 황금빛 균열이?!"}
          </p>
        </div>
      )}

      {/* ============================================================
          PHASE 4: 5★ 명장 3:4 AAA 풀스크린 강림 컷인 (영화 레터박스 + 회전 광륜)
         ============================================================ */}
      {activeCutin && (
        <div
          onClick={() => (phase === "CUTIN" ? handleNextCutin() : setBoardCutin(null))}
          className="fixed inset-0 z-40 flex cursor-pointer items-center justify-center bg-black/88 p-4"
        >
          {/* 영화 시네마틱 레터박스 */}
          <div className="pointer-events-none fixed left-0 right-0 top-0 z-50 h-8 bg-black" />
          <div className="pointer-events-none fixed bottom-0 left-0 right-0 z-50 h-8 bg-black" />
          {/* 섬광 & 회전 황금 광륜 */}
          <div className="pointer-events-none fixed inset-0 animate-flash-burst bg-amber-200/55" />
          <div
            className="animate-sunburst-spin pointer-events-none fixed left-1/2 top-1/2 h-[780px] w-[780px] opacity-25"
            style={{
              background:
                "repeating-conic-gradient(from 0deg, rgba(250,204,21,0.5) 0deg 10deg, transparent 10deg 25deg)",
            }}
          />

          <div className="animate-cutin relative z-10 grid w-full max-w-3xl grid-cols-1 items-center gap-6 rounded-2xl border-2 border-amber-400/80 bg-gradient-to-br from-stone-900/95 via-[#131720]/96 to-black p-5 shadow-[0_0_110px_rgba(245,158,11,0.55)] sm:grid-cols-[260px_1fr] sm:p-7">
            {/* 좌측: 3:4 AAA 풀 일러스트 / 5★ 2클립 각성 등장 시네마틱 (하단 워터마크 완전 크롭) */}
            <div className="relative mx-auto aspect-[3/4] w-56 overflow-hidden rounded-xl border-2 border-amber-300 shadow-[0_0_45px_rgba(250,204,21,0.5)] sm:w-full">
              {(() => {
                const clips = resolveGeneralEntranceClips(activeCutin.general);
                const clipSrc = clips[cutinClipIdx % Math.max(1, clips.length)] ?? null;
                if (clipSrc) {
                  return (
                    <>
                      <video
                        key={`${activeCutin.general.code}-${clipSrc}`}
                        src={clipSrc}
                        poster={resolveBestPortrait(activeCutin.general) ?? undefined}
                        autoPlay
                        loop={clips.length <= 1}
                        muted
                        playsInline
                        onLoadedMetadata={(e) => {
                          e.currentTarget.playbackRate = 1.4;
                        }}
                        onEnded={() => {
                          if (clips.length > 1) {
                            setCutinClipIdx((c) => (c + 1) % clips.length);
                          }
                        }}
                        className="h-full w-full scale-[1.16] object-cover object-[50%_12%]"
                      />
                      <div className="pointer-events-none absolute inset-x-2 bottom-9 z-10 flex justify-center">
                        <span className="inline-flex items-center gap-1 rounded-[2px] border border-amber-300/80 bg-[#201308]/90 px-2.5 py-0.5 font-serif text-[11px] font-black tracking-widest text-[#FFF3D1] shadow-lg">
                          <Flame className="h-3 w-3 text-amber-300" />
                          {activeCutin.general.skillName}
                        </span>
                      </div>
                    </>
                  );
                }
                if (resolveBestPortrait(activeCutin.general)) {
                  return (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={resolveBestPortrait(activeCutin.general)!}
                      alt={activeCutin.general.name}
                      className="h-full w-full object-cover object-top"
                    />
                  );
                }
                return (
                  <div className="flex h-full w-full items-center justify-center bg-stone-800 text-4xl font-black text-amber-200">
                    {activeCutin.general.name}
                  </div>
                );
              })()}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 to-transparent" />
              <div className="absolute left-2 top-2 flex items-center gap-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={FACTION_ICON[activeCutin.general.faction].src}
                  alt={FACTION_ICON[activeCutin.general.faction].label}
                  className="h-9 w-9 drop-shadow"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getBestTroopIcon(activeCutin.general)}
                  alt="주력 병종"
                  className="h-9 w-9 drop-shadow"
                />
              </div>
              <div className="absolute bottom-2 left-2 right-2 flex items-center justify-center gap-0.5">
                {Array.from({ length: activeCutin.general.rarity }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-amber-300 text-amber-300 drop-shadow" />
                ))}
              </div>
            </div>

            {/* 우측: 명장 정보 · 4대 스탯 바 · 고유 전법 · 대사 */}
            <div className="text-left">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/70 bg-amber-500/20 px-3 py-1 text-[11px] font-black tracking-widest text-amber-200">
                <Sparkles className="h-3.5 w-3.5" />
                전설 5★ 명장 강림
              </div>

              <h3 className="mt-3 text-4xl font-black tracking-tight text-white">
                {activeCutin.general.name}
              </h3>
              <p className="mt-1 text-sm font-bold text-amber-300">
                고유 전법 · [{activeCutin.general.skillName}]
              </p>

              {/* 4대 핵심 속성 게이지 */}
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
                화면을 클릭하여 계속하기 ▸
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          PHASE 5: 3D 플립 영웅패 공개판 (3:4 AAA 카드 그리드)
         ============================================================ */}
      {phase === "BOARD" && (
        <div className="relative z-20 mx-auto w-full max-w-5xl px-4">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-black text-white sm:text-2xl">
                등용 영웅패 공개
              </h2>
              <p className="text-xs text-slate-300">
                카드를 클릭해 3D로 뒤집어 보세요 · 5★ 명장은 클릭 시 풀스크린 컷인이 다시 열립니다
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!flipped.every(Boolean) && (
                <button
                  type="button"
                  onClick={revealAll}
                  className="tactics-btn-gold rounded-lg px-4 py-2 text-xs font-black"
                >
                  일괄 공개 ✨
                </button>
              )}
              {onPullAgain && (
                <button
                  type="button"
                  onClick={onPullAgain}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-950/60 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/70"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  다시 뽑기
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
            className={`grid gap-3.5 ${
              items.length === 1
                ? "mx-auto max-w-[240px] grid-cols-1"
                : "grid-cols-2 sm:grid-cols-5"
            }`}
          >
            {items.map((item, idx) => {
              const isOpen = flipped[idx] ?? false;
              const is5 = item.general.rarity >= 5;
              const is4 = item.general.rarity === 4;
              const imgUrl = resolveBestPortrait(item.general);
              const fac = FACTION_ICON[item.general.faction];

              return (
                <button
                  key={`${item.general.id}-${idx}`}
                  type="button"
                  onClick={() => flipCard(idx)}
                  style={{ animationDelay: `${idx * 70}ms` }}
                  className="animate-card-deal perspective-1000 group relative aspect-[3/4] w-full text-left focus:outline-none"
                >
                  <div
                    className={`preserve-3d relative h-full w-full transition-transform duration-500 ${
                      isOpen ? "rotate-y-180" : "group-hover:-translate-y-1.5"
                    }`}
                  >
                    {/* 뒷면 영웅패 (등급 오라) */}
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
                      <span className="mt-1 text-[10px] font-semibold text-slate-300">
                        클릭해 개봉
                      </span>
                    </div>

                    {/* 앞면 3:4 AAA 풀 일러스트 영웅패 */}
                    <div
                      className={`backface-hidden rotate-y-180 absolute inset-0 overflow-hidden rounded-xl border-2 bg-stone-950 ${
                        is5
                          ? "border-amber-300 shadow-[0_0_32px_rgba(250,204,21,0.6)]"
                          : is4
                            ? "border-purple-400/80 shadow-[0_0_18px_rgba(168,85,247,0.4)]"
                            : "border-slate-500/60"
                      }`}
                    >
                      {imgUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={imgUrl}
                          alt={item.general.name}
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-stone-900 text-2xl font-black text-amber-200">
                          {item.general.name}
                        </div>
                      )}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black via-black/75 to-transparent" />

                      {/* 좌상단 세력 배지 */}
                      <span
                        className={`absolute left-1.5 top-1.5 rounded border bg-gradient-to-b px-1.5 py-0.5 text-[10px] font-black ${fac.badge}`}
                      >
                        {fac.label}
                      </span>

                      {/* 우상단 돌파/등급 */}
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

                      {/* 하단 이름 & 고유 전법 */}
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
