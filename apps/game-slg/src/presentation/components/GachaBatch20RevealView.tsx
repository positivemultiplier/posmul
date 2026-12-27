"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, Coins, FastForward, RotateCcw, Shield, Sparkles, Star, Swords, Zap } from "lucide-react";
import type { GachaPullItemDto } from "@/application/use-cases/progression.use-cases";
import type { GeneralEntity } from "@/domain/entities/game-models";
import { GENERAL_SUMMON_QUOTES } from "@/domain/services/gacha-policy";
import {
  buildBatch20RevealPlan,
  DEFAULT_GACHA_RECRUIT_SETTINGS,
  type GachaRecruitSettings,
} from "@/domain/services/gacha-reveal-choreography";
import {
  resolveGeneralEntranceClips,
  resolveGeneralMotionVideoUrl,
  resolveGeneralPortraitUrl,
} from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import { GachaDragonMedallion, GachaTabletopBackdrop } from "./GachaTabletopBackdrop";
import { SeamlessCinematicPlayer } from "./SeamlessCinematicPlayer";

const FACTION_META: Readonly<
  Record<GeneralEntity["faction"], { label: string; stamp: string; ink: string }>
> = {
  WEI: {
    label: "위",
    stamp: "border-[#60A5FA]/85 bg-[#172554]/92 text-[#DBEAFE]",
    ink: "text-[#93C5FD]",
  },
  SHU: {
    label: "촉",
    stamp: "border-[#34D399]/85 bg-[#064E3B]/92 text-[#D1FAE5]",
    ink: "text-[#6EE7B7]",
  },
  WU: {
    label: "오",
    stamp: "border-[#F87171]/85 bg-[#7F1D1D]/92 text-[#FEE2E2]",
    ink: "text-[#FCA5A5]",
  },
  QUN: {
    label: "군",
    stamp: "border-[#C084FC]/85 bg-[#4C1D95]/92 text-[#F3E8FF]",
    ink: "text-[#D8B4FE]",
  },
};

type Batch20StagePhase = "HIGHLIGHT_SEAL" | "HIGHLIGHT_CUTIN" | "SUMMARY_GRID";
type SealIgnitionStep = "DORMANT" | "CHARGING" | "BLAZE";

interface GachaBatch20RevealViewProps {
  readonly items: ReadonlyArray<GachaPullItemDto>;
  readonly triggeredPity: boolean;
  readonly isSimulation: boolean;
  readonly fastMode: boolean;
  readonly remainToPity?: number;
  readonly pullAgainCostLabel?: string;
  readonly recruitSettings?: GachaRecruitSettings;
  readonly onPullAgain?: () => void;
  readonly onDone: () => void;
}

/**
 * 《삼국지: 난세격전》 50분대 20회 모집 AAA 연출 뷰
 * 1) HIGHLIGHT_SEAL: 원형 목재 탁자·엽전 위 단일 대형 영웅패 착지 → 용운 문양 황금 점화 → 화염광벽·충격파·섬광 전환
 * 2) HIGHLIGHT_CUTIN: 풀스크린 3D/시네마틱 강림 + 우측 세력 서예·세로 '전설 OOO' + 하단 고유전법·4대 스탯 플라크
 * 3) SUMMARY_GRID: 탁자 위 '획득 성공' 금빛 장식 헤더 + 5열×4행 등급순 플로팅 카드(5★ 금테 쉬머·4★ 보라·3★ 파랑) + [확인]/[20회 모집]
 */
