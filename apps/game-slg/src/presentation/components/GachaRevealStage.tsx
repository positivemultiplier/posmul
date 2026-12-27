"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, FastForward, Flame, RotateCcw, Sparkles, Star } from "lucide-react";
import type { GachaPullItemDto } from "@/application/use-cases/progression.use-cases";
import type { GeneralEntity } from "@/domain/entities/game-models";
import { GENERAL_SUMMON_QUOTES } from "@/domain/services/gacha-policy";
import {
  resolveCardBeatTiming,
  resolvePullAgainLabel,
  type GachaRecruitSettings,
} from "@/domain/services/gacha-reveal-choreography";
import {
  resolveGeneralEntranceClips,
  resolveGeneralMotionVideoUrl,
  resolveGeneralPortraitUrl,
} from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import { GachaBatch20RevealView } from "./GachaBatch20RevealView";
import { SeamlessCinematicPlayer } from "./SeamlessCinematicPlayer";

const FACTION_ICON: Readonly<
  Record<GeneralEntity["faction"], { src: string; label: string; stamp: string }>
> = {
  WEI: {
    src: "/assets/ui/factions/faction-wei.svg",
    label: "위",
    stamp: "border-[#60A5FA]/80 bg-[#172554]/90 text-[#DBEAFE]",
  },
  SHU: {
    src: "/assets/ui/factions/faction-shu.svg",
    label: "촉",
    stamp: "border-[#34D399]/80 bg-[#064E3B]/90 text-[#D1FAE5]",
  },
  WU: {
    src: "/assets/ui/factions/faction-wu.svg",
    label: "오",
    stamp: "border-[#F87171]/80 bg-[#7F1D1D]/90 text-[#FEE2E2]",
  },
  QUN: {
    src: "/assets/ui/factions/faction-qun.svg",
    label: "군",
    stamp: "border-[#C084FC]/80 bg-[#4C1D95]/90 text-[#F3E8FF]",
  },
};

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

type CardVisualState = "HIDDEN" | "CHARGING" | "FLASHING" | "OPEN";

interface ActiveCutinState {
  readonly item: GachaPullItemDto;
  readonly resumeNextIdx: number | null;
}

interface GachaRevealStageProps {
  readonly items: ReadonlyArray<GachaPullItemDto>;
  readonly triggeredPity: boolean;
  readonly isSimulation: boolean;
  readonly onDone: () => void;
  readonly forceFakeOut?: boolean;
  readonly fastMode?: boolean;
  readonly remainToPity?: number;
  readonly pullAgainCostLabel?: string;
  readonly recruitSettings?: GachaRecruitSettings;
  readonly onPullAgain?: () => void;
}

/** 카드 뒷면 중앙 삼국지 문양 메달리온 SVG */
function CardBackMedallion({ glow }: { readonly glow: "NONE" | "PURPLE" | "GOLD" }) {
  const strokeColor =
    glow === "GOLD" ? "#FEF08A" : glow === "PURPLE" ? "#F5D0FE" : "#9E8457";
  const ringOpacity = glow === "NONE" ? 0.52 : 0.96;

  return (
    <svg
      viewBox="0 0 120 120"
      className={`h-16 w-16 transition-all duration-200 sm:h-20 sm:w-20 ${
        glow === "GOLD"
          ? "animate-gacha-seal-ignite drop-shadow-[0_0_22px_rgba(250,204,21,0.98)]"
          : glow === "PURPLE"
            ? "animate-gacha-seal-ignite drop-shadow-[0_0_20px_rgba(217,70,239,0.95)]"
            : "opacity-75"
      }`}
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="60"
        cy="60"
        r="42"
        stroke={strokeColor}
        strokeWidth="1.5"
        strokeDasharray="6 4"
        opacity={ringOpacity}
      />
      <circle cx="60" cy="60" r="30" stroke={strokeColor} strokeWidth="2" opacity={ringOpacity} />
      <path
        d="M60 18 C72 28, 78 40, 68 50 C82 48, 92 58, 86 72 C78 66, 68 68, 66 80 C72 90, 62 102, 50 96 C54 84, 48 74, 36 74 C26 74, 22 62, 30 52 C40 56, 48 50, 48 38 C46 26, 52 20, 60 18 Z"
        stroke={strokeColor}
        strokeWidth="2.2"
        fill={glow === "GOLD" ? "rgba(250,204,21,0.35)" : glow === "PURPLE" ? "rgba(217,70,239,0.32)" : "rgba(158,132,87,0.12)"}
      />
      <circle cx="60" cy="60" r="9" stroke={strokeColor} strokeWidth="2" />
      <circle
        cx="60"
        cy="60"
        r="4"
        fill={strokeColor}
      />
    </svg>
  );
}

