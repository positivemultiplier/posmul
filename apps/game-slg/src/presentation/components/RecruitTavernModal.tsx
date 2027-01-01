"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  Coins,
  Crown,
  Flame,
  Gift,
  Info,
  Lock,
  Music,
  ScrollText,
  Settings2,
  Sparkles,
  Unlock,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import type { GachaPullResponseDto } from "@/application/use-cases/progression.use-cases";
import type { GeneralEntity, PlayerEntity, PlayerGeneralEntity, SeasonConfig } from "@/domain/entities/game-models";
import type { ChronicleEvaluation } from "@/domain/services/chronicle-and-boss";
import {
  GACHA_BANNERS,
  GACHA_MULTI20_GOLD_COST,
  GACHA_MULTI5_GOLD_COST,
  GACHA_SINGLE_GOLD_COST,
  getBannerEffectiveRules,
  isGachaBannerUnlocked,
  rollGachaGenerals,
  type GachaBannerId,
  type GachaRollCount,
} from "@/domain/services/gacha-policy";
import {
  DEFAULT_GACHA_RECRUIT_SETTINGS,
  type GachaRecruitSettings,
} from "@/domain/services/gacha-reveal-choreography";
import { resolveStorageCapBreakdown } from "@/domain/services/castle-buildings-policy";
import { getFreeSummonCooldownSeconds } from "@/domain/services/quest-policy";
import { computeSyncedResources } from "@/domain/services/resource-sync.service";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import { useSharedNowMs } from "../hooks/useSharedClock";
import { BondsAndBreakthroughPanel } from "./BondsAndBreakthroughPanel";
import { GachaBannerSidebar } from "./GachaBannerSidebar";
import { GachaRevealStage } from "./GachaRevealStage";
import { HegemonyGachaPacksPanel } from "./HegemonyGachaPacksPanel";
import { HeroAndTacticsCodex } from "./HeroAndTacticsCodex";
import { TacticsHeroCard } from "./TacticsHeroCard";

interface RecruitTavernModalProps {
  readonly season: SeasonConfig;
  readonly player: PlayerEntity;
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly chronicles?: ReadonlyArray<ChronicleEvaluation>;
  readonly isPending: boolean;
  readonly lastPull: GachaPullResponseDto | null;
  readonly onPull: (rolls: GachaRollCount, bannerId: GachaBannerId) => void;
  readonly onFreePull: (bannerId: GachaBannerId) => void;
  readonly onOpenChronicle?: () => void;
  readonly onClose: () => void;
}

const TROOP_LIST: TroopType[] = ["CAVALRY", "SHIELD", "ARCHER", "SPEAR", "SIEGE"];

