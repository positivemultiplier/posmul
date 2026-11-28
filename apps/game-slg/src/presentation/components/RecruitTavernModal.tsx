"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, Coins, Gift, Info, Music, Sparkles, Volume2, Wand2, X } from "lucide-react";
import type { GachaPullResponseDto } from "@/application/use-cases/progression.use-cases";
import type { GeneralEntity, PlayerEntity, PlayerGeneralEntity, SeasonConfig } from "@/domain/entities/game-models";
import {
  GACHA_BANNERS,
  GACHA_MULTI5_GOLD_COST,
  GACHA_PITY_LIMIT,
  GACHA_RATES,
  GACHA_SINGLE_GOLD_COST,
  rollGachaGenerals,
  type GachaBannerId,
} from "@/domain/services/gacha-policy";
import { getFreeSummonCooldownSeconds } from "@/domain/services/quest-policy";
import { TROOP_LABELS, type TroopType } from "@/domain/value-objects/troop-type";
import { soundEngine } from "../assets/sound-engine";
import { GachaRevealStage } from "./GachaRevealStage";
import { HeroAndTacticsCodex } from "./HeroAndTacticsCodex";
import { TacticsHeroCard } from "./TacticsHeroCard";

interface RecruitTavernModalProps {
  readonly season: SeasonConfig;
  readonly player: PlayerEntity;
  readonly allGenerals: ReadonlyArray<GeneralEntity>;
  readonly myGenerals: ReadonlyArray<PlayerGeneralEntity>;
  readonly isPending: boolean;
  readonly lastPull: GachaPullResponseDto | null;
  readonly onPull: (rolls: 1 | 5, bannerId: GachaBannerId) => void;
  readonly onFreePull: (bannerId: GachaBannerId) => void;
  readonly onClose: () => void;
}

const TROOP_LIST: TroopType[] = ["CAVALRY", "SHIELD", "ARCHER", "SPEAR", "SIEGE"];