export function GachaBatch20RevealView({
  items,
  triggeredPity,
  isSimulation,
  fastMode,
  remainToPity,
  pullAgainCostLabel,
  recruitSettings = DEFAULT_GACHA_RECRUIT_SETTINGS,
  onPullAgain,
  onDone,
}: GachaBatch20RevealViewProps) {
  const plan = useMemo(
    () =>
      buildBatch20RevealPlan(
        items,
        (it) => ({ rarity: it.general.rarity, isDuplicate: it.isDuplicate }),
        { fastMode, isSimulation, settings: recruitSettings }
      ),
    [items, fastMode, isSimulation, recruitSettings]
  );

  const [phase, setPhase] = useState<Batch20StagePhase>(() =>
    plan.highlightIndices.length > 0 ? "HIGHLIGHT_SEAL" : "SUMMARY_GRID"
  );
  const [highlightPos, setHighlightPos] = useState<number>(0);
  const [sealStep, setSealStep] = useState<SealIgnitionStep>("DORMANT");
  const [flashTransition, setFlashTransition] = useState<boolean>(false);
  const [replayItem, setReplayItem] = useState<GachaPullItemDto | null>(null);
  const [boardShake, setBoardShake] = useState<"NONE" | "SOFT" | "HARD">("NONE");

  const timersRef = useRef<number[]>([]);
  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const currentHighlightItem = useMemo(() => {
    if (replayItem) return replayItem;
    const origIdx = plan.highlightIndices[highlightPos];
    return origIdx !== undefined ? items[origIdx] ?? null : null;
  }, [replayItem, plan.highlightIndices, highlightPos, items]);

  // Phase 1: DORMANT(320ms) → CHARGING(500ms) → BLAZE + 충격파 + 섬광 전환(460ms) → HIGHLIGHT_CUTIN
  useEffect(() => {
    if (phase !== "HIGHLIGHT_SEAL") return;
    if (!currentHighlightItem) {
      setPhase("SUMMARY_GRID");
      return;
    }

    setSealStep("DORMANT");
    setFlashTransition(false);
    setBoardShake("NONE");

    scheduleTimer(() => {
      setSealStep("CHARGING");
      setBoardShake("SOFT");
      if (!soundEngine.isMuted()) {
        soundEngine.playWarDrum();
      }
    }, 320);

    scheduleTimer(() => {
      setSealStep("BLAZE");
      setBoardShake("HARD");
      soundEngine.playFanfare(true);
      soundEngine.playTreasureDrop();
    }, 820);

    scheduleTimer(() => {
      setFlashTransition(true);
    }, 1080);

    scheduleTimer(() => {
      setBoardShake("NONE");
      setPhase("HIGHLIGHT_CUTIN");
    }, 1260);

    return () => clearAllTimers();
  }, [phase, highlightPos, currentHighlightItem, scheduleTimer, clearAllTimers]);

  useEffect(() => {
    if (phase !== "SUMMARY_GRID") return;
    if (plan.summary.fiveStarCount > 0) {
      soundEngine.playFanfare(true);
    } else {
      soundEngine.playLevelupChime();
    }
  }, [phase, plan.summary.fiveStarCount]);

  useEffect(() => {
    return () => {
      clearAllTimers();
      soundEngine.stopGachaPreview();
      soundEngine.setCinematicDucking(false);
    };
  }, [clearAllTimers]);

  const skipToSummaryGrid = useCallback(() => {
    clearAllTimers();
    setReplayItem(null);
    setFlashTransition(false);
    setBoardShake("NONE");
    setPhase("SUMMARY_GRID");
  }, [clearAllTimers]);

  const snapSealToCutin = useCallback(() => {
    clearAllTimers();
    setBoardShake("NONE");
    setFlashTransition(false);
    setPhase("HIGHLIGHT_CUTIN");
  }, [clearAllTimers]);

  const advanceFromCutin = useCallback(() => {
    if (replayItem) {
      setReplayItem(null);
      setPhase("SUMMARY_GRID");
      return;
    }
    if (highlightPos + 1 < plan.highlightIndices.length) {
      setHighlightPos((p) => p + 1);
      setPhase("HIGHLIGHT_SEAL");
    } else {
      setPhase("SUMMARY_GRID");
    }
  }, [replayItem, highlightPos, plan.highlightIndices.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      if (phase === "HIGHLIGHT_CUTIN") {
        advanceFromCutin();
      } else if (phase === "HIGHLIGHT_SEAL") {
        snapSealToCutin();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, advanceFromCutin, snapSealToCutin]);

  // =========================================================================
  // PHASE 2: 풀스크린 5★ 전설 강림 컷인 (영상 50:25 / 50:57 / 51:11)
  // =========================================================================
  if (phase === "HIGHLIGHT_CUTIN" && currentHighlightItem) {
    const g = currentHighlightItem.general;
    const fac = FACTION_META[g.faction];
    const clips = resolveGeneralEntranceClips(g);
    const motionUrl = resolveGeneralMotionVideoUrl(g);
    const imgUrl = resolveGeneralPortraitUrl(g);
    const quote = GENERAL_SUMMON_QUOTES[g.code] ?? `"${g.name}, 주공의 패업을 위해 출진합니다!"`;
    const skillRatePct = Math.round(g.skillRate <= 1 ? g.skillRate * 100 : g.skillRate);
    const totalHighlights = replayItem ? 1 : plan.highlightIndices.length;
    const currentStepNum = replayItem ? 1 : highlightPos + 1;

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={advanceFromCutin}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            advanceFromCutin();
          }
        }}
        className="animate-gacha-cutin-enter fixed inset-0 z-[80] flex flex-col justify-between overflow-hidden bg-[#090705] text-stone-100 select-none"
      >
        {/* 풀스크린 3D 시네마틱 / 초상화 */}
        <div className="absolute inset-0">
          {clips.length > 0 ? (
            <SeamlessCinematicPlayer
              clips={clips}
              idleLoopUrl={motionUrl}
              posterUrl={imgUrl}
              alt={g.name}
              playEntrance
              motionEnabled
              loopLast
            />
          ) : motionUrl ? (
            <video
              src={motionUrl}
              poster={imgUrl ?? undefined}
              autoPlay
              loop
              muted
              playsInline
              className="h-full w-full object-cover object-top"
            />
          ) : imgUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={imgUrl}
              alt={g.name}
              className="h-full w-full object-cover object-top"
            />
          ) : null}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/94 via-black/22 to-black/52" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-l from-black/72 via-transparent to-transparent" />
          {/* 황금빛 상단 스포트라이트 */}
          <div
            className="pointer-events-none absolute inset-0 opacity-45"
            style={{
              background:
                "radial-gradient(circle at 72% 18%, rgba(251,191,36,0.28) 0%, transparent 48%)",
            }}
          />
        </div>

        {/* 진입 순간 황금-백색 플래시 페이드아웃 */}
        <div className="animate-gacha-flash-out pointer-events-none absolute inset-0 z-30 bg-gradient-to-b from-[#FFFDE7] via-[#FDE047]/80 to-transparent" />

        {/* 상단: 좌측 진행 표시 / 우측 세력 한자 + 세로 '전설 OOO' 서예 패 */}
        <div className="relative z-20 flex items-start justify-between px-5 pt-5 sm:px-9 sm:pt-7">
          <div className="flex flex-wrap items-center gap-2">
            {!replayItem && totalHighlights > 1 && (
              <span className="rounded-full border border-amber-300/60 bg-black/65 px-3 py-1 font-mono text-xs font-black text-amber-200 backdrop-blur-xs">
                전설 하이라이트 {currentStepNum} / {totalHighlights}
              </span>
            )}
            {!currentHighlightItem.isDuplicate && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-gradient-to-r from-amber-600/85 to-yellow-500/80 px-2.5 py-1 text-xs font-black text-stone-950 shadow-[0_0_20px_rgba(251,191,36,0.65)]">
                <Star className="h-3.5 w-3.5 fill-stone-950" />
                NEW 전설 명장
              </span>
            )}
          </div>

          <div className="flex flex-col items-center">
            <span
              className={`font-serif text-5xl font-black tracking-tight drop-shadow-[0_6px_22px_rgba(0,0,0,0.95)] sm:text-6xl ${fac.ink}`}
            >
              {fac.label}
            </span>
            <div className="my-2 h-6 w-px bg-gradient-to-b from-[#FDE68A] via-[#DFC186] to-transparent" />
            <div className="flex flex-col items-center rounded-[3px] border border-[#E6C785]/60 bg-black/65 px-3 py-3 shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-xs">
              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black tracking-[0.2em] text-amber-300">
                전설
              </span>
              <div className="mt-1.5 flex flex-col items-center font-serif text-2xl font-black leading-[1.15] text-[#FFF8E4] sm:text-3xl">
                {g.name.split("").map((ch, i) => (
                  <span key={i}>{ch}</span>
                ))}
              </div>
              <div className="mt-2 flex gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-2.5 w-2.5 fill-amber-300 text-amber-300" />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 하단: 명대사 + 고유전법 & 4대 능력치 플라크 + 우하단 '» 건너뛰기' */}
        <div className="relative z-20 mx-auto flex w-full max-w-3xl flex-col items-center px-5 pb-6 sm:px-8 sm:pb-8">
          <p className="text-center font-serif text-sm italic text-amber-100/95 drop-shadow sm:text-base">
            {quote}
          </p>

          {/* 고유 전법 & 4대 능력치 요약 패 (영상 50:37 / 51:05 정보감) */}
          <div className="mt-3 w-full max-w-xl rounded-[4px] border border-[#DFC186]/50 bg-[#120E0A]/82 px-4 py-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.75)] backdrop-blur-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded border border-amber-400/60 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                  고유 전법
                </span>
                <span className="text-xs font-black text-[#FFF3D1] sm:text-sm">{g.skillName}</span>
                <span className="font-mono text-[10.5px] font-bold text-emerald-300">
                  발동 {skillRatePct}%
                </span>
              </div>
              <div className="flex items-center gap-2.5 font-mono text-[11px] font-bold text-[#EFE4CB]">
                <span className="inline-flex items-center gap-0.5" title="무력">
                  <Swords className="h-3 w-3 text-rose-300" />
                  {g.might}
                </span>
                <span className="inline-flex items-center gap-0.5" title="지력">
                  <Sparkles className="h-3 w-3 text-sky-300" />
                  {g.intellect}
                </span>
                <span className="inline-flex items-center gap-0.5" title="통솔">
                  <Shield className="h-3 w-3 text-emerald-300" />
                  {g.leadership}
                </span>
                <span className="inline-flex items-center gap-0.5" title="선공">
                  <Zap className="h-3 w-3 text-amber-300" />
                  {g.speed}
                </span>
              </div>
            </div>
            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#D4C7AE]">
              {g.skillDesc}
            </p>
          </div>

          <div className="mt-3.5 flex w-full items-center justify-between gap-2">
            <span className="w-24" />
            <span className="animate-pulse text-xs font-semibold tracking-wider text-stone-300">
              빈 곳을 터치해 {currentStepNum < totalHighlights ? "다음 전설 보기" : "획득 결과 보기"}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playClick();
                skipToSummaryGrid();
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#DFC186]/65 bg-black/75 px-3.5 py-1.5 text-xs font-bold text-[#F5DFB0] transition hover:border-amber-300 hover:bg-amber-950/75"
            >
              <FastForward className="h-3.5 w-3.5" />
              건너뛰기
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 1: 중앙 단일 대형 영웅패 황금 점화 (영상 51:00 → 50:34 → 50:54)
  // =========================================================================
  if (phase === "HIGHLIGHT_SEAL") {
    const isBlaze = sealStep === "BLAZE";
    const isCharging = sealStep === "CHARGING";

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={snapSealToCutin}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            snapSealToCutin();
          }
        }}
        className={`fixed inset-0 z-[75] flex flex-col justify-between overflow-hidden text-stone-100 select-none ${
          boardShake === "HARD"
            ? "animate-gacha-shake-hard"
            : boardShake === "SOFT"
              ? "animate-gacha-shake-soft"
              : ""
        }`}
      >
        <GachaTabletopBackdrop intensity={isBlaze || isCharging ? "IGNITED" : "NORMAL"} />

        {/* 섬광 전환 베일 */}
        {flashTransition && (
          <div className="animate-gacha-flash-out pointer-events-none absolute inset-0 z-40 bg-gradient-to-b from-white via-[#FEF08A] to-[#F59E0B]" />
        )}

        <header className="relative z-30 flex items-center justify-between px-5 py-4 sm:px-8">
          <span className="inline-flex items-center gap-1.5 text-base font-black tracking-wide text-[#F7EBD2]">
            <ChevronLeft className="h-5 w-5 text-[#D4B37B]" />
            모집 결과
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playClick();
              skipToSummaryGrid();
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[#C8A76E]/65 bg-black/60 px-3.5 py-1.5 text-xs font-bold text-[#F5DFB0] transition hover:border-amber-300"
          >
            <FastForward className="h-3.5 w-3.5" />
            결과 바로 보기
          </button>
        </header>

        <main className="relative z-20 flex flex-1 items-center justify-center">
          {/* BLAZE 단계: 황금 충격파 링 2겹 */}
          {isBlaze && (
            <>
              <div className="animate-gacha-shockwave pointer-events-none absolute h-56 w-56 rounded-full border-4 border-[#FEF08A] shadow-[0_0_50px_rgba(250,204,21,0.95)]" />
              <div
                className="animate-gacha-shockwave pointer-events-none absolute h-44 w-44 rounded-full border-2 border-amber-300/90"
                style={{ animationDelay: "90ms" }}
              />
            </>
          )}

          {/* 단일 중앙 대형 암청동 영웅패 */}
          <div className="animate-gacha-slam-in relative aspect-[2/3.1] w-48 sm:w-56">
            {/* BLAZE 단계: 카드 전면을 삼키는 눈부신 황금 화염 광벽 (영상 50:34) */}
            {isBlaze && (
              <div className="animate-gacha-gold-blaze pointer-events-none absolute -inset-3.5 z-30 rounded-2xl border-2 border-[#FFFDF2] bg-gradient-to-b from-[#FFFFF0] via-[#FDE047] to-[#F59E0B] shadow-[0_0_120px_rgba(250,204,21,1),0_0_45px_rgba(255,255,255,0.95),inset_0_0_40px_rgba(255,255,255,0.95)]" />
            )}

            <div
              className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl border-2 bg-gradient-to-b from-[#2E261E] via-[#1E1913] to-[#130F0B] shadow-[0_28px_60px_rgba(0,0,0,0.88)] transition-all duration-300 ${
                isBlaze
                  ? "scale-105 border-[#FFF7C2] shadow-[0_0_90px_rgba(250,204,21,1)]"
                  : isCharging
                    ? "scale-[1.02] border-amber-300/90 shadow-[0_0_55px_rgba(245,158,11,0.8)]"
                    : "border-[#6F5A3F]"
              }`}
            >
              {/* 이중 금선 테두리 & 모서리 장식 */}
              <div
                className={`pointer-events-none absolute inset-2.5 rounded-lg border transition-colors duration-300 ${
                  isBlaze || isCharging ? "border-amber-200/80" : "border-[#8C724E]/42"
                }`}
              />
              {/* 점화 광원 */}
              {(isCharging || isBlaze) && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: isBlaze
                      ? "radial-gradient(circle at center, rgba(255,253,230,0.92) 0%, rgba(250,204,21,0.65) 48%, transparent 80%)"
                      : "radial-gradient(circle at center, rgba(254,240,138,0.62) 0%, rgba(245,158,11,0.24) 48%, transparent 78%)",
                  }}
                />
              )}
              <GachaDragonMedallion state={sealStep} />
            </div>
          </div>
        </main>

        <footer className="relative z-30 pb-6 text-center">
          <p className="text-xs font-bold tracking-[0.2em] text-[#F5DC9B]/90">
            {isBlaze
              ? "★ 천명 전설 명장 강림!"
              : isCharging
                ? "금빛 천명이 공명하고 있습니다..."
                : `전설 하이라이트 (${highlightPos + 1}/${plan.highlightIndices.length})`}
          </p>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // PHASE 3: '획득 성공' 5열×4행 등급순 플로팅 결과판 (영상 50:28 / 51:08 / 51:14)
  // =========================================================================
  return (
    <div className="fixed inset-0 z-[70] flex flex-col justify-between overflow-hidden text-stone-100 select-none">
      <GachaTabletopBackdrop intensity={plan.summary.fiveStarCount > 0 ? "IGNITED" : "NORMAL"} />

      {/* 상단: 좌측 획득 자원 요약(영상 50:28 좌상단) · 중앙 '획득 성공' 금빛 장식 헤더 · 우측 닫기 */}
      <header className="relative z-30 grid grid-cols-[1fr_auto_1fr] items-start gap-2 px-4 pt-4 sm:px-8 sm:pt-5">
        <div className="flex flex-col gap-1 text-left text-[11px] sm:text-xs">
          {plan.summary.totalTacticPoints > 0 && (
            <div className="flex items-center gap-2 font-semibold text-[#F4E6C8]">
              <span className="text-[#C8B494]">전법점 획득</span>
              <span className="font-mono font-black text-amber-300">
                +{plan.summary.totalTacticPoints.toLocaleString()}
              </span>
            </div>
          )}
          <div className="flex items-center gap-2 font-semibold text-[#F4E6C8]">
            <span className="text-[#C8B494]">전설 / 상급</span>
            <span className="font-mono font-black text-[#FDE047]">
              5★ {plan.summary.fiveStarCount}
            </span>
            <span className="text-[#6F5D47]">·</span>
            <span className="font-mono font-bold text-[#E879F9]">
              4★ {plan.summary.fourStarCount}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {isSimulation && (
              <span className="rounded border border-amber-400/50 bg-black/50 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                20연차 체험
              </span>
            )}
            {triggeredPity && (
              <span className="rounded border border-amber-300/75 bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                ★ 천장 확정
              </span>
            )}
            {plan.summary.autoDismantledCount > 0 && (
              <span className="text-[10px] text-emerald-300/90">
                자동 분해 {plan.summary.autoDismantledCount}건
              </span>
            )}
          </div>
        </div>

        {/* 중앙 '획득 성공' 금빛 장식 타이틀 */}
        <div className="relative flex flex-col items-center">
          <div
            className="pointer-events-none absolute -inset-x-10 -inset-y-3 opacity-60"
            style={{
              background:
                "radial-gradient(ellipse at center, rgba(251,191,36,0.32) 0%, transparent 68%)",
            }}
          />
          <div className="relative flex items-center gap-3">
            <span className="hidden h-px w-12 bg-gradient-to-r from-transparent via-[#DFC186] to-[#FDE68A] sm:block" />
            <h2 className="font-serif text-2xl font-black tracking-[0.2em] text-[#FCE9B8] drop-shadow-[0_4px_18px_rgba(251,191,36,0.5)] sm:text-3xl">
              획득 성공
            </h2>
            <span className="hidden h-px w-12 bg-gradient-to-l from-transparent via-[#DFC186] to-[#FDE68A] sm:block" />
          </div>
          {plan.summary.fiveStarCount >= 2 && (
            <p className="relative mt-0.5 text-[11px] font-black tracking-wide text-amber-300 drop-shadow">
              🔥 5★ 전설 {plan.summary.fiveStarCount}명 동시 강림
            </p>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              soundEngine.stopGachaPreview();
              onDone();
            }}
            className="rounded-full border border-[#8E7652]/65 bg-black/55 px-3.5 py-1.5 text-xs font-semibold text-[#E5D5B8] transition hover:border-amber-300 hover:text-white"
          >
            닫기
          </button>
        </div>
      </header>

      {/* 중앙: 탁자 위에 직접 떠 있는 5열×4행 등급순 카드 그리드 (영상 50:28 / 51:14) */}
      <main className="relative z-20 mx-auto flex min-h-0 w-full max-w-[780px] flex-1 flex-col items-center justify-center px-3 py-2 sm:px-6">
        <div className="grid max-h-[65vh] w-full grid-cols-4 gap-2.5 overflow-y-auto px-1.5 py-2 sm:grid-cols-5 sm:gap-3">
          {plan.sortedEntries.map((entry, idx) => {
            const { item, autoDismantled, autoPromoted } = entry;
            const g = item.general;
            const is5 = g.rarity >= 5;
            const is4 = g.rarity === 4;
            const imgUrl = resolveGeneralPortraitUrl(g);
            const fac = FACTION_META[g.faction];

            return (
              <button
                key={`${g.id}-${entry.originalIndex}`}
                type="button"
                onClick={() => {
                  if (is5) {
                    soundEngine.playFanfare(true);
                    setReplayItem(item);
                    setPhase("HIGHLIGHT_CUTIN");
                  } else {
                    soundEngine.playClick();
                  }
                }}
                style={{ animationDelay: `${Math.min(idx, 19) * 28}ms` }}
                title={is5 ? `${g.name} 클릭 시 5★ 강림 컷인 다시 보기` : g.name}
                className={`animate-gacha-slam-in group relative flex aspect-[1/1.22] w-full flex-col overflow-hidden rounded-[5px] text-left transition-transform duration-150 hover:-translate-y-0.5 hover:scale-[1.03] focus:outline-none ${
                  is5
                    ? "border-2 border-[#FDE047] bg-[#24190B] shadow-[0_0_26px_rgba(250,204,21,0.75),0_10px_22px_rgba(0,0,0,0.75)]"
                    : is4
                      ? "border-[1.5px] border-[#D884FC]/90 bg-[#1F1229] shadow-[0_0_16px_rgba(192,132,252,0.45),0_10px_20px_rgba(0,0,0,0.7)]"
                      : "border border-[#6D84A0]/80 bg-[#141D29] shadow-[0_8px_18px_rgba(0,0,0,0.65)]"
                }`}
              >
                {/* 초상 영역 */}
                <div className="relative min-h-0 flex-1 overflow-hidden">
                  {imgUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={imgUrl}
                      alt={g.name}
                      className={`h-full w-full object-cover object-top transition duration-300 group-hover:scale-105 ${
                        autoDismantled ? "opacity-75" : ""
                      }`}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center font-serif text-lg font-black text-amber-200">
                      {g.name}
                    </div>
                  )}

                  {/* 5★ 전용 대각선 황금 쉬머 광택 */}
                  {is5 && (
                    <div className="animate-gacha-shimmer-sweep pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-[#FFFDE7]/45 to-transparent" />
                  )}

                  {/* 좌상단 세력 인장 */}
                  <span
                    className={`absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-[2px] border font-serif text-[10px] font-black shadow ${fac.stamp}`}
                  >
                    {fac.label}
                  </span>

                  {/* 상단 상태 리본: 소모 완료 / NEW / 돌파 +1 (영상 50:28 '소모 완료' 스타일) */}
                  {autoDismantled ? (
                    <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/82 to-black/45 py-0.5 text-center text-[9.5px] font-bold tracking-wide text-[#E7D8B9]">
                      소모 완료
                    </div>
                  ) : is5 && !item.isDuplicate ? (
                    <span className="absolute right-1 top-1 inline-flex items-center gap-0.5 rounded-[2px] bg-gradient-to-r from-amber-400 to-yellow-200 px-1.5 py-0.5 text-[9px] font-black text-stone-950 shadow">
                      <Star className="h-2.5 w-2.5 fill-stone-950" />
                      NEW
                    </span>
                  ) : autoPromoted ? (
                    <span className="absolute right-1 top-1 rounded-[2px] border border-amber-300/50 bg-black/78 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                      돌파 +1
                    </span>
                  ) : null}
                </div>

                {/* 하단 등급별 명패 바 (5★ 금빛 / 4★ 보라 / 3★ 남청) */}
                <div
                  className={`shrink-0 border-t px-1 py-1 text-center ${
                    is5
                      ? "border-[#FDE68A]/65 bg-gradient-to-b from-[#8A5D18] to-[#53350B] text-[#FFF9DC]"
                      : is4
                        ? "border-[#E879F9]/50 bg-gradient-to-b from-[#59247E] to-[#34124C] text-[#FAE8FF]"
                        : "border-[#7CA0C4]/45 bg-gradient-to-b from-[#233955] to-[#152336] text-[#E2EEF9]"
                  }`}
                >
                  <p className="truncate font-serif text-xs font-black tracking-wide drop-shadow sm:text-[13px]">
                    {g.name}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {plan.summary.fiveStarCount > 0 && (
          <p className="mt-1.5 text-[11px] font-medium text-[#D6C3A4]">
            5★ 전설 영웅패를 클릭하면 강림 컷인을 다시 감상할 수 있습니다
          </p>
        )}
      </main>

      {/* 하단: 영상 50:28 / 51:14 스타일 [확인] (상아색) + [20회 모집] (황금 + 상단 비용 표시) */}
      <footer className="relative z-30 flex flex-col items-center gap-1.5 px-4 pb-5 sm:pb-7">
        <div className="flex flex-wrap items-center justify-center gap-3.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onDone();
            }}
            className="min-w-[156px] rounded-[3px] border border-[#E9DCC3] bg-gradient-to-b from-[#FAF5E9] to-[#E5D7BC] px-8 py-2.5 text-sm font-black tracking-wider text-[#2A2116] shadow-[0_8px_22px_rgba(0,0,0,0.5)] transition hover:brightness-105"
          >
            확인
          </button>
          {onPullAgain && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onPullAgain();
              }}
              className="flex min-w-[208px] flex-col items-center justify-center rounded-[3px] border border-[#FEF08A] bg-gradient-to-b from-[#F8D882] via-[#E1B254] to-[#BD8930] px-8 py-1.5 text-[#1F1406] shadow-[0_8px_26px_rgba(245,158,11,0.45)] transition hover:brightness-110"
            >
              <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-black text-[#472C08]">
                {isSimulation ? (
                  <>
                    <RotateCcw className="h-3 w-3" />
                    무료 체험
                  </>
                ) : (
                  <>
                    <Coins className="h-3 w-3 text-[#7C4A0B]" />
                    {pullAgainCostLabel ?? "20회"}
                  </>
                )}
              </span>
              <span className="text-sm font-black tracking-wider">
                {isSimulation ? "20회 체험 재도전" : "20회 모집"}
              </span>
            </button>
          )}
        </div>
        {typeof remainToPity === "number" && (
          <p className="text-[11px] font-semibold text-[#D6C5A9]">
            {remainToPity}회 추가 등용 시 5★ 전설 명장 확정
          </p>
        )}
      </footer>
    </div>
  );
}