export function RecruitTavernModal({
  season,
  player,
  allGenerals,
  myGenerals,
  chronicles = [],
  isPending,
  lastPull,
  onPull,
  onFreePull,
  onOpenChronicle,
  onClose,
}: RecruitTavernModalProps) {
  const [tab, setTab] = useState<"SUMMON" | "CODEX">("SUMMON");
  const [bannerId, setBannerId] = useState<GachaBannerId>("WARRIOR_PICKUP");
  const [showRates, setShowRates] = useState(false);
  const [previewingAudio, setPreviewingAudio] = useState(false);
  const [stageOpen, setStageOpen] = useState(false);
  const [stageKey, setStageKey] = useState(0);
  const [forceFakeOut, setForceFakeOut] = useState(false);
  const [fastMode, setFastMode] = useState(false);
  const [multiMode, setMultiMode] = useState<5 | 20>(20);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [recruitSettings, setRecruitSettings] = useState<GachaRecruitSettings>(() => {
    if (typeof window === "undefined") return DEFAULT_GACHA_RECRUIT_SETTINGS;
    try {
      const raw = window.localStorage.getItem("posmul_slg_gacha_recruit_settings_v1");
      if (!raw) return DEFAULT_GACHA_RECRUIT_SETTINGS;
      const parsed = JSON.parse(raw) as Partial<GachaRecruitSettings>;
      return {
        autoDismantle3Star: Boolean(parsed.autoDismantle3Star),
        autoDismantle4Star: Boolean(parsed.autoDismantle4Star),
        autoPromoteDuplicates: parsed.autoPromoteDuplicates ?? true,
      };
    } catch {
      return DEFAULT_GACHA_RECRUIT_SETTINGS;
    }
  });
  const [simPull, setSimPull] = useState<GachaPullResponseDto | null>(null);
  const [simRolls, setSimRolls] = useState<5 | 20>(5);
  const [showcaseIdx, setShowcaseIdx] = useState(0);
  // 삼국지: 천하결전 스타일 세션 멸망전 누적 전적 (총 뽑기 수 · 5★ 수 · 소비 금화)
  const [sessionStats, setSessionStats] = useState({ totalRolls: 0, fiveStarCount: 0 });
  const awaitingRealPullRef = useRef(false);
  const nowMs = useSharedNowMs(1000);
  const syncedGold = useMemo(() => {
    const storageCap = resolveStorageCapBreakdown(player.buildings?.warehouse ?? 2).totalCap;
    const effectiveSpeed = Math.max(1, season.speedMultiplier ?? 1);
    return computeSyncedResources({ ...player, storageCap }, effectiveSpeed, nowMs).gold;
  }, [player, season.speedMultiplier, nowMs]);

  const completedChronicleIds = useMemo(
    () => new Set(chronicles.filter((c) => c.completed).map((c) => c.spec.id)),
    [chronicles]
  );

  const chronicleById = useMemo(
    () => new Map(chronicles.map((c) => [c.spec.id, c])),
    [chronicles]
  );

  const permanentBanners = useMemo(
    () => GACHA_BANNERS.filter((b) => b.kind === "PERMANENT"),
    []
  );
  const hegemonyBanners = useMemo(
    () => GACHA_BANNERS.filter((b) => b.kind === "HEGEMONY"),
    []
  );

  const activeBanner = GACHA_BANNERS.find((b) => b.id === bannerId) ?? GACHA_BANNERS[0]!;
  const activeUnlocked = isGachaBannerUnlocked(activeBanner.id, completedChronicleIds);
  const activeChronicle = activeBanner.requiredChronicleId
    ? chronicleById.get(activeBanner.requiredChronicleId) ?? null
    : null;
  const activeRules = getBannerEffectiveRules(activeBanner.id);

  const unlockedHegemonyCount = hegemonyBanners.filter((b) =>
    isGachaBannerUnlocked(b.id, completedChronicleIds)
  ).length;

  const featuredGenerals = useMemo(() => {
    const byCode = new Map(allGenerals.map((g) => [g.code, g]));
    return activeBanner.featuredCodes
      .map((c) => byCode.get(c))
      .filter((g): g is GeneralEntity => Boolean(g));
  }, [allGenerals, activeBanner]);

  const ownedByGeneralId = useMemo(
    () => new Map(myGenerals.map((pg) => [pg.generalId, pg])),
    [myGenerals]
  );

  const showcaseGeneral =
    featuredGenerals[showcaseIdx % Math.max(1, featuredGenerals.length)] ?? allGenerals[0] ?? null;

  // 실제 서버 뽑기 응답(lastPull)이 새로 도착하면 즉시 5단계 시네마틱 스테이지 오픈!
  useEffect(() => {
    if (!awaitingRealPullRef.current || !lastPull || lastPull.items.length === 0) return;
    awaitingRealPullRef.current = false;
    setSimPull(null);
    setForceFakeOut(false);
    const fiveCount = lastPull.items.filter((i) => i.general.rarity >= 5).length;
    setSessionStats((prev) => ({
      totalRolls: prev.totalRolls + lastPull.items.length,
      fiveStarCount: prev.fiveStarCount + fiveCount,
    }));
    setStageKey((k) => k + 1);
    setStageOpen(true);
  }, [lastPull]);

  useEffect(() => {
    return () => soundEngine.stopGachaPreview();
  }, []);

  const triggerRealSummon = (rolls: GachaRollCount) => {
    if (!activeUnlocked) return;
    setSimPull(null);
    setForceFakeOut(false);
    awaitingRealPullRef.current = true;
    soundEngine.playGachaSummonEpic();
    onPull(rolls, bannerId);
  };

  const triggerFreeSummon = () => {
    if (!activeUnlocked) return;
    setSimPull(null);
    setForceFakeOut(false);
    awaitingRealPullRef.current = true;
    soundEngine.playGachaSummonEpic();
    onFreePull(bannerId);
  };

  const freeCooldownSec = getFreeSummonCooldownSeconds(
    player.lastFreeSummonAt,
    season.speedMultiplier
  );

  const updateRecruitSettings = (patch: Partial<GachaRecruitSettings>) => {
    setRecruitSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem("posmul_slg_gacha_recruit_settings_v1", JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const triggerSimulatedSummon = (withFakeOut = false, rolls: 5 | 20 = 5) => {
    awaitingRealPullRef.current = false;
    const rolled = rollGachaGenerals({
      pool: allGenerals,
      rolls,
      currentPityCount: activeRules.pityLimit - 1,
      seed: Date.now(),
      bannerId,
    });
    const seenInBatch = new Set<string>();
    const simItems = rolled.pickedGenerals.map((g) => {
      const dup = seenInBatch.has(g.id);
      seenInBatch.add(g.id);
      return { general: g, isDuplicate: dup };
    });
    setSimRolls(rolls);
    setSimPull({
      items: simItems,
      triggeredPity: rolled.triggeredPity,
      nextPityCount: rolled.nextPityCount,
    });
    setSessionStats((prev) => ({
      totalRolls: prev.totalRolls + simItems.length,
      fiveStarCount: prev.fiveStarCount + simItems.filter((i) => i.general.rarity >= 5).length,
    }));
    setForceFakeOut(withFakeOut);
    soundEngine.playGachaSummonEpic();
    setStageKey((k) => k + 1);
    setStageOpen(true);
  };

  const toggleThemePreview = () => {
    if (previewingAudio) {
      soundEngine.stopGachaPreview();
      setPreviewingAudio(false);
    } else {
      soundEngine.playGachaSummonEpic();
      setPreviewingAudio(true);
      window.setTimeout(() => setPreviewingAudio(false), 9000);
    }
  };

  // 배너·대표 무장 전환 시 초상화 즉시 표시를 위한 경량 프리로드
  useEffect(() => {
    if (typeof window === "undefined") return;
    const urls = new Set<string>();
    for (const fg of featuredGenerals) {
      const u = resolveGeneralPortraitUrl(fg);
      if (u) urls.add(u);
    }
    for (const b of GACHA_BANNERS) {
      const firstCode = b.featuredCodes[0];
      const g = firstCode ? allGenerals.find((x) => x.code === firstCode) : undefined;
      if (g) {
        const u = resolveGeneralPortraitUrl(g);
        if (u) urls.add(u);
      }
    }
    urls.forEach((src) => {
      const img = new window.Image();
      img.src = src;
    });
  }, [featuredGenerals, allGenerals]);

  const activeReveal = simPull ?? lastPull;
  const remainToPity = Math.max(1, activeRules.pityLimit - player.gachaPityCount);
  const isPityNear = remainToPity <= 5;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-2 backdrop-blur-md">
      {/* 5단계 풀스크린 시네마틱 뽑기 연출 스테이지 */}
      {stageOpen && activeReveal && activeReveal.items.length > 0 && (
        <GachaRevealStage
          key={stageKey}
          items={activeReveal.items}
          triggeredPity={activeReveal.triggeredPity}
          isSimulation={Boolean(simPull)}
          forceFakeOut={forceFakeOut}
          fastMode={fastMode}
          remainToPity={remainToPity}
          pullAgainCostLabel={
            activeReveal.items.length >= 20
              ? `금화 ${GACHA_MULTI20_GOLD_COST.toLocaleString()}`
              : activeReveal.items.length === 5
                ? `금화 ${GACHA_MULTI5_GOLD_COST.toLocaleString()}`
                : `금화 ${GACHA_SINGLE_GOLD_COST.toLocaleString()}`
          }
          recruitSettings={recruitSettings}
          onPullAgain={
            simPull
              ? () => triggerSimulatedSummon(forceFakeOut, simRolls)
              : activeUnlocked
                ? () =>
                    triggerRealSummon(
                      activeReveal.items.length >= 20 ? 20 : activeReveal.items.length === 5 ? 5 : 1
                    )
                : undefined
          }
          onDone={() => {
            soundEngine.stopGachaPreview();
            setStageOpen(false);
            setSimPull(null);
          }}
        />
      )}

      <div className="slg-frame slg-modal-shell relative flex flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/55">
        {/* 서버 등용 응답 대기용 초경량 오버레이 */}
        {isPending && awaitingRealPullRef.current && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#080B10]/85 backdrop-blur-sm">
            <Sparkles className="h-10 w-10 animate-spin text-[#F0D395]" />
            <p className="mt-3 text-sm font-bold tracking-widest text-[#F0D395]">
              천명 영웅패를 불러오는 중...
            </p>
          </div>
        )}

        {/* 상단 헤더 (초심플 아이콘·수치 중심) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/30 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-black tracking-wider text-[#EFE7D6]">명장 등용관</h2>
            <div className="flex border border-[#4A5B6E]/60 bg-[#141A22] text-xs">
              <button
                type="button"
                onClick={() => setTab("SUMMON")}
                className={`px-3 py-1 font-bold transition ${
                  tab === "SUMMON"
                    ? "tactics-btn-gold !text-[#1A1308]"
                    : "bg-[#141A22] !text-[#DCE6F0] hover:bg-[#222C38] hover:!text-white"
                }`}
              >
                등용
              </button>
              <button
                type="button"
                onClick={() => setTab("CODEX")}
                className={`flex items-center gap-1 px-3 py-1 font-bold transition ${
                  tab === "CODEX"
                    ? "tactics-btn-gold !text-[#1A1308]"
                    : "bg-[#141A22] !text-[#DCE6F0] hover:bg-[#222C38] hover:!text-white"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                도감
              </button>
            </div>
            <span className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-950/50 px-2 py-0.5 text-[11px] font-bold text-amber-200">
              <Crown className="h-3.5 w-3.5 text-amber-300" />
              패업 {unlockedHegemonyCount}/{hegemonyBanners.length}
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-yellow-400/45 bg-yellow-950/45 px-2 py-0.5 font-mono text-[11px] font-black text-yellow-200">
              <Coins className="h-3.5 w-3.5 text-yellow-300" />
              <span suppressHydrationWarning>{syncedGold.toLocaleString()}</span>
            </span>
            {sessionStats.totalRolls > 0 && (
              <span className="inline-flex items-center gap-1 rounded border border-rose-400/45 bg-rose-950/45 px-2 py-0.5 font-mono text-[10.5px] font-black text-rose-200">
                🔥 {sessionStats.totalRolls}회 · 5★ {sessionStats.fiveStarCount} (
                {((sessionStats.fiveStarCount / sessionStats.totalRolls) * 100).toFixed(1)}%)
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {onOpenChronicle && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenChronicle();
                }}
                className="flex items-center gap-1 rounded-[2px] border border-amber-400/50 bg-amber-950/50 px-2.5 py-1 text-xs font-bold text-amber-200 hover:bg-amber-900/60"
              >
                <ScrollText className="h-3.5 w-3.5" />
                패업
              </button>
            )}
            <button
              type="button"
              onClick={toggleThemePreview}
              title="등용 테마 오케스트라 미리듣기"
              className={`flex items-center gap-1 rounded-[2px] border px-2 py-1 text-xs font-semibold transition ${
                previewingAudio
                  ? "border-[#E8CFA0] bg-[#DFC186]/20 text-[#FFF3D1]"
                  : "border-[#4A5B6E] bg-[#1A222C] text-[#C8D1DC] hover:border-[#DFC186]"
              }`}
            >
              {previewingAudio ? <Volume2 className="h-3.5 w-3.5 animate-pulse" /> : <Music className="h-3.5 w-3.5" />}
              <span>OST</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-[#C4A874] hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
          {tab === "SUMMON" ? (
            <>
              <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
                {/* 좌측 8대 뽑기팩 선택 리스트 (상시 3종 + 패업 해금 5종) */}
                <GachaBannerSidebar
                  permanentBanners={permanentBanners}
                  hegemonyBanners={hegemonyBanners}
                  selectedBannerId={bannerId}
                  completedChronicleIds={completedChronicleIds}
                  chronicleById={chronicleById}
                  unlockedHegemonyCount={unlockedHegemonyCount}
                  freeCooldownSec={freeCooldownSec}
                  onSelectBanner={(id) => {
                    soundEngine.playClick();
                    setBannerId(id);
                    setShowcaseIdx(0);
                  }}
                />

                {/* 우측 2:3 AAA 무장 쇼케이스 & 수묵·황금 등용관 키비주얼 배경 */}
                {showcaseGeneral && (
                  <div
                    className={`relative overflow-hidden rounded-[2px] border border-[#BDA06E]/55 bg-gradient-to-br ${activeBanner.accentClass} p-3 lg:col-span-8`}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-40"
                      style={{ backgroundImage: "url('/assets/scenes/tavern-hall-bg.jpg')" }}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0E141D]/82 via-[#0E141D]/62 to-[#0E141D]/86"
                    />
                    <div className="relative z-10">
                    {/* 패업 해금 상태 바 */}
                    {activeBanner.kind === "HEGEMONY" && (
                      <div
                        className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border px-3 py-2 text-xs ${
                          activeUnlocked
                            ? "border-amber-400/70 bg-amber-950/60 text-amber-100"
                            : "border-slate-600/70 bg-black/55 text-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {activeUnlocked ? (
                            <Unlock className="h-4 w-4 text-amber-300" />
                          ) : (
                            <Lock className="h-4 w-4 text-slate-400" />
                          )}
                          <div>
                            <p className="font-bold">
                              {activeUnlocked
                                ? `✨ ${activeBanner.badge} 달성 완료 — 한정 등용팩 오픈!`
                                : `🔒 ${activeBanner.unlockConditionLabel}`}
                            </p>
                            {!activeUnlocked && activeChronicle && (
                              <p className="text-[11px] text-amber-300">
                                현재 서버 진행도: {activeChronicle.spec.goalDesc} ({activeChronicle.progressText})
                              </p>
                            )}
                          </div>
                        </div>
                        {!activeUnlocked && onOpenChronicle && (
                          <button
                            type="button"
                            onClick={onOpenChronicle}
                            className="rounded border border-amber-400/50 bg-amber-950/70 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-900"
                          >
                            패업 보러가기 ▸
                          </button>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
                      <div className="mx-auto w-40 md:col-span-4 md:w-full md:max-w-[195px]">
                        <TacticsHeroCard
                          key={`${activeBanner.id}-${showcaseGeneral.id}`}
                          general={showcaseGeneral}
                          level={ownedByGeneralId.get(showcaseGeneral.id)?.level ?? 50}
                          stars={ownedByGeneralId.get(showcaseGeneral.id)?.stars ?? 1}
                          owned
                          eager
                        />
                      </div>
                      <div className="space-y-2.5 md:col-span-8">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="border border-[#E8CFA0]/60 bg-[#2C261B] px-2 py-0.5 text-[11px] font-bold text-[#F0D395]">
                            {activeBanner.title}
                          </span>
                          <span className="border border-amber-400/50 bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            5★ {(activeRules.rarity5Rate * 100).toFixed(0)}% · {activeRules.pityLimit}회 천장
                          </span>
                          {ownedByGeneralId.has(showcaseGeneral.id) && (
                            <span className="border border-emerald-400/40 bg-emerald-950/60 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                              보유중
                            </span>
                          )}
                        </div>

                        <h3 className="text-xl font-bold text-[#FFF7E2]">
                          {showcaseGeneral.name}
                          <span className="ml-2 text-xs font-semibold text-[#DFC186]">
                            고유 전법 · {showcaseGeneral.skillName}
                          </span>
                        </h3>
                        <p className="text-xs leading-relaxed text-[#C4D0DC]">{showcaseGeneral.skillDesc}</p>

                        <div className="grid grid-cols-2 gap-2 pt-0.5 text-xs">
                          <StatBar label="무력" value={showcaseGeneral.might} color="bg-[#C85A4B]" />
                          <StatBar label="지력" value={showcaseGeneral.intellect} color="bg-[#5A97C8]" />
                          <StatBar label="통솔" value={showcaseGeneral.leadership} color="bg-[#D9B46A]" />
                          <StatBar label="속도" value={showcaseGeneral.speed} color="bg-[#4EA885]" />
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {TROOP_LIST.map((t) => {
                            const rank = showcaseGeneral.aptitudes[t] ?? "B";
                            return (
                              <span
                                key={t}
                                className={`rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold ${
                                  rank === "S"
                                    ? "border-[#E8CFA0]/70 bg-[#322B1E] text-[#F4D89C]"
                                    : "border-[#465567] bg-[#161D26] text-[#B6C3D1]"
                                }`}
                              >
                                {TROOP_LABELS[t]} {rank}
                              </span>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {featuredGenerals.map((fg, idx) => (
                            <button
                              key={fg.id}
                              type="button"
                              onClick={() => {
                                soundEngine.playClick();
                                setShowcaseIdx(idx);
                              }}
                              className={`rounded-[2px] border px-2.5 py-1 text-[11px] font-bold transition ${
                                idx === showcaseIdx % Math.max(1, featuredGenerals.length)
                                  ? "border-[#F5DFA8] bg-gradient-to-b from-[#DFB968] to-[#A88035] text-[#140F07] shadow-[0_0_10px_rgba(240,211,149,0.4)]"
                                  : "border-[#54677D] bg-[#1A2330] text-[#E6EEF8] hover:border-[#DFC186] hover:text-white"
                              }`}
                            >
                              {fg.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 20칸 천장 게이지 + 게임산업법 확률표 */}
              <div
                className={`rounded-[2px] border p-2.5 transition-colors ${
                  isPityNear
                    ? "border-amber-400/75 bg-gradient-to-r from-[#231A0D] via-[#1B1710] to-[#151B23] shadow-[0_0_24px_rgba(245,158,11,0.18)]"
                    : "border-[#4A5B6E]/60 bg-[#151B23]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#F0D395]">
                      5★ 확정까지 <strong className="text-amber-300">{remainToPity}</strong>회
                    </span>
                    <span className="rounded-[2px] border border-[#5B6D80]/60 bg-[#0F151C] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#C9D5E3]">
                      {player.gachaPityCount}/{activeRules.pityLimit}
                    </span>
                    {isPityNear && (
                      <span className="animate-pulse rounded-full border border-amber-300/80 bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                        🔥 천장 임박 · 5연차 내 5★ 확정
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRates((v) => !v)}
                    className="flex items-center gap-1 text-[11px] text-[#9EB8D4] hover:underline"
                  >
                    <Info className="h-3.5 w-3.5" />
                    확률표 {showRates ? "접기" : "보기"}
                  </button>
                </div>
                <div
                  className="mt-2 grid gap-1"
                  style={{ gridTemplateColumns: `repeat(${activeRules.pityLimit}, minmax(0, 1fr))` }}
                  aria-label={`천장 게이지 ${player.gachaPityCount}/${activeRules.pityLimit}`}
                >
                  {Array.from({ length: activeRules.pityLimit }).map((_, idx) => {
                    const step = idx + 1;
                    const filled = step <= player.gachaPityCount;
                    const isFinal = step === activeRules.pityLimit;
                    const isMilestone = step % 5 === 0;
                    return (
                      <div
                        key={step}
                        className={`h-2 rounded-[1px] transition-all ${
                          filled
                            ? isPityNear
                              ? "bg-gradient-to-t from-amber-500 to-yellow-200 shadow-[0_0_8px_rgba(251,191,36,0.7)]"
                              : "bg-gradient-to-t from-[#A8823D] to-[#F5E2B5]"
                            : isFinal
                              ? "border border-amber-400/70 bg-amber-500/20"
                              : isMilestone
                                ? "bg-[#364658]"
                                : "bg-[#232D3A]"
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] font-semibold tabular-nums text-[#7F93A8]">
                  <span>1</span>
                  <span>5</span>
                  <span>10</span>
                  <span>15</span>
                  <span className="font-black text-amber-300">★{activeRules.pityLimit}</span>
                </div>
                {showRates && (
                  <p className="mt-2 text-[11px] text-[#B6C3D1]">
                    [{activeBanner.title}] 5★ {(activeRules.rarity5Rate * 100).toFixed(0)}% (픽업 70% ·{" "}
                    {activeRules.pityLimit}회 확정) · 4★ {(activeRules.rarity4Rate * 100).toFixed(0)}% · 3★{" "}
                    {(activeRules.rarity3Rate * 100).toFixed(0)}%
                  </p>
                )}
              </div>

              {/* 《삼국지: 난세격전》 스타일 등용 CTA 바: 상아 양피지 [일반 모집] + 브러시드 골드 [20회/5회 모집] + [⇄] */}
              <div className="space-y-2.5">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                  {/* 1회 일반 모집 (상아 양피지 / 무료 시 비취색) */}
                  <div className="flex flex-1 flex-col items-center gap-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold tabular-nums text-[#F0DFBA]">
                      {!activeUnlocked ? (
                        <span className="text-[#9BA8B8]">패업 해금 필요</span>
                      ) : freeCooldownSec <= 0 ? (
                        <span className="text-emerald-300">✨ 무료 등용 가능</span>
                      ) : (
                        <>
                          <Coins className="h-3.5 w-3.5 text-amber-300" />
                          <span>{GACHA_SINGLE_GOLD_COST}</span>
                          <span className="text-[10px] font-medium text-[#95A5B8]">
                            ({Math.ceil(freeCooldownSec / 60)}분 후 무료)
                          </span>
                        </>
                      )}
                    </span>
                    <button
                      type="button"
                      disabled={isPending || !activeUnlocked}
                      onClick={() => (freeCooldownSec <= 0 ? triggerFreeSummon() : triggerRealSummon(1))}
                      className={`relative flex h-12 w-full items-center justify-center gap-2 rounded-[3px] border text-sm font-black tracking-wide transition active:scale-[0.99] disabled:opacity-45 ${
                        freeCooldownSec <= 0 && activeUnlocked
                          ? "border-emerald-300/80 bg-gradient-to-b from-[#25634D] via-[#1B4A3A] to-[#123328] text-emerald-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_16px_rgba(16,185,129,0.26)] hover:brightness-110"
                          : "border-[#D5BE90]/85 bg-gradient-to-b from-[#FAF3E4] via-[#EDE0C6] to-[#D7C299] text-[#281C0D] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_4px_14px_rgba(0,0,0,0.4)] hover:brightness-105"
                      }`}
                    >
                      {freeCooldownSec <= 0 && activeUnlocked && <Gift className="h-4 w-4 text-emerald-200" />}
                      {!activeUnlocked
                        ? "🔒 패업 달성 필요"
                        : freeCooldownSec <= 0
                          ? "일반 모집 (무료)"
                          : "일반 모집"}
                    </button>
                  </div>

                  {/* 20회 ⇄ 5회 모집 (브러시드 골드 + 사각 전환 토글) */}
                  <div className="flex flex-[1.35] items-end gap-1.5">
                    <div className="flex flex-1 flex-col items-center gap-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tabular-nums text-[#F8E2A8]">
                        {!activeUnlocked ? (
                          <span className="text-[#9BA8B8]">패업 해금 필요</span>
                        ) : (
                          <>
                            <Coins className="h-3.5 w-3.5 text-amber-300" />
                            <span>
                              {(multiMode === 20 ? GACHA_MULTI20_GOLD_COST : GACHA_MULTI5_GOLD_COST).toLocaleString()}
                            </span>
                            <span className="text-[10px] font-medium text-[#B9A782]">
                              {multiMode === 20 ? "· 신규 5★ 하이라이트" : "· 테이블탑 5연차"}
                            </span>
                          </>
                        )}
                      </span>
                      <button
                        type="button"
                        disabled={isPending || !activeUnlocked}
                        onClick={() => triggerRealSummon(multiMode)}
                        className="relative flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-[3px] border border-[#FFE5A3]/90 bg-gradient-to-b from-[#F5D487] via-[#DCA94A] to-[#B37E26] text-sm font-black tracking-wide text-[#241606] shadow-[inset_0_1px_0_rgba(255,250,224,0.72),0_4px_18px_rgba(217,155,46,0.34)] transition hover:brightness-105 active:scale-[0.99] disabled:opacity-45"
                      >
                        {multiMode === 20 ? <Flame className="h-4 w-4 text-[#5A2D05]" /> : <Sparkles className="h-4 w-4 text-[#5A2D05]" />}
                        {!activeUnlocked ? "🔒 패업 필요" : multiMode === 20 ? "20회 모집" : "5회 모집"}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setMultiMode((prev) => (prev === 20 ? 5 : 20));
                      }}
                      title={multiMode === 20 ? "5회 모집으로 전환" : "20회 모집으로 전환"}
                      className="flex h-12 w-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-[3px] border border-[#C9AD76]/75 bg-gradient-to-b from-[#273140] to-[#171E29] text-[10px] font-black text-[#F3D89B] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_12px_rgba(0,0,0,0.4)] transition hover:border-amber-300 hover:brightness-110 active:scale-[0.97]"
                    >
                      <ArrowLeftRight className="h-4 w-4" />
                      <span>{multiMode === 20 ? "5회" : "20회"}</span>
                    </button>
                  </div>
                </div>

                {/* 쾌속 등용 · 모집 설정 · 체험 소환(20연/5연/역전) 보조 바 */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[3px] border border-[#3E4C5C]/70 bg-[#121821] px-3 py-1.5 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="flex cursor-pointer items-center gap-1.5 font-bold text-[#EFE7D6]">
                      <input
                        type="checkbox"
                        checked={fastMode}
                        onChange={(e) => {
                          soundEngine.playClick();
                          setFastMode(e.target.checked);
                        }}
                        className="h-3.5 w-3.5 accent-[#DFC186]"
                      />
                      <span>⚡ 쾌속 등용</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSettingsOpen(true);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-0.5 text-[10.5px] font-bold transition ${
                        recruitSettings.autoDismantle3Star || recruitSettings.autoDismantle4Star
                          ? "border-amber-300/80 bg-amber-950/65 text-amber-200"
                          : "border-[#4A5B6E] bg-[#18202B] text-[#C8D4E2] hover:border-[#DFC186] hover:text-[#F5DC9B]"
                      }`}
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      <span>모집 설정</span>
                      {(recruitSettings.autoDismantle3Star || recruitSettings.autoDismantle4Star) && (
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                      )}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => triggerSimulatedSummon(false, 20)}
                      className="inline-flex items-center gap-1 rounded-[2px] border border-amber-400/70 bg-amber-950/55 px-2.5 py-1 text-[10.5px] font-black text-amber-200 transition hover:bg-amber-900/70"
                    >
                      <Flame className="h-3 w-3 text-amber-300" />
                      체험 20연차
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSimulatedSummon(false, 5)}
                      className="inline-flex items-center gap-1 rounded-[2px] border border-[#5B6D88]/65 bg-[#1B2331] px-2.5 py-1 text-[10.5px] font-bold text-[#DCE5F5] transition hover:border-[#DFC186]"
                    >
                      <Wand2 className="h-3 w-3" />
                      체험 5연차
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSimulatedSummon(true, 5)}
                      className="inline-flex items-center gap-1 rounded-[2px] border border-purple-400/60 bg-purple-950/55 px-2.5 py-1 text-[10.5px] font-bold text-purple-100 transition hover:bg-purple-900/70"
                    >
                      <Sparkles className="h-3 w-3 text-amber-300" />
                      역전 체험
                    </button>
                  </div>
                </div>
              </div>

              {/* 천하결전 공식 S1 패업 한정 카드팩 6종 · 20회 5성 천장 (MOD-21 실서버 DB) */}
              <HegemonyGachaPacksPanel player={player} />
            </>
          ) : (
            <div className="space-y-3">
              <HeroAndTacticsCodex
                allGenerals={allGenerals}
                myGenerals={myGenerals}
                defaultSubTab="HEROES"
                title="도감"
                onBack={() => setTab("SUMMON")}
              />
              {/* 천하결전 공식 역사 인연 12종 · 홍성 돌파 · Lv.20 각성 · 선공 70초과 확정선행 */}
              <BondsAndBreakthroughPanel />
            </div>
          )}
        </div>
      </div>

      {/* 《삼국지: 난세격전》 스타일 전용 중앙 [모집 설정] 모달 다이얼로그 */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[3px]"
          onClick={() => {
            soundEngine.playClick();
            setSettingsOpen(false);
          }}
        >
          <div
            className="relative w-full max-w-[440px] overflow-hidden rounded-[4px] border border-[#C9A45C]/80 bg-gradient-to-b from-[#1D1B17] via-[#151310] to-[#0F0E0C] shadow-[0_24px_70px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,232,175,0.22)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 상단 장식 헤더 */}
            <div className="relative flex items-center justify-center border-b border-[#C9A45C]/35 bg-gradient-to-r from-transparent via-[#2C2418] to-transparent px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="h-[1px] w-10 bg-gradient-to-r from-transparent to-[#DFBA69]" />
                <h3 className="text-base font-black tracking-[0.16em] text-[#F7E0A5]">모집 설정</h3>
                <span className="h-[1px] w-10 bg-gradient-to-l from-transparent to-[#DFBA69]" />
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSettingsOpen(false);
                }}
                aria-label="모집 설정 닫기"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full border border-[#8E7444]/60 bg-[#1B1712] p-1.5 text-[#D8C18F] transition hover:border-amber-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 본문 설정 섹션 */}
            <div className="space-y-5 px-6 py-5">
              {/* 섹션 1: 자동 분해 등급 */}
              <div className="space-y-2.5">
                <div>
                  <p className="text-[13px] font-bold text-[#F3E5C3]">자동 분해할 증표 등급 선택</p>
                  <p className="mt-0.5 text-[11px] text-[#9E937D]">
                    선택한 등급은 20회·5회 모집 시 전법점으로 자동 전환됩니다.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 rounded-[3px] border border-[#6E5A35]/45 bg-[#12100D]/80 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      updateRecruitSettings({ autoDismantle3Star: !recruitSettings.autoDismantle3Star });
                    }}
                    className="flex items-center gap-2.5 text-left"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                        recruitSettings.autoDismantle3Star
                          ? "border-amber-300 bg-gradient-to-b from-amber-300 to-amber-500 text-[#1F1406] shadow-[0_0_10px_rgba(251,191,36,0.55)]"
                          : "border-[#8E7950] bg-[#1C1813] text-transparent"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                    <span className="text-xs font-bold text-sky-300">희귀 (3★)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      updateRecruitSettings({ autoDismantle4Star: !recruitSettings.autoDismantle4Star });
                    }}
                    className="flex items-center gap-2.5 text-left"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                        recruitSettings.autoDismantle4Star
                          ? "border-amber-300 bg-gradient-to-b from-amber-300 to-amber-500 text-[#1F1406] shadow-[0_0_10px_rgba(251,191,36,0.55)]"
                          : "border-[#8E7950] bg-[#1C1813] text-transparent"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                    <span className="text-xs font-bold text-fuchsia-300">상급 (4★)</span>
                  </button>
                </div>
              </div>

              {/* 섹션 2: 자동 돌파 */}
              <div className="space-y-2.5">
                <div>
                  <p className="text-[13px] font-bold text-[#F3E5C3]">자동 돌파할 무장 등급 선택</p>
                  <p className="mt-0.5 text-[11px] text-[#9E937D]">
                    이미 보유 중인 무장이 등장하면 자동으로 돌파 +1 및 전법점을 정산합니다.
                  </p>
                </div>
                <div className="rounded-[3px] border border-[#6E5A35]/45 bg-[#12100D]/80 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      updateRecruitSettings({ autoPromoteDuplicates: !recruitSettings.autoPromoteDuplicates });
                    }}
                    className="flex w-full items-center gap-2.5 text-left"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                        recruitSettings.autoPromoteDuplicates
                          ? "border-amber-300 bg-gradient-to-b from-amber-300 to-amber-500 text-[#1F1406] shadow-[0_0_10px_rgba(251,191,36,0.55)]"
                          : "border-[#8E7950] bg-[#1C1813] text-transparent"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                    <span className="text-xs font-bold text-amber-300">
                      전설 · 상급 · 희귀 중복 무장 자동 돌파
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* 하단 확인 버튼 */}
            <div className="flex justify-center border-t border-[#C9A45C]/25 bg-[#12100D] px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSettingsOpen(false);
                }}
                className="min-w-[140px] rounded-[3px] border border-[#FFE5A3]/90 bg-gradient-to-b from-[#F5D487] via-[#DCA94A] to-[#B37E26] px-8 py-2 text-xs font-black tracking-widest text-[#241606] shadow-[inset_0_1px_0_rgba(255,250,224,0.7),0_4px_16px_rgba(217,155,46,0.3)] transition hover:brightness-105 active:scale-[0.98]"
              >
                확인
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatBar({
  label,
  value,
  color,
}: {
  readonly label: string;
  readonly value: number;
  readonly color: string;
}) {
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-[11px]">
        <span className="text-[#AEB9C6]">{label}</span>
        <span className="font-mono font-semibold text-[#FFF7E2]">{value}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden bg-[#141A22]">
        <div className={`h-full ${color}`} style={{ width: `${Math.min(100, value)}%` }} />
      </div>
    </div>
  );
}