/**
 * 《삼국지: 난세격전》 스타일 등용 스테이지 라우터
 * - 1회 / 5회 등용: 따뜻한 등불 테이블탑 좌→우 도미노 순차 공개
 * - 20회 등용(10회 이상): 신규 5★ 중앙 황금 점화 → 강림 컷인 연타 → '획득 성공' 5열 등급순 정렬 그리드
 */
export function GachaRevealStage(props: GachaRevealStageProps) {
  if (props.items.length >= 10) {
    return (
      <GachaBatch20RevealView
        items={props.items}
        triggeredPity={props.triggeredPity}
        isSimulation={props.isSimulation}
        fastMode={Boolean(props.fastMode)}
        remainToPity={props.remainToPity}
        pullAgainCostLabel={props.pullAgainCostLabel}
        recruitSettings={props.recruitSettings}
        onPullAgain={props.onPullAgain}
        onDone={props.onDone}
      />
    );
  }
  return <GachaTabletopRevealStage {...props} />;
}

function GachaTabletopRevealStage({
  items,
  triggeredPity,
  isSimulation,
  onDone,
  forceFakeOut = false,
  fastMode = false,
  remainToPity,
  onPullAgain,
}: GachaRevealStageProps) {
  const firstFiveStarIdx = useMemo(
    () => items.findIndex((it) => it.general.rarity >= 5),
    [items]
  );
  const hasFiveStar = firstFiveStarIdx >= 0;

  const [cardStates, setCardStates] = useState<CardVisualState[]>(() =>
    items.map(() => "HIDDEN")
  );
  const [fakeOutPurpleIdx, setFakeOutPurpleIdx] = useState<number | null>(null);
  const [burstMap, setBurstMap] = useState<Readonly<Record<number, number>>>({});
  const [boardShake, setBoardShake] = useState(false);
  const [cursorIdx, setCursorIdx] = useState<number>(0);
  const [pausedByCutin, setPausedByCutin] = useState(false);
  const [activeCutin, setActiveCutin] = useState<ActiveCutinState | null>(null);

  const timersRef = useRef<number[]>([]);
  const cardStatesRef = useRef<CardVisualState[]>(cardStates);

  useEffect(() => {
    cardStatesRef.current = cardStates;
  }, [cardStates]);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const setCardStateAt = useCallback((idx: number, nextState: CardVisualState) => {
    setCardStates((prev) => {
      if (prev[idx] === nextState) return prev;
      const copy = [...prev];
      copy[idx] = nextState;
      cardStatesRef.current = copy;
      return copy;
    });
  }, []);

  const triggerShake = useCallback(() => {
    setBoardShake(true);
    scheduleTimer(() => setBoardShake(false), 420);
  }, [scheduleTimer]);

  const allOpen = useMemo(
    () => cardStates.length > 0 && cardStates.every((s) => s === "OPEN"),
    [cardStates]
  );

  // 좌→우 순차 테이블탑 도미노 공개 코레오그래피
  useEffect(() => {
    if (pausedByCutin) return;
    if (cursorIdx >= items.length) return;
    if (cardStatesRef.current[cursorIdx] === "OPEN") {
      setCursorIdx((prev) => prev + 1);
      return;
    }

    const item = items[cursorIdx];
    if (!item) return;

    const rarity = item.general.rarity;
    const isFakeOutTarget = Boolean(forceFakeOut && cursorIdx === firstFiveStarIdx);
    const timing = resolveCardBeatTiming({
      rarity,
      isDuplicate: item.isDuplicate,
      isSimulation,
      fastMode,
      batchSize: items.length,
      isFakeOutTarget,
    });

    const leadInMs = cursorIdx === 0 ? (fastMode ? 110 : 230) : 0;

    const startCardSequence = () => {
      // 3★: 지체 없이 경쾌하게 즉시 공개
      if (timing.chargeMs === 0 && timing.flashMs === 0) {
        setCardStateAt(cursorIdx, "OPEN");
        soundEngine.playClick();
        scheduleTimer(() => {
          setCursorIdx(cursorIdx + 1);
        }, timing.postOpenGapMs);
        return;
      }

      // 4★ / 5★: 뒷면 문양 점화 (CHARGING)
      setCardStateAt(cursorIdx, "CHARGING");
      if (isFakeOutTarget) {
        setFakeOutPurpleIdx(cursorIdx);
        scheduleTimer(() => {
          setFakeOutPurpleIdx(null);
          if (!soundEngine.isMuted()) {
            soundEngine.playWallBreach();
            soundEngine.playWarDrum();
          }
          triggerShake();
        }, Math.round(timing.chargeMs * 0.52));
      } else if (rarity >= 5 && !soundEngine.isMuted()) {
        soundEngine.playWarDrum();
      }

      // 카드 전면 빛벽 폭발 (FLASHING)
      scheduleTimer(() => {
        setFakeOutPurpleIdx(null);
        setCardStateAt(cursorIdx, "FLASHING");
        if (rarity >= 5) {
          triggerShake();
          soundEngine.playFanfare(true);
          soundEngine.playTreasureDrop();
        } else {
          soundEngine.playLevelupChime();
        }

        // 카드 공개 (OPEN) + 5★ 신규/시뮬은 풀스크린 강림 컷인으로 일시 정지
        scheduleTimer(() => {
          setCardStateAt(cursorIdx, "OPEN");
          setBurstMap((prev) => ({ ...prev, [cursorIdx]: Date.now() }));

          if (timing.interruptForCutin) {
            setPausedByCutin(true);
            setActiveCutin({ item, resumeNextIdx: cursorIdx + 1 });
          } else {
            scheduleTimer(() => {
              setCursorIdx(cursorIdx + 1);
            }, timing.postOpenGapMs);
          }
        }, timing.flashMs);
      }, timing.chargeMs);
    };

    if (leadInMs > 0) {
      scheduleTimer(startCardSequence, leadInMs);
    } else {
      startCardSequence();
    }

    return () => clearAllTimers();
  }, [
    cursorIdx,
    pausedByCutin,
    items,
    forceFakeOut,
    firstFiveStarIdx,
    isSimulation,
    fastMode,
    setCardStateAt,
    scheduleTimer,
    clearAllTimers,
    triggerShake,
  ]);

  useEffect(() => {
    return () => {
      clearAllTimers();
      soundEngine.stopGachaPreview();
      soundEngine.setCinematicDucking(false);
    };
  }, [clearAllTimers]);

  const closeCutin = useCallback(() => {
    const resumeIdx = activeCutin?.resumeNextIdx ?? null;
    setActiveCutin(null);
    setPausedByCutin(false);
    if (resumeIdx !== null) {
      setCursorIdx(resumeIdx);
    }
  }, [activeCutin]);

  const revealAll = useCallback(() => {
    clearAllTimers();
    setFakeOutPurpleIdx(null);
    setActiveCutin(null);
    setPausedByCutin(false);
    const openStates: CardVisualState[] = items.map(() => "OPEN");
    cardStatesRef.current = openStates;
    setCardStates(openStates);
    setCursorIdx(items.length);
    if (hasFiveStar) {
      triggerShake();
      soundEngine.playFanfare(true);
    } else {
      soundEngine.playLevelupChime();
    }
  }, [clearAllTimers, items, hasFiveStar, triggerShake]);

  // Space / Enter 키로 컷인 닫기 또는 즉시 전체 공개
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      if (activeCutin) {
        closeCutin();
      } else if (!allOpen) {
        revealAll();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCutin, allOpen, closeCutin, revealAll]);

  const handleCardClick = (idx: number) => {
    const state = cardStates[idx];
    const item = items[idx];
    if (!item) return;

    if (state !== "OPEN") {
      revealAll();
      return;
    }

    if (item.general.rarity >= 5) {
      soundEngine.playFanfare(true);
      setActiveCutin({ item, resumeNextIdx: null });
    }
  };

  const fiveStarCount = useMemo(
    () => items.filter((i) => i.general.rarity >= 5).length,
    [items]
  );

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-between overflow-hidden text-stone-100 select-none"
      style={{
        background:
          "radial-gradient(ellipse at 50% 45%, #463727 0%, #2B2117 38%, #16110C 74%, #0B0806 100%)",
      }}
    >
      {/* 따뜻한 테이블탑 미세 격자/양피지 광원 + 하단 고전 동전 장식 */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% 44%, rgba(251,191,36,0.16) 0%, transparent 56%)",
        }}
      />
      <div className="pointer-events-none absolute bottom-16 right-[14%] hidden opacity-40 sm:block" aria-hidden="true">
        <div className="relative h-14 w-28">
          <div className="absolute left-0 top-3 h-7 w-7 rounded-full border-2 border-[#B89763] bg-[#5C472D]/80 shadow-lg">
            <div className="mx-auto mt-[7px] h-2.5 w-2.5 border border-[#B89763] bg-[#1A130D]" />
          </div>
          <div className="absolute left-6 top-5 h-7 w-7 rounded-full border-2 border-[#C8A76E] bg-[#6B5335]/85 shadow-lg">
            <div className="mx-auto mt-[7px] h-2.5 w-2.5 border border-[#C8A76E] bg-[#1A130D]" />
          </div>
          <div className="absolute left-16 top-1 h-7 w-7 rounded-full border-2 border-[#A68754] bg-[#4F3D26]/75 shadow-lg">
            <div className="mx-auto mt-[7px] h-2.5 w-2.5 border border-[#A68754] bg-[#1A130D]" />
          </div>
        </div>
      </div>

      {/* 상단 바: 좌측 ‹ 모집 결과 / 우측 스킵·닫기 */}
      <header className="relative z-30 flex items-center justify-between px-4 py-3.5 sm:px-7 sm:py-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.stopGachaPreview();
              soundEngine.setCinematicDucking(false);
              onDone();
            }}
            className="inline-flex items-center gap-1.5 text-base font-black tracking-wide text-[#F7EBD2] transition hover:text-amber-200 sm:text-lg"
          >
            <ChevronLeft className="h-5 w-5 text-[#D4B37B]" />
            모집 결과
          </button>
          {isSimulation && (
            <span className="rounded border border-amber-400/45 bg-black/50 px-2 py-0.5 text-[10.5px] font-bold text-amber-200">
              체험 소환
            </span>
          )}
          {triggeredPity && (
            <span className="rounded border border-amber-300/75 bg-amber-500/25 px-2 py-0.5 text-[10.5px] font-black text-amber-200">
              ★ 천장 확정
            </span>
          )}
          {allOpen && fiveStarCount >= 2 && (
            <span className="rounded-full border border-amber-300 bg-gradient-to-r from-amber-600 to-rose-600 px-2.5 py-0.5 text-[11px] font-black text-white shadow-[0_0_16px_rgba(251,191,36,0.7)]">
              🔥 5★ {fiveStarCount}장 동시 강림
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!allOpen && (
            <button
              type="button"
              onClick={revealAll}
              className="inline-flex items-center gap-1 rounded-full border border-[#C8A76E]/60 bg-black/55 px-3.5 py-1.5 text-xs font-bold text-[#F5DFB0] transition hover:border-amber-300 hover:bg-amber-950/60"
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
            className="rounded-full border border-stone-600/70 bg-black/55 px-3.5 py-1.5 text-xs font-semibold text-stone-300 transition hover:text-white"
          >
            닫기
          </button>
        </div>
      </header>

      {/* 중앙: 테이블탑 영웅패 그리드 (1연 / 5연 / 20연) */}
      <main
        className={`relative z-20 mx-auto flex w-full max-w-[1060px] flex-1 flex-col items-center justify-center px-4 py-2 ${
          boardShake ? "animate-gacha-shake-hard" : ""
        }`}
      >
        <div
          className={`grid w-full items-stretch gap-3 sm:gap-4 ${
            items.length === 1
              ? "mx-auto max-w-[240px] grid-cols-1"
              : items.length > 5
                ? "max-h-[64vh] grid-cols-2 overflow-y-auto px-1.5 py-2 sm:grid-cols-5"
                : "grid-cols-2 sm:grid-cols-5"
          }`}
        >
          {items.map((item, idx) => {
            const state = cardStates[idx] ?? "HIDDEN";
            const isOpen = state === "OPEN";
            const isCharging = state === "CHARGING";
            const isFlashing = state === "FLASHING";
            const is5 = item.general.rarity >= 5;
            const is4 = item.general.rarity === 4;
            const isPurpleFakeOut = fakeOutPurpleIdx === idx;
            const imgUrl = resolveGeneralPortraitUrl(item.general);
            const fac = FACTION_ICON[item.general.faction];

            const medallionGlow: "NONE" | "PURPLE" | "GOLD" = isCharging
              ? isPurpleFakeOut || is4
                ? "PURPLE"
                : is5
                  ? "GOLD"
                  : "NONE"
              : "NONE";

            return (
              <button
                key={`${item.general.id}-${idx}`}
                type="button"
                onClick={() => handleCardClick(idx)}
                style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
                className="animate-card-deal perspective-1000 group relative block aspect-[2/3] w-full text-left focus:outline-none sm:aspect-[3/4.3]"
              >
                {/* FLASHING 단계: 카드 전체를 덮는 보라빛 / 황금 화염 광벽 */}
                {isFlashing && (
                  <div
                    className={`pointer-events-none absolute -inset-1 z-30 rounded-xl ${
                      is5
                        ? "animate-gacha-gold-blaze border-2 border-yellow-100 bg-gradient-to-b from-[#FFFCE0] via-[#FDE047] to-[#F59E0B] shadow-[0_0_70px_rgba(250,204,21,0.98),inset_0_0_32px_rgba(255,255,255,0.9)]"
                        : "animate-gacha-gold-blaze border-2 border-fuchsia-100 bg-gradient-to-b from-[#FDF4FF] via-[#F0ABFC] to-[#C026D3] shadow-[0_0_55px_rgba(217,70,239,0.95),inset_0_0_28px_rgba(255,255,255,0.85)]"
                    }`}
                  />
                )}

                <div
                  className={`preserve-3d relative h-full w-full transition-transform duration-300 ease-out ${
                    isOpen ? "rotate-y-180" : ""
                  }`}
                >
                  {/* 뒷면: 스포일러 없는 고전 암청동 카드백 + 점화 시 문양 광원 */}
                  <div
                    className={`backface-hidden absolute inset-0 flex items-center justify-center overflow-hidden rounded-lg border bg-gradient-to-b from-[#2A231C] via-[#1E1914] to-[#15110D] shadow-[0_14px_30px_rgba(0,0,0,0.68)] transition-all duration-200 ${
                      medallionGlow === "GOLD"
                        ? "border-amber-300 shadow-[0_0_42px_rgba(250,204,21,0.85)]"
                        : medallionGlow === "PURPLE"
                          ? "border-fuchsia-400 shadow-[0_0_36px_rgba(217,70,239,0.75)]"
                          : "border-[#5E4D36]/80"
                    }`}
                  >
                    {/* 내부 이중 금선 프레임 */}
                    <div
                      className={`pointer-events-none absolute inset-2 rounded border ${
                        medallionGlow === "GOLD"
                          ? "border-amber-200/80"
                          : medallionGlow === "PURPLE"
                            ? "border-fuchsia-300/75"
                            : "border-[#7A6444]/40"
                      }`}
                    />
                    {/* 점화 시 중앙 방사형 빛무리 */}
                    {medallionGlow !== "NONE" && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            medallionGlow === "GOLD"
                              ? "radial-gradient(circle at center, rgba(254,240,138,0.65) 0%, rgba(245,158,11,0.28) 45%, transparent 76%)"
                              : "radial-gradient(circle at center, rgba(245,208,254,0.62) 0%, rgba(192,38,211,0.26) 45%, transparent 76%)",
                        }}
                      />
                    )}
                    <CardBackMedallion glow={medallionGlow} />
                  </div>

                  {/* 앞면: 깔끔한 풀블리드 초상 + 세력 인장 + 등급 광원 테두리 */}
                  <div
                    className={`backface-hidden rotate-y-180 absolute inset-0 overflow-hidden rounded-lg bg-[#16120E] transition-shadow ${
                      is5
                        ? "border-[2.5px] border-[#FDE047] shadow-[0_0_34px_rgba(250,204,21,0.88),0_12px_28px_rgba(0,0,0,0.7)] group-hover:shadow-[0_0_46px_rgba(250,204,21,1)]"
                        : is4
                          ? "border-2 border-[#E879F9] shadow-[0_0_24px_rgba(217,70,239,0.75),0_10px_24px_rgba(0,0,0,0.65)]"
                          : "border border-[#7E715C]/80 shadow-[0_10px_24px_rgba(0,0,0,0.65)]"
                    }`}
                  >
                    {/* 오픈 직후 잔광 플래시 */}
                    {burstMap[idx] && (is5 || is4) && (
                      <div
                        key={burstMap[idx]}
                        className={`animate-gacha-flip-burst pointer-events-none absolute inset-0 z-20 ${
                          is5
                            ? "bg-gradient-to-tr from-amber-300/80 via-yellow-100/95 to-amber-400/75"
                            : "bg-gradient-to-tr from-fuchsia-400/60 via-pink-100/75 to-purple-400/55"
                        }`}
                      />
                    )}

                    {imgUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={imgUrl}
                        alt={item.general.name}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-stone-900 font-serif text-2xl font-black text-amber-200">
                        {item.general.name}
                      </div>
                    )}

                    {/* 하단 어두운 그라데이션 스크림 */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/95 via-black/60 to-transparent" />

                    {/* 좌상단 소형 세력 인장 */}
                    <span
                      className={`absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-[3px] border font-serif text-[11px] font-black shadow ${fac.stamp}`}
                    >
                      {fac.label}
                    </span>

                    {/* 우상단 5★ 전용 미세 별표 / 신규 표시 */}
                    {is5 && (
                      <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-[3px] border border-amber-300/80 bg-black/75 px-1.5 py-0.5 text-[9.5px] font-black text-amber-300 shadow">
                        <Star className="h-2.5 w-2.5 fill-amber-300" />
                        {!item.isDuplicate ? "NEW" : "5★"}
                      </span>
                    )}

                    {/* 중복 돌파 스탬프 (얼굴을 가리지 않는 하단 중앙 배치) */}
                    {item.isDuplicate && !isSimulation && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-12 flex justify-center">
                        <span className="rounded bg-black/72 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-200/95 ring-1 ring-amber-400/35 backdrop-blur-[2px]">
                          돌파 완료 · ★+1
                        </span>
                      </div>
                    )}

                    {/* 하단 중앙 무장 이름 */}
                    <div className="absolute inset-x-0 bottom-0 px-2 pb-2.5 pt-4 text-center">
                      <p
                        className={`truncate font-serif text-sm font-black tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] sm:text-base ${
                          is5
                            ? "text-[#FEF08A]"
                            : is4
                              ? "text-[#FAE8FF]"
                              : "text-[#F7EFE0]"
                        }`}
                      >
                        {item.general.name}
                      </p>
                      <p className="truncate text-[10px] font-medium text-stone-300/85">
                        {item.general.skillName}
                      </p>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </main>

      {/* 하단 액션 바: 공개 완료 시 확인 / 다시 모집 + 천장 카운트 */}
      <footer className="relative z-30 flex min-h-[112px] flex-col items-center justify-center px-4 pb-5 pt-2">
        {allOpen ? (
          <div className="animate-gacha-action-reveal flex flex-col items-center gap-2.5">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.stopGachaPreview();
                  soundEngine.setCinematicDucking(false);
                  onDone();
                }}
                className="min-w-[144px] rounded border border-[#A8926E]/75 bg-gradient-to-b from-[#E5DEC9] to-[#C8BEA5] px-6 py-2.5 text-sm font-black text-[#2A2116] shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition hover:brightness-105 active:scale-[0.98]"
              >
                확인
              </button>
              {onPullAgain && (
                <button
                  type="button"
                  onClick={onPullAgain}
                  className="inline-flex min-w-[172px] items-center justify-center gap-1.5 rounded border border-[#FDE68A] bg-gradient-to-b from-[#F5D37E] via-[#D9A74A] to-[#B6822A] px-6 py-2.5 text-sm font-black text-[#1E1408] shadow-[0_6px_22px_rgba(217,167,74,0.45)] transition hover:brightness-110 active:scale-[0.98]"
                >
                  <RotateCcw className="h-4 w-4" />
                  {resolvePullAgainLabel(items.length)}
                </button>
              )}
            </div>
            {typeof remainToPity === "number" ? (
              <p className="text-xs font-semibold tracking-wide text-[#D6C5A5]/90">
                <span className="font-black text-[#FDE047]">{remainToPity}회</span> 추가 모집 시 5★ 전설 무장 확정 획득
                {hasFiveStar && " · 5★ 카드 클릭 시 강림 연출 다시 보기"}
              </p>
            ) : hasFiveStar ? (
              <p className="text-xs font-medium text-[#D6C5A5]/80">
                5★ 무장 카드를 클릭하면 강림 컷인을 다시 볼 수 있습니다
              </p>
            ) : null}
          </div>
        ) : (
          <button
            type="button"
            onClick={revealAll}
            className="text-xs font-semibold tracking-wider text-[#D6C5A5]/75 transition hover:text-amber-200"
          >
            영웅패 순차 공개 중... · 화면 클릭 또는 Space로 즉시 공개
          </button>
        )}
      </footer>

      {/* 5★ 명장 강림 풀스크린 컷인 (도미노 도중 5★ 등장 시 일시 정지 → 닫으면 다음 카드 자동 재개) */}
      {activeCutin && (
        <div
          key={`${activeCutin.item.general.code}-${activeCutin.resumeNextIdx ?? "replay"}`}
          onClick={closeCutin}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center overflow-hidden bg-black/92 p-4"
        >
          <div className="animate-flash-burst pointer-events-none fixed inset-0 z-40 bg-gradient-to-tr from-amber-200/75 via-yellow-50/90 to-amber-300/75" />
          <div
            className="animate-sunburst-spin pointer-events-none fixed h-[110vmax] w-[110vmax] opacity-25"
            style={{
              background:
                "repeating-conic-gradient(from 0deg, rgba(251,191,36,0.55) 0deg 8deg, transparent 8deg 24deg)",
            }}
          />

          <div className="animate-cutin relative z-10 grid w-full max-w-3xl grid-cols-1 items-center gap-6 rounded-2xl border-2 border-amber-400/85 bg-gradient-to-br from-stone-900/95 via-[#181410]/96 to-black p-5 shadow-[0_0_120px_rgba(245,158,11,0.55)] sm:grid-cols-[270px_1fr] sm:p-7">
            <div className="relative mx-auto aspect-[3/4] w-60 overflow-hidden rounded-xl border-2 border-amber-300 shadow-[0_0_45px_rgba(250,204,21,0.55)] sm:w-full">
              <SeamlessCinematicPlayer
                clips={resolveGeneralEntranceClips(activeCutin.item.general)}
                idleLoopUrl={resolveGeneralMotionVideoUrl(activeCutin.item.general)}
                posterUrl={resolveGeneralPortraitUrl(activeCutin.item.general)}
                alt={activeCutin.item.general.name}
                playEntrance={true}
                motionEnabled={true}
                enableNativeAudio={true}
                playbackRate={1.0}
              >
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 to-transparent" />
                <div className="pointer-events-none absolute inset-x-2 bottom-8 z-10 flex justify-center">
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-amber-300/80 bg-[#201308]/90 px-2.5 py-0.5 font-serif text-[11px] font-black tracking-widest text-[#FFF3D1] shadow-lg">
                    <Flame className="h-3 w-3 text-amber-300" />
                    {activeCutin.item.general.skillName}
                  </span>
                </div>
                <div className="absolute left-2 top-2 flex items-center gap-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={FACTION_ICON[activeCutin.item.general.faction].src}
                    alt={FACTION_ICON[activeCutin.item.general.faction].label}
                    className="h-8 w-8 drop-shadow"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getBestTroopIcon(activeCutin.item.general)}
                    alt="주력 병종"
                    className="h-8 w-8 drop-shadow"
                  />
                </div>
                <div className="absolute bottom-2 left-2 right-2 flex items-center justify-center gap-0.5">
                  {Array.from({ length: activeCutin.item.general.rarity }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-amber-300 text-amber-300 drop-shadow" />
                  ))}
                </div>
              </SeamlessCinematicPlayer>
            </div>

            <div className="text-left">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/75 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-black tracking-wider text-amber-200">
                  <Sparkles className="h-3 w-3" />
                  5★ 명장 강림
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-black tracking-wider ${
                    activeCutin.item.isDuplicate
                      ? "border-sky-400/70 bg-sky-500/20 text-sky-200"
                      : "border-emerald-400/80 bg-emerald-500/25 text-emerald-200"
                  }`}
                >
                  {activeCutin.item.isDuplicate ? "돌파 +1" : "NEW"}
                </span>
                {triggeredPity && (
                  <span className="rounded-full border border-amber-300 bg-gradient-to-r from-amber-600/80 to-yellow-500/80 px-2 py-0.5 text-[10px] font-black text-black">
                    ★ 천장 확정
                  </span>
                )}
              </div>

              <h3 className="mt-3 font-serif text-4xl font-black tracking-tight text-white">
                {activeCutin.item.general.name}
              </h3>
              <p className="mt-1 text-sm font-bold text-amber-300">
                고유 전법 · [{activeCutin.item.general.skillName}]
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-amber-400/20 bg-black/45 p-3 text-xs">
                {[
                  { label: "무력", val: activeCutin.item.general.might, color: "bg-red-500" },
                  { label: "지력", val: activeCutin.item.general.intellect, color: "bg-sky-400" },
                  { label: "통솔", val: activeCutin.item.general.leadership, color: "bg-emerald-400" },
                  { label: "속도", val: activeCutin.item.general.speed, color: "bg-amber-400" },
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
                {GENERAL_SUMMON_QUOTES[activeCutin.item.general.code] ??
                  "주군의 천하 대업을 위해 이 한 몸 바치겠소!"}
                &rdquo;
              </p>

              <p className="mt-5 text-center text-xs font-semibold tracking-wider text-[#D6C5A5]/85 sm:text-right">
                빈 곳을 터치해 닫기
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
