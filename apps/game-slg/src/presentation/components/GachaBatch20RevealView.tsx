"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, FastForward, Flame, RotateCcw, Sparkles, Star } from "lucide-react";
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
import { SeamlessCinematicPlayer } from "./SeamlessCinematicPlayer";

const FACTION_STAMP: Readonly<
  Record<GeneralEntity["faction"], { label: string; stamp: string; badge: string }>
> = {
  WEI: {
    label: "위",
    stamp: "border-[#60A5FA]/80 bg-[#172554]/90 text-[#DBEAFE]",
    badge: "text-[#93C5FD]",
  },
  SHU: {
    label: "촉",
    stamp: "border-[#34D399]/80 bg-[#064E3B]/90 text-[#D1FAE5]",
    badge: "text-[#6EE7B7]",
  },
  WU: {
    label: "오",
    stamp: "border-[#F87171]/80 bg-[#7F1D1D]/90 text-[#FEE2E2]",
    badge: "text-[#FCA5A5]",
  },
  QUN: {
    label: "군",
    stamp: "border-[#C084FC]/80 bg-[#4C1D95]/90 text-[#F3E8FF]",
    badge: "text-[#D8B4FE]",
  },
};

type Batch20StagePhase = "HIGHLIGHT_SEAL" | "HIGHLIGHT_CUTIN" | "SUMMARY_GRID";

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
 * 《삼국지: 난세격전》 50분대 20회 모집 전용 연출 뷰
 * 1) 신규 5★(체험 시 5★ 최대 3명)만 테이블탑 중앙 대형 카드 1장 황금 화염 점화 → 풀스크린 강림 컷인 연타
 * 2) '획득 성공' 5열×4행 등급순 정렬 그리드(5★ 금테 최상단 좌측 → 4★ 보라 → 3★ 파랑) + 자동 분해/돌파 전법점 집계
 * 3) 하단 [확인] / [20회 모집] 원클릭 연속 20뽑 지원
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
  const [sealIgnited, setSealIgnited] = useState<boolean>(false);
  const [replayItem, setReplayItem] = useState<GachaPullItemDto | null>(null);
  const [boardShake, setBoardShake] = useState<boolean>(false);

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

  // HIGHLIGHT_SEAL 단계: 중앙 단일 대형 카드 어두운 문양 → 황금 화염 폭발 → 강림 컷인 자동 전환
  useEffect(() => {
    if (phase !== "HIGHLIGHT_SEAL") return;
    if (!currentHighlightItem) {
      setPhase("SUMMARY_GRID");
      return;
    }

    setSealIgnited(false);
    if (!soundEngine.isMuted()) {
      soundEngine.playWarDrum();
    }

    scheduleTimer(() => {
      setSealIgnited(true);
      setBoardShake(true);
      soundEngine.playFanfare(true);
      soundEngine.playTreasureDrop();
      scheduleTimer(() => setBoardShake(false), 380);
    }, 240);

    scheduleTimer(() => {
      setPhase("HIGHLIGHT_CUTIN");
    }, 760);

    return () => clearAllTimers();
  }, [phase, highlightPos, currentHighlightItem, scheduleTimer, clearAllTimers]);

  // 결과판 진입 시 가벼운 팡파르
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
    setSealIgnited(false);
    setPhase("SUMMARY_GRID");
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
        skipToSummaryGrid();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, advanceFromCutin, skipToSummaryGrid]);

  // 1) 풀스크린 5★ 전설 강림 컷인 (영상 50:25 / 50:57 / 51:11 스타일)
  if (phase === "HIGHLIGHT_CUTIN" && currentHighlightItem) {
    const g = currentHighlightItem.general;
    const fac = FACTION_STAMP[g.faction];
    const clips = resolveGeneralEntranceClips(g);
    const motionUrl = resolveGeneralMotionVideoUrl(g);
    const imgUrl = resolveGeneralPortraitUrl(g);
    const quote = GENERAL_SUMMON_QUOTES[g.code] ?? `"${g.name}, 주공의 패업을 위해 출진합니다!"`;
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
        className="fixed inset-0 z-[80] flex flex-col justify-between overflow-hidden bg-[#0A0806] text-stone-100 select-none"
      >
        {/* 풀스크린 3D/시네마틱 배경 */}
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
              className="h-full w-full scale-[1.03] object-cover object-top transition-transform duration-1000"
            />
          ) : null}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/92 via-black/22 to-black/55" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-l from-black/68 via-transparent to-transparent" />
        </div>

        {/* 우측 상단: 영상 50:57 스타일 세력 한자 + 세로 '전설 OOO' 타이틀 */}
        <div className="relative z-20 flex items-start justify-between px-5 pt-5 sm:px-8 sm:pt-7">
          <div className="flex items-center gap-2">
            {!replayItem && totalHighlights > 1 && (
              <span className="rounded-full border border-amber-300/60 bg-black/65 px-3 py-1 font-mono text-xs font-black text-amber-200">
                전설 하이라이트 {currentStepNum} / {totalHighlights}
              </span>
            )}
            {!currentHighlightItem.isDuplicate && (
              <span className="rounded border border-amber-300 bg-amber-500/25 px-2.5 py-1 text-xs font-black text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.6)]">
                ★ NEW 전설 등용
              </span>
            )}
          </div>

          <div className="flex flex-col items-center gap-2">
            <span
              className={`font-serif text-4xl font-black drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)] sm:text-5xl ${fac.badge}`}
            >
              {fac.label}
            </span>
            <div className="flex flex-col items-center rounded border border-[#DFC186]/55 bg-black/65 px-2.5 py-2.5 backdrop-blur-xs">
              <span className="text-[10px] font-black tracking-widest text-amber-300">전설</span>
              <div className="mt-1 flex flex-col items-center font-serif text-xl font-black leading-tight text-[#FFF7E2] sm:text-2xl">
                {g.name.split("").map((ch, i) => (
                  <span key={i}>{ch}</span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 하단: 명대사 + 고유전법 + 우하단 '» 건너뛰기' */}
        <div className="relative z-20 flex flex-col items-center px-5 pb-6 text-center sm:px-8 sm:pb-8">
          <p className="max-w-xl font-serif text-sm italic text-amber-100/95 drop-shadow sm:text-base">
            {quote}
          </p>
          <p className="mt-1.5 text-xs font-bold text-[#DFC186]">
            고유 전법 · {g.skillName}
          </p>
          <div className="mt-4 flex w-full max-w-3xl items-center justify-between gap-2">
            <span className="w-24" />
            <span className="animate-pulse text-xs font-semibold tracking-wider text-stone-300">
              빈 곳을 터치해 {currentStepNum < totalHighlights ? "다음 전설 보기" : "결과판 보기"}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playClick();
                skipToSummaryGrid();
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#DFC186]/60 bg-black/70 px-3.5 py-1.5 text-xs font-bold text-[#F5DFB0] transition hover:border-amber-300 hover:bg-amber-950/75"
            >
              <FastForward className="h-3.5 w-3.5" />
              건너뛰기
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2) 중앙 단일 대형 카드 황금 화염 점화 (영상 50:34 / 50:54 / 51:00 / 51:22 스타일)
  if (phase === "HIGHLIGHT_SEAL") {
    return (
      <div
        className={`fixed inset-0 z-[75] flex flex-col justify-between overflow-hidden text-stone-100 select-none ${
          boardShake ? "animate-gacha-shake-hard" : ""
        }`}
        style={{
          background:
            "radial-gradient(ellipse at 50% 48%, #523E29 0%, #2C2117 42%, #15100B 78%, #090705 100%)",
        }}
      >
        <header className="relative z-30 flex items-center justify-between px-5 py-4 sm:px-8">
          <span className="inline-flex items-center gap-1.5 text-base font-black text-[#F7EBD2]">
            <ChevronLeft className="h-5 w-5 text-[#D4B37B]" />
            모집 결과
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              skipToSummaryGrid();
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[#C8A76E]/60 bg-black/55 px-3.5 py-1.5 text-xs font-bold text-[#F5DFB0] hover:border-amber-300"
          >
            <FastForward className="h-3.5 w-3.5" />
            결과 바로 보기
          </button>
        </header>

        <main className="relative z-20 flex flex-1 items-center justify-center">
          {/* 원형 테이블탑 링 */}
          <div className="pointer-events-none absolute h-80 w-80 rounded-full border border-[#C8A76E]/25 bg-black/15 shadow-[inset_0_0_60px_rgba(0,0,0,0.65)] sm:h-96 sm:w-96" />

          {/* 단일 중앙 대형 영웅패 */}
          <div className="relative aspect-[2/3.1] w-44 sm:w-52">
            {sealIgnited && (
              <div className="animate-gacha-gold-blaze pointer-events-none absolute -inset-3 z-30 rounded-2xl border-2 border-yellow-100 bg-gradient-to-b from-[#FFFDE7] via-[#FDE047] to-[#F59E0B] shadow-[0_0_95px_rgba(250,204,21,1),inset_0_0_40px_rgba(255,255,255,0.95)]" />
            )}
            <div
              className={`relative flex h-full w-full items-center justify-center rounded-xl border-2 bg-gradient-to-b from-[#2E261E] via-[#1F1A14] to-[#14100C] shadow-[0_24px_50px_rgba(0,0,0,0.85)] transition-all duration-200 ${
                sealIgnited
                  ? "scale-105 border-amber-200 shadow-[0_0_75px_rgba(250,204,21,0.95)]"
                  : "border-[#6C583E]"
              }`}
            >
              <div className="pointer-events-none absolute inset-2.5 rounded-lg border border-[#8E7450]/45" />
              <Sparkles
                className={`h-16 w-16 transition-all duration-200 ${
                  sealIgnited ? "scale-125 text-amber-200 drop-shadow-[0_0_24px_rgba(254,240,138,1)]" : "text-[#9E8457]/75"
                }`}
              />
            </div>
          </div>
        </main>

        <footer className="relative z-30 pb-6 text-center text-xs font-bold tracking-widest text-amber-200/90">
          ★ 전설 명장 강림 중 ({highlightPos + 1}/{plan.highlightIndices.length})
        </footer>
      </div>
    );
  }

  // 3) '획득 성공' 5열×4행 등급순 정렬 결과판 (영상 50:28 / 51:08 / 51:14 스타일)
  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-between overflow-hidden text-stone-100 select-none"
      style={{
        background:
          "radial-gradient(ellipse at 50% 42%, #473726 0%, #2B2016 40%, #15100B 76%, #0A0705 100%)",
      }}
    >
      {/* 상단: 좌측 전법점/획득 요약 · 중앙 '획득 성공' 대형 타이틀 · 우측 닫기 */}
      <header className="relative z-30 flex items-start justify-between gap-2 px-4 pt-4 sm:px-8 sm:pt-5">
        <div className="flex flex-col gap-1 text-left text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded border border-amber-400/50 bg-black/55 px-2 py-0.5 font-mono font-bold text-amber-200">
              5★ 전설 {plan.summary.fiveStarCount}명
            </span>
            <span className="rounded border border-fuchsia-400/45 bg-black/55 px-2 py-0.5 font-mono font-bold text-fuchsia-200">
              4★ 상급 {plan.summary.fourStarCount}명
            </span>
            {plan.summary.totalTacticPoints > 0 && (
              <span className="rounded border border-emerald-400/50 bg-emerald-950/65 px-2 py-0.5 font-mono font-bold text-emerald-200">
                전법점 +{plan.summary.totalTacticPoints.toLocaleString()}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {isSimulation && (
              <span className="rounded border border-amber-400/45 bg-black/50 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                20연차 체험
              </span>
            )}
            {triggeredPity && (
              <span className="rounded border border-amber-300/75 bg-amber-500/25 px-2 py-0.5 text-[10px] font-black text-amber-200">
                ★ 천장 확정
              </span>
            )}
            {plan.summary.autoDismantledCount > 0 && (
              <span className="text-[10px] text-stone-300">
                자동 분해 {plan.summary.autoDismantledCount}건
              </span>
            )}
          </div>
        </div>

        <div className="text-center">
          <h2 className="font-serif text-2xl font-black tracking-[0.18em] text-[#FCE6B0] drop-shadow-[0_3px_14px_rgba(251,191,36,0.45)] sm:text-3xl">
            획득 성공
          </h2>
          {plan.summary.fiveStarCount >= 2 && (
            <p className="mt-0.5 text-[11px] font-black text-amber-300">
              🔥 5★ 전설 {plan.summary.fiveStarCount}명 동시 강림!
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.stopGachaPreview();
            onDone();
          }}
          className="rounded-full border border-stone-600/70 bg-black/55 px-3.5 py-1.5 text-xs font-semibold text-stone-300 transition hover:text-white"
        >
          닫기
        </button>
      </header>

      {/* 중앙: 5열 × 4행 등급순 자동 정렬 그리드 */}
      <main className="relative z-20 mx-auto flex min-h-0 w-full max-w-[820px] flex-1 flex-col items-center justify-center px-3 py-2 sm:px-6">
        <div className="grid max-h-[66vh] w-full grid-cols-4 gap-2 overflow-y-auto rounded-lg border border-[#BDA06E]/30 bg-black/30 p-2.5 shadow-[inset_0_0_32px_rgba(0,0,0,0.55)] sm:grid-cols-5 sm:gap-2.5 sm:p-3.5">
          {plan.sortedEntries.map((entry, idx) => {
            const { item, autoDismantled, autoPromoted } = entry;
            const g = item.general;
            const is5 = g.rarity >= 5;
            const is4 = g.rarity === 4;
            const imgUrl = resolveGeneralPortraitUrl(g);
            const fac = FACTION_STAMP[g.faction];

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
                style={{ animationDelay: `${Math.min(idx, 19) * 24}ms` }}
                title={is5 ? `${g.name} 클릭 시 강림 컷인 다시 보기` : g.name}
                className={`animate-card-deal group relative aspect-[1/1.18] w-full overflow-hidden rounded-md text-left transition-transform hover:scale-[1.03] focus:outline-none ${
                  is5
                    ? "border-2 border-[#FDE047] bg-[#241B0D] shadow-[0_0_24px_rgba(250,204,21,0.72)]"
                    : is4
                      ? "border-2 border-[#C084FC]/90 bg-[#1E1326] shadow-[0_0_14px_rgba(192,132,252,0.42)]"
                      : "border border-[#64748B]/75 bg-[#121822]"
                }`}
              >
                {imgUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={imgUrl}
                    alt={g.name}
                    className={`h-full w-full object-cover object-top ${
                      autoDismantled ? "opacity-55 grayscale-[35%]" : ""
                    }`}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-serif text-lg font-black text-amber-200">
                    {g.name}
                  </div>
                )}

                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/95 via-black/60 to-transparent" />

                {/* 좌상단 세력 인장 */}
                <span
                  className={`absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-[2px] border font-serif text-[10px] font-black shadow ${fac.stamp}`}
                >
                  {fac.label}
                </span>

                {/* 우상단 상태 배지: 소모 완료 / NEW / 돌파+1 */}
                {autoDismantled ? (
                  <span className="absolute right-1 top-1 rounded bg-black/80 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 ring-1 ring-emerald-400/45">
                    소모 완료
                  </span>
                ) : is5 && !item.isDuplicate ? (
                  <span className="absolute right-1 top-1 inline-flex items-center gap-0.5 rounded bg-amber-500/90 px-1.5 py-0.5 text-[9px] font-black text-stone-950 shadow">
                    <Star className="h-2.5 w-2.5 fill-stone-950" />
                    NEW
                  </span>
                ) : autoPromoted ? (
                  <span className="absolute right-1 top-1 rounded bg-black/78 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 ring-1 ring-amber-400/45">
                    돌파 +1
                  </span>
                ) : null}

                {/* 하단 무장명 */}
                <div className="absolute inset-x-0 bottom-1 px-1 text-center">
                  <p
                    className={`truncate font-serif text-xs font-black drop-shadow sm:text-[13px] ${
                      is5 ? "text-[#FEF08A]" : is4 ? "text-[#F5D0FE]" : "text-[#E2E8F0]"
                    }`}
                  >
                    {g.name}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
        {plan.summary.fiveStarCount > 0 && (
          <p className="mt-1.5 text-[10.5px] text-[#C8B89E]">
            💡 5★ 전설 카드를 클릭하면 강림 컷인을 언제든 다시 감상할 수 있습니다.
          </p>
        )}
      </main>

      {/* 하단: 영상 50:28 스타일 [확인] + [20회 모집] 원클릭 연속 바 */}
      <footer className="relative z-30 flex flex-col items-center gap-1.5 px-4 pb-5 sm:pb-6">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onDone();
            }}
            className="min-w-[148px] rounded-[3px] border border-[#E5D7BE] bg-[#F5F0E4] px-7 py-2.5 text-sm font-black text-[#2B241A] shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition hover:bg-white"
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
              className="inline-flex min-w-[196px] items-center justify-center gap-1.5 rounded-[3px] border border-[#FDE68A] bg-gradient-to-b from-[#F5D07A] via-[#DFB054] to-[#BD8934] px-7 py-2.5 text-sm font-black text-[#1E1407] shadow-[0_6px_22px_rgba(245,158,11,0.42)] transition hover:brightness-110"
            >
              {isSimulation ? <RotateCcw className="h-4 w-4" /> : <Flame className="h-4 w-4" />}
              <span>
                {isSimulation
                  ? "20회 체험 재도전"
                  : pullAgainCostLabel
                    ? `20회 모집 (${pullAgainCostLabel})`
                    : "20회 모집"}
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