export function RecruitTavernModal({
  season,
  player,
  allGenerals,
  myGenerals,
  isPending,
  lastPull,
  onPull,
  onFreePull,
  onClose,
}: RecruitTavernModalProps) {
  const [tab, setTab] = useState<"SUMMON" | "CODEX">("SUMMON");
  const [bannerId, setBannerId] = useState<GachaBannerId>("WARRIOR_PICKUP");
  const [showRates, setShowRates] = useState(false);
  const [previewingAudio, setPreviewingAudio] = useState(false);
  const [cinematicPhase, setCinematicPhase] = useState<"IDLE" | "BUILDUP" | "REVEAL">("IDLE");
  const [simPull, setSimPull] = useState<GachaPullResponseDto | null>(null);
  const [showcaseIdx, setShowcaseIdx] = useState(0);

  const activeBanner = GACHA_BANNERS.find((b) => b.id === bannerId) ?? GACHA_BANNERS[0];

  const featuredGenerals = useMemo(() => {
    const byCode = new Map(allGenerals.map((g) => [g.code, g]));
    return (activeBanner?.featuredCodes ?? [])
      .map((c) => byCode.get(c))
      .filter((g): g is GeneralEntity => Boolean(g));
  }, [allGenerals, activeBanner]);

  const ownedByGeneralId = useMemo(
    () => new Map(myGenerals.map((pg) => [pg.generalId, pg])),
    [myGenerals]
  );

  const showcaseGeneral =
    featuredGenerals[showcaseIdx % Math.max(1, featuredGenerals.length)] ?? allGenerals[0] ?? null;

  useEffect(() => {
    if (cinematicPhase !== "BUILDUP") return;
    const t = window.setTimeout(() => setCinematicPhase("REVEAL"), 2400);
    return () => window.clearTimeout(t);
  }, [cinematicPhase]);

  useEffect(() => {
    return () => soundEngine.stopGachaPreview();
  }, []);

  const triggerRealSummon = (rolls: 1 | 5) => {
    setSimPull(null);
    soundEngine.playGachaSummonEpic();
    setCinematicPhase("BUILDUP");
    onPull(rolls, bannerId);
  };

  const triggerFreeSummon = () => {
    setSimPull(null);
    soundEngine.playGachaSummonEpic();
    setCinematicPhase("BUILDUP");
    onFreePull(bannerId);
  };

  const freeCooldownSec = getFreeSummonCooldownSeconds(
    player.lastFreeSummonAt,
    season.speedMultiplier
  );

  const triggerSimulatedSummon = () => {
    const rolled = rollGachaGenerals({
      pool: allGenerals,
      rolls: 5,
      currentPityCount: 25,
      seed: Date.now(),
      bannerId,
    });
    setSimPull({
      items: rolled.pickedGenerals.map((g) => ({ general: g, isDuplicate: false })),
      triggeredPity: rolled.triggeredPity,
      nextPityCount: rolled.nextPityCount,
    });
    soundEngine.playGachaSummonEpic();
    setCinematicPhase("BUILDUP");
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

  const activeReveal = simPull ?? lastPull;
  const pityPct = Math.min(100, Math.round((player.gachaPityCount / GACHA_PITY_LIMIT) * 100));
  const remainToPity = Math.max(1, GACHA_PITY_LIMIT - player.gachaPityCount);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2 backdrop-blur-md">
      <div className="slg-frame relative flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-[3px] border border-[#BDA06E]/45">
        {/* 2.4초 대북 롤 빌드업 오버레이 */}
        {cinematicPhase === "BUILDUP" && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#0D1218]/95 backdrop-blur-md">
            <div className="relative flex h-44 w-44 items-center justify-center">
              <div className="absolute inset-0 animate-spin rounded-full border-2 border-dashed border-[#DFC186]/80" />
              <div className="absolute inset-4 animate-ping rounded-full bg-[#DFC186]/20" />
              <div className="animate-gold-pulse flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#E8CFA0] bg-gradient-to-br from-[#3C3121] via-[#222B36] to-[#141A22]">
                <Sparkles className="h-12 w-12 text-[#F0D395]" />
              </div>
            </div>
            <p className="mt-6 animate-pulse text-lg font-bold tracking-widest text-[#F0D395]">
              {activeBanner?.title} · 명장 등용 중
            </p>
            <p className="mt-1 text-xs text-[#AEB9C6]">대북과 고쟁의 울림에 맞춰 영웅패가 열립니다</p>
            <button
              type="button"
              onClick={() => setCinematicPhase("REVEAL")}
              className="mt-5 rounded-[2px] border border-[#BDA06E]/45 px-3 py-1 text-xs text-[#DFC186] hover:text-white"
            >
              즉시 개봉
            </button>
          </div>
        )}

        {/* 상단 헤더 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/30 bg-[#18202A]/95 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold tracking-wider text-[#EFE7D6]">명장 등용관</h2>
            <div className="flex border border-[#4A5B6E]/60 bg-[#141A22] text-xs">
              <button
                type="button"
                onClick={() => setTab("SUMMON")}
                className={`px-3.5 py-1 font-bold transition ${
                  tab === "SUMMON" ? "tactics-btn-gold" : "text-[#AEBBC9] hover:text-white"
                }`}
              >
                명장 등용
              </button>
              <button
                type="button"
                onClick={() => setTab("CODEX")}
                className={`flex items-center gap-1 px-3.5 py-1 font-bold transition ${
                  tab === "CODEX" ? "tactics-btn-gold" : "text-[#AEBBC9] hover:text-white"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                미리보기 (무장 · 전법)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleThemePreview}
              className={`flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 text-xs font-semibold transition ${
                previewingAudio
                  ? "border-[#E8CFA0] bg-[#DFC186]/20 text-[#FFF3D1]"
                  : "border-[#4A5B6E] bg-[#1A222C] text-[#C8D1DC] hover:border-[#DFC186]"
              }`}
            >
              {previewingAudio ? <Volume2 className="h-3.5 w-3.5 animate-pulse" /> : <Music className="h-3.5 w-3.5" />}
              {previewingAudio ? "등용 OST 재생중" : "등용 OST"}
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

        <div className="space-y-4 overflow-y-auto p-4">
          {tab === "SUMMON" ? (
            <>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                {/* 좌측 3대 픽업 배너 탭 */}
                <div className="flex flex-row gap-2 overflow-x-auto lg:col-span-3 lg:flex-col">
                  {GACHA_BANNERS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setBannerId(b.id);
                        setShowcaseIdx(0);
                      }}
                      className={`min-w-[160px] rounded-[2px] border p-3 text-left transition lg:min-w-0 ${
                        bannerId === b.id
                          ? "border-[#E8CFA0] bg-gradient-to-r from-[#342C1F] to-[#1D2530]"
                          : "border-[#465567]/60 bg-[#171E27] hover:border-[#BDA06E]/55"
                      }`}
                    >
                      <span className="border border-[#DFC186]/45 bg-[#2A251B] px-1.5 py-0.5 text-[9px] font-bold text-[#F0D395]">
                        {b.badge}
                      </span>
                      <p className="mt-1.5 text-xs font-bold text-[#FFF7E2]">{b.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[10px] text-[#AEB9C6]">{b.subtitle}</p>
                    </button>
                  ))}
                </div>

                {/* 우측 2:3 정통 무장 카드 쇼케이스 */}
                {showcaseGeneral && activeBanner && (
                  <div className="rounded-[2px] border border-[#BDA06E]/40 bg-gradient-to-r from-[#242F3C] via-[#1C242F] to-[#161D26] p-4 lg:col-span-9">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
                      <div className="mx-auto w-40 md:col-span-4 md:w-full md:max-w-[185px]">
                        <TacticsHeroCard
                          general={showcaseGeneral}
                          level={ownedByGeneralId.get(showcaseGeneral.id)?.level ?? 50}
                          stars={ownedByGeneralId.get(showcaseGeneral.id)?.stars ?? 1}
                          owned
                        />
                      </div>
                      <div className="space-y-2.5 md:col-span-8">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="border border-[#E8CFA0]/60 bg-[#2C261B] px-2 py-0.5 text-[11px] font-bold text-[#F0D395]">
                            {activeBanner.title}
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
                                  ? "tactics-btn-gold border-[#E8CFA0]"
                                  : "border-[#4A5B6E] bg-[#171E27] text-[#C4D0DC] hover:border-[#BDA06E]"
                              }`}
                            >
                              {fg.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {cinematicPhase === "REVEAL" && activeReveal && activeReveal.items.length > 0 && (
                <GachaRevealStage
                  key={activeReveal.items.map((i) => i.general.id).join("-") + String(Boolean(simPull))}
                  items={activeReveal.items}
                  triggeredPity={activeReveal.triggeredPity}
                  isSimulation={Boolean(simPull)}
                  onDone={() => {
                    setCinematicPhase("IDLE");
                    setSimPull(null);
                  }}
                />
              )}

              {/* 천장 게이지 + 확률표 */}
              <div className="rounded-[2px] border border-[#4A5B6E]/60 bg-[#151B23] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#DFC186]">
                    5성 명장 확정 천장까지 {remainToPity}회 ({player.gachaPityCount}/{GACHA_PITY_LIMIT})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRates((v) => !v)}
                    className="flex items-center gap-1 text-[11px] text-[#9EB8D4] hover:underline"
                  >
                    <Info className="h-3.5 w-3.5" />
                    확률표 {showRates ? "접기" : "보기"}
                  </button>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden bg-[#26313E]">
                  <div
                    className="h-full bg-gradient-to-r from-[#A8823D] via-[#DFC186] to-[#F5E2B5] transition-all"
                    style={{ width: `${pityPct}%` }}
                  />
                </div>
                {showRates && (
                  <p className="mt-2 text-[11px] text-[#B6C3D1]">
                    5성 명장 {(GACHA_RATES.rarity5 * 100).toFixed(0)}% (픽업 배너 65% 우대 · 30회 100% 확정) · 4성{" "}
                    {(GACHA_RATES.rarity4 * 100).toFixed(0)}% · 3성 {(GACHA_RATES.rarity3 * 100).toFixed(0)}%
                  </p>
                )}
              </div>

              {/* 소환 실행 버튼 4종 */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  type="button"
                  disabled={isPending || cinematicPhase === "BUILDUP" || freeCooldownSec > 0}
                  onClick={triggerFreeSummon}
                  className="flex items-center justify-center gap-1.5 rounded-[2px] border border-[#5AA889]/60 bg-[#1B312B] py-2.5 text-xs font-bold text-[#C8F2DF] hover:bg-[#234038] disabled:opacity-45"
                >
                  <Gift className="h-4 w-4" />
                  {freeCooldownSec > 0
                    ? `무료 대기 (${Math.ceil(freeCooldownSec / 60)}분)`
                    : "무료 1회 등용"}
                </button>
                <button
                  type="button"
                  disabled={cinematicPhase === "BUILDUP"}
                  onClick={triggerSimulatedSummon}
                  className="flex items-center justify-center gap-1.5 rounded-[2px] border border-[#6E7FA0]/60 bg-[#1F2736] py-2.5 text-xs font-bold text-[#DCE5F5] hover:bg-[#293448] disabled:opacity-45"
                >
                  <Wand2 className="h-4 w-4" />
                  체험 5연차 (0금화)
                </button>
                <button
                  type="button"
                  disabled={isPending || cinematicPhase === "BUILDUP"}
                  onClick={() => triggerRealSummon(1)}
                  className="flex items-center justify-center gap-1.5 rounded-[2px] border border-[#BDA06E]/55 bg-[#1D2530] py-2.5 text-xs font-bold text-[#EFE7D6] hover:border-[#E8CFA0] disabled:opacity-45"
                >
                  <Coins className="h-4 w-4 text-[#DFC186]" />
                  1회 ({GACHA_SINGLE_GOLD_COST} 금화)
                </button>
                <button
                  type="button"
                  disabled={isPending || cinematicPhase === "BUILDUP"}
                  onClick={() => triggerRealSummon(5)}
                  className="tactics-btn-gold flex items-center justify-center gap-1.5 rounded-[2px] py-2.5 text-xs font-bold disabled:opacity-45"
                >
                  <Sparkles className="h-4 w-4" />
                  5연속 ({GACHA_MULTI5_GOLD_COST} 금화)
                </button>
              </div>
            </>
          ) : (
            <HeroAndTacticsCodex
              allGenerals={allGenerals}
              myGenerals={myGenerals}
              defaultSubTab="HEROES"
              title="미리보기"
              onBack={() => setTab("SUMMON")}
            />
          )}
        </div>
      </div>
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
