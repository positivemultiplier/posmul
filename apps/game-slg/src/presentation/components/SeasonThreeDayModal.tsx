"use client";

import { useEffect, useMemo, useState } from "react";
import { useSharedNowMs } from "../hooks/useSharedClock";
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  Crown,
  Gift,
  Medal,
  Shield,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";
import type {
  AllianceEntity,
  CityEntity,
  HexTileEntity,
  PlayerEntity,
  SeasonConfig,
  SeasonSettlementEntity,
} from "@/domain/entities/game-models";
import { resolveCityDonationInfo } from "@/domain/services/city-siege-policy";
import { resolveStorageCapBreakdown } from "@/domain/services/castle-buildings-policy";
import { SIEGE_DAY2_SINK_COSTS } from "@/domain/services/player-loop-config";
import { computeSyncedResources } from "@/domain/services/resource-sync.service";
import type { Day2SiegePrepAction } from "@/application/guest-local-engine";
import {
  computeDisplay72hElapsedSeconds,
  getSeasonPhaseInfo,
  SEASON_DURATION_HOURS,
  SEASON_DURATION_SECONDS,
  SEASON_THREE_DAY_BLUEPRINT,
} from "@/domain/services/season-clock.service";
import {
  computeSeasonContributionRanking,
  getSeasonFactionSpec,
  getSeasonRoleSpec,
  NEXT_SEASON_PREVIEW,
  type SeasonLoungeSelection,
} from "@/domain/services/season-macro-policy";
import {
  OFFICIAL_LOUNGE_NOTICES,
} from "@/domain/services/operations-and-events-policy";
import {
  PMP_ACTIVITY_HOOK_POINTS,
  type UserPersistenceSummary,
} from "@/domain/services/user-persistence-policy";
import { soundEngine } from "../assets/sound-engine";

export type SeasonThreeDayTab = "SCHEDULE" | "FINALE";

interface SeasonThreeDayModalProps {
  readonly open: boolean;
  readonly initialTab: SeasonThreeDayTab;
  readonly season: SeasonConfig;
  readonly players: ReadonlyArray<PlayerEntity>;
  readonly alliances: ReadonlyArray<AllianceEntity>;
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly cities: ReadonlyArray<CityEntity>;
  readonly myPlayerId: string | null;
  readonly loungeSelection: SeasonLoungeSelection | null;
  readonly previewElapsedOverrideSec: number | null;
  readonly loopBuiltRoadCount: number;
  readonly loopConvoyCompleted: boolean;
  readonly isNextSeasonPreRegistered: boolean;
  readonly seasonSettlement?: SeasonSettlementEntity | null;
  readonly onFinalizeSeasonSettlement?: () => void;
  readonly persistenceSummary?: UserPersistenceSummary | null;
  /** #2 Day 2 공성 준비(도로 건설 · 충차 제작 · 호위 보급) 실제 비용 표시 및 자원 차감 실행 */
  readonly onExecuteDay2SiegePrep?: (action: Day2SiegePrepAction) => void;
  readonly onChangePreviewElapsedSec: (sec: number | null) => void;
  readonly onTogglePreRegister: () => void;
  readonly onOpenLoungeDraft: () => void;
  readonly onClose: () => void;
}

/**
 * 72시간 3일천하 시즌 현황(Day 1/2/3 목표) · 시즌 종료 결산(기부 확정·기부처·무과금 우대 랭킹) · 다음 시즌 예고 & 사전 등록 모달
 */
export function SeasonThreeDayModal({
  open,
  initialTab,
  season,
  players,
  alliances,
  tiles,
  cities,
  myPlayerId,
  loungeSelection,
  previewElapsedOverrideSec,
  loopBuiltRoadCount,
  loopConvoyCompleted,
  isNextSeasonPreRegistered,
  seasonSettlement = null,
  onFinalizeSeasonSettlement,
  persistenceSummary = null,
  onExecuteDay2SiegePrep,
  onChangePreviewElapsedSec,
  onTogglePreRegister,
  onOpenLoungeDraft,
  onClose,
}: SeasonThreeDayModalProps) {
  const [tab, setTab] = useState<SeasonThreeDayTab>(initialTab);
  const nowMs = useSharedNowMs(1000, open);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const elapsedSec = computeDisplay72hElapsedSeconds({
    clock: {
      accumulatedGameSeconds: season.accumulatedGameSeconds ?? 0,
      speedMultiplier: season.speedMultiplier,
      speedChangedAtMs: season.speedChangedAt ? Date.parse(season.speedChangedAt) : nowMs,
    },
    nowMs,
    previewOverrideSeconds: previewElapsedOverrideSec,
    wrapCycleIfExceeded: true,
  });
  const phaseInfo = getSeasonPhaseInfo(elapsedSec);
  const progressPct = Math.min(100, Math.round((phaseInfo.elapsedSeconds / SEASON_DURATION_SECONDS) * 100));

  const primaryCity = useMemo(
    () => cities.find((c) => c.tier === 1) ?? cities[0] ?? null,
    [cities]
  );
  const donationInfo = useMemo(() => resolveCityDonationInfo(primaryCity), [primaryCity]);

  const rankingRows = useMemo(
    () =>
      computeSeasonContributionRanking({
        players,
        alliances,
        tiles,
        cities,
        myPlayerId,
        mySelectedRole: loungeSelection?.roleId ?? null,
        myLoopRoadBuiltCount: loopBuiltRoadCount,
        myLoopConvoyCompleted: loopConvoyCompleted,
      }).slice(0, 8),
    [players, alliances, tiles, cities, myPlayerId, loungeSelection?.roleId, loopBuiltRoadCount, loopConvoyCompleted]
  );

  const selectedFaction = loungeSelection ? getSeasonFactionSpec(loungeSelection.factionId) : null;
  const selectedRole = loungeSelection ? getSeasonRoleSpec(loungeSelection.roleId) : null;
  const isGuestMode = persistenceSummary?.storageMode === "GUEST_DEMO";

  // #3 오래된 스냅샷 숫자 정리: 상단바(TopResourceBar)와 100% 동일한 실시간 동기화 자원 숫자 사용!
  // (주의: React Hook 규칙 준수 — 반드시 early return(`if (!open) return null`) 위에 배치!)
  const myPlayer = myPlayerId ? players.find((p) => p.id === myPlayerId) ?? null : null;
  const liveResourcesLabel = useMemo(() => {
    if (!myPlayer) return persistenceSummary?.resourcesSummary ?? "미생성";
    const cap = resolveStorageCapBreakdown(myPlayer.buildings?.warehouse ?? 2).totalCap;
    const speed = isGuestMode ? Math.max(1, season.speedMultiplier ?? 1) : 1;
    const synced = computeSyncedResources({ ...myPlayer, storageCap: cap }, speed, nowMs);
    return `식량 ${synced.food.toLocaleString()} · 목재 ${synced.wood.toLocaleString()} · 철광 ${synced.iron.toLocaleString()} · 석재 ${synced.stone.toLocaleString()} (상한 ${cap.toLocaleString()})`;
  }, [myPlayer, isGuestMode, season.speedMultiplier, nowMs, persistenceSummary?.resourcesSummary]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
      <div className="slg-frame relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[4px] border-2 border-[#D4AF37] bg-[#101620]/98 text-slate-100 shadow-[0_20px_70px_rgba(0,0,0,0.92)]">
        {/* 헤더 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/35 bg-[#18202B] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="h-5 w-5 text-[#FACC15]" />
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-serif text-base font-black text-[#FEF08A]">
                  S{season.seasonNumber ?? 1} · 3일천하
                </h2>
                <span className="rounded border border-amber-400/50 bg-amber-950/60 px-2 py-0.5 font-mono text-[10.5px] font-black text-amber-200">
                  {phaseInfo.isSeasonEnded
                    ? "종료"
                    : `Day ${phaseInfo.virtualDay} · ${phaseInfo.countdownLabel}`}
                </span>
              </div>
              <p className="text-[11px] text-slate-300">Day 1 진출 · Day 2 준비 · Day 3 공성</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenLoungeDraft();
              }}
              className="rounded border border-sky-400/55 bg-sky-950/60 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-900/70"
            >
              라운지
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 탭 바 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/70 bg-[#141B26] px-4 py-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTab("SCHEDULE");
              }}
              className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-black transition ${
                tab === "SCHEDULE"
                  ? "tactics-btn-gold"
                  : "border border-slate-600/60 bg-slate-900/70 text-slate-300 hover:text-white"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              일정 (Day 1~3)
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTab("FINALE");
              }}
              className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-black transition ${
                tab === "FINALE"
                  ? "tactics-btn-gold"
                  : "border border-slate-600/60 bg-slate-900/70 text-slate-300 hover:text-white"
              }`}
            >
              <Gift className="h-3.5 w-3.5" />
              결산 · 기부
            </button>
          </div>

          {selectedFaction && selectedRole && (
            <div className="flex items-center gap-1.5 rounded border border-emerald-400/40 bg-emerald-950/40 px-2.5 py-1 text-[10.5px]">
              <span className="font-bold text-white">{selectedFaction.shortName} 세력</span>
              <span className="text-slate-400">·</span>
              <span className="font-black text-emerald-300">
                {selectedRole.name} ({selectedRole.badgeLabel})
              </span>
            </div>
          )}
        </div>

        {/* 본문 */}
        <div className="space-y-4 overflow-y-auto p-4">
          {tab === "SCHEDULE" ? (
            <>
              {/* 72시간 실시간 카운트다운 진행 바 */}
              <div className="rounded-[4px] border border-amber-400/40 bg-[#17202E] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-amber-300">
                      현재 단계: {phaseInfo.isSeasonEnded ? "시즌 종료 · 기부 확정" : `Day ${phaseInfo.virtualDay} · ${phaseInfo.phaseLabel}`}
                    </p>
                    <p className="text-xs font-bold text-white">{phaseInfo.dayHeadline}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-400">{SEASON_DURATION_HOURS}시간 카운트다운</p>
                    <p className="font-mono text-2xl font-black tracking-wider text-[#FEF08A]">
                      {phaseInfo.countdownLabel}
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400 transition-all"
                    style={{ width: `${Math.max(3, progressPct)}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
                  <span>00h (Day 1 시작)</span>
                  <span>24h (Day 2 시작)</span>
                  <span>48h (Day 3 시작)</span>
                  <span>72h (시즌 종료 · 기부 확정)</span>
                </div>

                {/* Day 1/2/3/종료 시점 프리뷰 전환 */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-700/60 pt-2.5 text-[10.5px]">
                  <span className="font-bold text-slate-400">시점 확인:</span>
                  {(
                    [
                      { label: "Day 1 진출", sec: 2 * 3600 },
                      { label: "Day 2 공성 준비", sec: 30 * 3600 },
                      { label: "Day 3 최종 공성", sec: 58 * 3600 },
                      { label: "72h 시즌 종료", sec: SEASON_DURATION_SECONDS },
                    ] as const
                  ).map((preset) => {
                    const active = previewElapsedOverrideSec === preset.sec;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onChangePreviewElapsedSec(preset.sec);
                          if (preset.sec >= SEASON_DURATION_SECONDS) setTab("FINALE");
                        }}
                        className={`rounded border px-2 py-0.5 font-bold transition ${
                          active
                            ? "border-amber-300 bg-amber-500/25 text-amber-100"
                            : "border-slate-600/70 bg-slate-900/75 text-slate-300 hover:border-amber-400/60 hover:text-white"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                  {previewElapsedOverrideSec !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onChangePreviewElapsedSec(null);
                      }}
                      className="rounded border border-sky-400/50 bg-sky-950/50 px-2 py-0.5 font-bold text-sky-200 hover:bg-sky-900/60"
                    >
                      실시간 복귀
                    </button>
                  )}
                </div>
              </div>

              {/* Day 1 / Day 2 / Day 3 공식 목표 3단 카드 */}
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {SEASON_THREE_DAY_BLUEPRINT.map((stage) => {
                  const isCurrent = !phaseInfo.isSeasonEnded && phaseInfo.virtualDay === stage.day;
                  const isPassed = phaseInfo.isSeasonEnded || phaseInfo.virtualDay > stage.day;
                  return (
                    <div
                      key={stage.day}
                      className={`rounded-[4px] border p-3 ${
                        isCurrent
                          ? "border-[#FACC15] bg-amber-950/30 shadow-[0_0_24px_rgba(250,204,21,0.16)]"
                          : isPassed
                            ? "border-emerald-500/45 bg-emerald-950/15"
                            : "border-slate-700/70 bg-[#151D29]"
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-1">
                        <span className="font-mono text-[10px] font-black text-amber-300">
                          {stage.hourRangeLabel}
                        </span>
                        {isCurrent ? (
                          <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9.5px] font-black text-slate-950">
                            진행 중
                          </span>
                        ) : isPassed ? (
                          <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9.5px] font-black text-emerald-200">
                            달성
                          </span>
                        ) : (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-400">
                            예정
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-black text-white">{stage.title}</h3>
                      <p className="mt-0.5 text-[11px] font-bold text-amber-200">{stage.headline}</p>
                      <ul className="mt-2 space-y-1 text-[10.5px] text-slate-300">
                        {stage.goals.map((g) => (
                          <li key={g} className="flex items-start gap-1.5">
                            <span className="mt-0.5 text-amber-300">•</span>
                            <span className="leading-snug">{g}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>

              {/* #2 Day 2 공성 준비 실행 (비용 + 짧은 동사) */}
              {onExecuteDay2SiegePrep && myPlayer && (
                <div className="rounded-[4px] border border-amber-400/55 bg-[#191E2A] p-3 text-[10.5px]">
                  <p className="mb-2 font-black text-[#FEF08A]">🏗️ Day 2 공성 준비</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => onExecuteDay2SiegePrep({ kind: "ROAD_TILE", tileCount: 1, planId: "SMALL_ENG" })}
                      className="rounded border border-sky-400/55 bg-sky-950/55 p-2 text-left transition hover:border-sky-300 hover:bg-sky-900/65"
                    >
                      <p className="font-black text-sky-200">🛣️ 건설 (+1칸)</p>
                      <p className="mt-0.5 font-mono text-[9.5px] text-white">
                        🪵{SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.wood.toLocaleString()} · 🪨
                        {SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.stone.toLocaleString()} · ⛏
                        {SIEGE_DAY2_SINK_COSTS.ROAD_PER_TILE_SMALL.iron.toLocaleString()}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onExecuteDay2SiegePrep({ kind: "CRAFT_RAM", count: 1 })}
                      className="rounded border border-amber-400/55 bg-amber-950/55 p-2 text-left transition hover:border-amber-300 hover:bg-amber-900/65"
                    >
                      <p className="font-black text-amber-200">🪵 제작 (충차 1)</p>
                      <p className="mt-0.5 font-mono text-[9.5px] text-white">
                        🌾{SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.food.toLocaleString()} 🪵
                        {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.wood.toLocaleString()} ⛏
                        {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.iron.toLocaleString()} 🪨
                        {SIEGE_DAY2_SINK_COSTS.RAM_CRAFT_PER_UNIT.stone.toLocaleString()}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onExecuteDay2SiegePrep({
                          kind: "ESCORT_SUPPLY",
                          optionId: "LIGHT_ESCORT",
                          cityId: primaryCity?.id,
                        })
                      }
                      className="rounded border border-emerald-400/55 bg-emerald-950/55 p-2 text-left transition hover:border-emerald-300 hover:bg-emerald-900/65"
                    >
                      <p className="font-black text-emerald-200">🛡️ 호위 (+35pt)</p>
                      <p className="mt-0.5 font-mono text-[9.5px] text-white">
                        🌾{SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.food.toLocaleString()} · 🪵
                        {SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.wood.toLocaleString()} · ⛏
                        {SIEGE_DAY2_SINK_COSTS.ESCORT_SUPPLY.LIGHT_ESCORT.iron.toLocaleString()}
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* 상태 저장 + PMP 훅(접기) */}
              {persistenceSummary && (
                <div className="rounded-[4px] border border-slate-700/80 bg-[#141C28] p-2.5 text-[10.5px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-black text-sky-200">💾 {persistenceSummary.storageBadgeLabel}</span>
                    <span className="font-mono text-[10px] text-amber-200">{liveResourcesLabel}</span>
                  </div>
                  <details className="mt-1.5 border-t border-slate-700/60 pt-1.5">
                    <summary className="cursor-pointer font-bold text-emerald-300">
                      🪙 PMP 활동 훅 · 저장 안내 (도움말)
                    </summary>
                    <p className="mt-1 text-[10px] text-slate-400">{persistenceSummary.isolationNote}</p>
                    <ul className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-2">
                      {PMP_ACTIVITY_HOOK_POINTS.map((hp) => (
                        <li
                          key={hp.id}
                          className="rounded border border-slate-700/70 bg-slate-900/75 px-2 py-1 text-[9.5px]"
                        >
                          <p className="font-bold text-white">{hp.activityName}</p>
                          <p className="text-emerald-200/85">{hp.dailyCapNote}</p>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              )}
            </>
          ) : (
            <>
              {/* C-9: 시즌 종료 기부 확정 배너 & 기부처 */}
              <div className="rounded-[4px] border-2 border-emerald-400/65 bg-gradient-to-r from-emerald-950/80 via-[#152420] to-amber-950/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/60 bg-emerald-900/70 px-2.5 py-0.5 text-[10.5px] font-black text-emerald-100">
                    <Gift className="h-3.5 w-3.5" />
                    72시간 3일천하 시즌 종료 · 기부 확정 배너
                  </span>
                  <span className="font-mono text-[11px] font-bold text-amber-200">
                    {primaryCity?.name ?? "낙양 황성"} 최종 공성 결산
                  </span>
                </div>
                <h3 className="mt-1.5 font-serif text-base font-black text-[#FEF08A]">
                  🎁 {donationInfo.itemLabel}
                </h3>
                <p className="mt-0.5 text-xs text-emerald-100">
                  {donationInfo.recipientLabel}
                  {donationInfo.valueKrw > 0 && (
                    <span className="ml-1.5 font-mono text-amber-200">
                      · {donationInfo.valueKrw.toLocaleString()}원
                    </span>
                  )}
                </p>

                <div className="mt-2 rounded border border-emerald-400/45 bg-black/35 p-2 text-[10.5px]">
                  {seasonSettlement ? (
                    <p className="font-bold text-emerald-200">
                      ✅ 정산 완료 · {seasonSettlement.summary}
                    </p>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-300">시즌 종료 시 일괄 정산 (AI 제외)</span>
                      {onFinalizeSeasonSettlement && !isGuestMode && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playFanfare(false);
                            onFinalizeSeasonSettlement();
                          }}
                          className="rounded border border-emerald-300/70 bg-emerald-800/80 px-2.5 py-1 text-[10.5px] font-black text-white hover:bg-emerald-700"
                        >
                          정산
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* 시즌 랭킹 */}
              <div className="rounded-[4px] border border-[#BDA06E]/45 bg-[#151C27] p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-black text-[#F0D395]">
                    <Trophy className="h-4 w-4 text-amber-300" />
                    시즌 {season.seasonNumber ?? 1} 랭킹
                  </h4>
                  <span className="rounded border border-emerald-400/45 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                    🏅 공병·운송 ×1.5
                  </span>
                </div>
                <details className="mb-2 rounded border border-slate-700/80 bg-slate-900/70 px-2.5 py-1.5 text-[10px] text-slate-300">
                  <summary className="cursor-pointer font-bold text-amber-300">계산 규칙 (도움말)</summary>
                  <p className="mt-1">
                    전투·영토(성채×120+영토×10+군왕전Lv×15) + 공병(도로×35+막사×45+90) + 운송(호위×140+지원×40+110). 공병·운송 무과금 우대 상한 ×1.5 고정(구독 가산 +0%), PMC 직접 환금 금지.
                  </p>
                </details>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-700/80 text-[10px] text-slate-400">
                        <th className="py-1.5 pr-2">순위</th>
                        <th className="py-1.5 pr-2">군주</th>
                        <th className="py-1.5 pr-2">역할</th>
                        <th className="py-1.5 pr-2 text-right">전투·영토</th>
                        <th className="py-1.5 pr-2 text-right">공병·운송</th>
                        <th className="py-1.5 pr-2 text-right">우대 가산</th>
                        <th className="py-1.5 text-right">총점</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rankingRows.map((row, idx) => {
                        const isMe = row.player.id === myPlayerId;
                        return (
                          <tr
                            key={row.player.id}
                            className={`border-b border-slate-800/70 ${
                              isMe ? "bg-amber-950/35" : ""
                            }`}
                          >
                            <td className="py-1.5 pr-2 font-mono font-black text-amber-300">
                              {idx + 1}위
                            </td>
                            <td className="py-1.5 pr-2 font-bold text-white">
                              {row.player.nickname}
                              {isMe && (
                                <span className="ml-1 rounded bg-sky-500/30 px-1 py-0.5 text-[9px] text-sky-200">
                                  나
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 pr-2">
                              <span
                                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                                  row.f2pBoosted
                                    ? "border border-emerald-400/50 bg-emerald-950/70 text-emerald-200"
                                    : "border border-slate-600/60 bg-slate-900 text-slate-300"
                                }`}
                              >
                                {row.f2pBoosted && <Medal className="h-2.5 w-2.5" />}
                                {row.roleLabel}
                              </span>
                            </td>
                            <td className="py-1.5 pr-2 text-right font-mono text-slate-300">
                              {row.combatScore.toLocaleString()}
                            </td>
                            <td className="py-1.5 pr-2 text-right font-mono text-sky-300">
                              {(row.engineerRoadScore + row.logisticsConvoyScore).toLocaleString()}
                            </td>
                            <td className="py-1.5 pr-2 text-right font-mono text-emerald-300">
                              +{row.f2pRoleBonusScore.toLocaleString()}
                            </td>
                            <td className="py-1.5 text-right font-mono font-black text-[#FEF08A]">
                              {row.totalSeasonScore.toLocaleString()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 다음 시즌 사전 등록 */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-sky-400/55 bg-gradient-to-r from-[#132033] via-[#172338] to-[#1E1B32] p-3">
                <div>
                  <h4 className="flex items-center gap-1.5 font-serif text-sm font-black text-white">
                    <Sparkles className="h-3.5 w-3.5 text-sky-300" /> {NEXT_SEASON_PREVIEW.title}
                  </h4>
                  <p className="mt-0.5 text-[10.5px] text-emerald-200">
                    🎁 {NEXT_SEASON_PREVIEW.featuredDonationPool} · 🌍 {NEXT_SEASON_PREVIEW.expansionHint}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playFanfare(false);
                    onTogglePreRegister();
                  }}
                  className={`flex items-center gap-1.5 rounded-[4px] px-4 py-1.5 text-xs font-black transition ${
                    isNextSeasonPreRegistered
                      ? "border border-emerald-400/70 bg-emerald-900/80 text-emerald-100"
                      : "tactics-btn-gold"
                  }`}
                >
                  {isNextSeasonPreRegistered ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> 완료
                    </>
                  ) : (
                    <>
                      <BellRing className="h-3.5 w-3.5" /> 사전 등록
                    </>
                  )}
                </button>
              </div>

              {/* 공식라운지 공지(접기) */}
              <details className="rounded-[4px] border border-[#BDA06E]/40 bg-[#141B26] px-3 py-2 text-[11px]">
                <summary className="flex cursor-pointer items-center justify-between font-black text-[#F0D395]">
                  <span>📢 공지 · 패치 노트 ({OFFICIAL_LOUNGE_NOTICES.length})</span>
                  <span className="font-mono text-[10px] font-normal text-slate-400">
                    {isGuestMode ? "데모" : "라이브"}
                  </span>
                </summary>
                <div className="mt-2 space-y-1.5">
                  {OFFICIAL_LOUNGE_NOTICES.map((n) => (
                    <div
                      key={n.id}
                      className="rounded border border-slate-700/70 bg-[#0F151E] p-2 text-[10.5px]"
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-amber-400/20 px-1.5 py-px text-[9.5px] font-black text-amber-200">
                          {n.tag}
                        </span>
                        <strong className="text-white">{n.title}</strong>
                        <span className="ml-auto font-mono text-[10px] text-slate-400">{n.date}</span>
                      </div>
                      <p className="mt-0.5 text-slate-300">{n.summary}</p>
                    </div>
                  ))}
                </div>
              </details>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
