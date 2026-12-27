"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Eye,
  HeartHandshake,
  Sparkles,
  Swords,
  Users,
  Wrench,
  X,
} from "lucide-react";
import {
  aggregateRoleContributions,
  ALLIANCE_ROLE_SPECS,
  evaluateOfficerLogisticsImpact,
  type ClubRoleMember,
  type OfficerLogisticsStatus,
} from "@/domain/services/alliance-role-merc.service";
import {
  resolveSeason3DayTimeline,
  SEASON_3DAY_WARP_PRESETS,
} from "@/domain/services/season-3day-timeline.service";
import {
  estimateCoreSiegeWallDamage,
  type CoreCitySiegeState,
  type DonationPledgeRecord,
  type PersonalSeasonReward,
} from "@/domain/services/siege-donation-ledger.service";
import { soundEngine } from "../assets/sound-engine";
import { Season3DayDonationTab } from "./Season3DayDonationTab";
import { SeasonHegemonySettlementCard } from "./SeasonHegemonySettlementCard";

export type Season3DayWarTab = "TIMELINE" | "ROLES" | "DONATION";

interface Season3DayWarModalProps {
  readonly open: boolean;
  readonly defaultTab?: Season3DayWarTab;
  readonly elapsedHours: number;
  readonly factionAttackBuffPct: number;
  readonly logistics: OfficerLogisticsStatus;
  readonly roster: ReadonlyArray<ClubRoleMember>;
  readonly coreSiege: CoreCitySiegeState;
  readonly donationLedger: ReadonlyArray<DonationPledgeRecord>;
  readonly lastPersonalReward: PersonalSeasonReward | null;
  readonly isSandboxMode?: boolean;
  readonly onWarpElapsedHours: (hours: number) => void;
  readonly onToggleSupply: () => void;
  readonly onToggleEngineers: () => void;
  readonly onExecuteCoreSiege: () => void;
  readonly onResetCoreSiege: () => void;
  readonly onOpenArenaModal: () => void;
  readonly onOpenThreeLaneModal: (tab: "CITIES" | "DEPLOY") => void;
  readonly onClose: () => void;
}

const BASE_CORE_SIEGE_POWER = 2600;

/**
 * Phase C: 72시간 3일천하 · 구단/용병 역할(1·3·9·관료) · 핵심성 공성 & PosMul 기부 약정 원장 3탭 모달
 */
export function Season3DayWarModal({
  open,
  defaultTab = "TIMELINE",
  elapsedHours,
  factionAttackBuffPct,
  logistics,
  roster,
  coreSiege,
  donationLedger,
  lastPersonalReward,
  isSandboxMode = false,
  onWarpElapsedHours,
  onToggleSupply,
  onToggleEngineers,
  onExecuteCoreSiege,
  onResetCoreSiege,
  onOpenArenaModal,
  onOpenThreeLaneModal,
  onClose,
}: Season3DayWarModalProps) {
  const [tab, setTab] = useState<Season3DayWarTab>(defaultTab);

  useEffect(() => {
    if (open) setTab(defaultTab);
  }, [open, defaultTab]);

  const timeline = useMemo(
    () =>
      resolveSeason3DayTimeline({
        elapsedHours,
        coreCityCaptured: Boolean(coreSiege.capturedBySide),
      }),
    [elapsedHours, coreSiege.capturedBySide]
  );

  const logisticsImpact = useMemo(
    () => evaluateOfficerLogisticsImpact(logistics),
    [logistics]
  );

  const damagePreview = useMemo(
    () =>
      estimateCoreSiegeWallDamage({
        baseSiegePower: BASE_CORE_SIEGE_POWER,
        logistics,
        factionAttackBuffPct,
        overtimeBuffAmpPct: timeline.overtimeBuffAmpPct,
      }),
    [logistics, factionAttackBuffPct, timeline.overtimeBuffAmpPct]
  );

  const contrib = useMemo(() => aggregateRoleContributions(roster), [roster]);

  if (!open) return null;

  const durabilityPct = Math.max(
    0,
    Math.min(100, Math.round((coreSiege.currentDurability / Math.max(1, coreSiege.maxDurability)) * 100))
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-sm">
      <div className="slg-frame slg-modal-shell flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[4px] border border-[#BDA06E]/60">
        {/* 상단 수묵 쟁패 파노라마 헤더 */}
        <div
          className="relative border-b border-[#BDA06E]/45 bg-cover bg-center"
          style={{ backgroundImage: "url('/assets/scenes/season-war-bg.jpg')" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#0C1119]/76 via-[#131A26]/38 to-[#1B1214]/68 px-4 py-3.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-sm font-black text-[#FFF3D1] drop-shadow">
                3일천하 72h 시즌 지휘 · 구단 역할 · PosMul 기부 원장
              </h2>
              <div className="flex rounded border border-[#BDA06E]/45 bg-[#0B1018]/85 text-xs backdrop-blur-xs">
                {[
                  { id: "TIMELINE", label: "⏳ 72h·핵심성 공성", icon: Clock },
                  { id: "ROLES", label: "🏛️ 구단·관료 역할", icon: Users },
                  { id: "DONATION", label: "💚 기부 약정 원장", icon: HeartHandshake },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setTab(item.id as Season3DayWarTab);
                      }}
                      className={`flex items-center gap-1 px-3 py-1 font-bold ${
                        tab === item.id ? "tactics-btn-gold" : "text-slate-200 hover:text-white"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="rounded border border-[#BDA06E]/35 bg-black/50 p-1 text-[#E6CFA0] hover:bg-[#2B3746] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 현재 페이즈 요약 띠 (함락 시 연장전/Day 3 결판 상태 일관 표기) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/70 bg-[#101722] px-4 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded border px-2 py-0.5 font-black ${
                coreSiege.capturedBySide
                  ? "border-emerald-400/70 bg-emerald-950/65 text-emerald-200"
                  : "border-amber-400/60 bg-amber-950/60 text-amber-200"
              }`}
            >
              {coreSiege.capturedBySide
                ? `🏆 시즌 결판 완료 (${timeline.phase === "OVERTIME_ARENA" ? "연장전" : timeline.spec.shortBadge})`
                : timeline.spec.title}
            </span>
            <span className="font-mono text-sky-200">{timeline.countdownLabel}</span>
            {timeline.overtimeBuffAmpPct > 0 && (
              <span className="rounded border border-rose-400/70 bg-rose-950/65 px-2 py-0.5 font-mono text-[10.5px] font-black text-rose-200">
                연장전 버프 증폭 +{timeline.overtimeBuffAmpPct}% (시간당 +3%, 최대 +24%)
              </span>
            )}
          </div>
          <span className="text-[10.5px] font-bold text-emerald-300">
            대장군급 공정 상한 +0% P2W · PMC 직접 지급 0 PMC
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5">
          {/* 탭 1: 72h 타임라인 & 핵심성 공성 */}
          {tab === "TIMELINE" && (
            <div className="space-y-3.5">
              <SeasonHegemonySettlementCard />
              {/* 시즌 타임라인 현황 (타임 워프 시뮬레이션은 게스트·DEV 전용) */}
              <div className="rounded border border-[#BDA06E]/45 bg-[#121924] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-black text-[#F0D395]">
                    {isSandboxMode
                      ? "⏱️ 시즌 시점 전환 (게스트·DEV 시뮬레이션)"
                      : "⏱️ 72시간 3일천하 진행 단계"}
                  </span>
                  <span className="text-[11px] text-slate-300">{timeline.spec.objective}</span>
                </div>
                {isSandboxMode && (
                  <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {SEASON_3DAY_WARP_PRESETS.map((preset) => {
                      const active = timeline.phase === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onWarpElapsedHours(preset.elapsedHours);
                          }}
                          className={`rounded border px-2.5 py-2 text-left focus:outline-none ${
                            active
                              ? "border-[#FACC15] bg-amber-950/65 text-[#FEF08A]"
                              : "border-slate-700 bg-[#0B1018] text-slate-300 hover:border-[#BDA06E]/60"
                          }`}
                        >
                          <div className="text-xs font-black">{preset.label}</div>
                          <div className="mt-0.5 text-[10px] opacity-85">{preset.hint}</div>
                        </button>
                      );
                    })}
                  </div>
                )}
                {timeline.spec.arenaTiebreakerActive && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded border border-rose-400/60 bg-rose-950/40 px-3 py-2 text-xs">
                    <span className="font-bold text-rose-100">
                      🔥 72시간 내 미함락 → 연장전 자동 돌입! 연무전(Bo3) 대표전과 버프 증폭(+
                      {timeline.overtimeBuffAmpPct}%)으로 강제 결판!
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playWarDrum();
                        onClose();
                        onOpenArenaModal();
                      }}
                      className="tactics-btn-gold rounded px-3 py-1 text-[11px] font-black"
                    >
                      연무전 대표전 열기 ⚔️
                    </button>
                  </div>
                )}
              </div>

              {/* 관료 보급·공병 토글 + 핵심성 공성 패널 */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="space-y-2.5 rounded border border-sky-400/45 bg-[#111824] p-3 text-xs">
                  <div className="font-black text-sky-200">
                    🛠️ 무과금 관료 군수 상태 (공성 피해 직결)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!isSandboxMode}
                      onClick={onToggleSupply}
                      className={`rounded border p-2.5 text-left disabled:cursor-default ${
                        logistics.supplyActive
                          ? "border-emerald-400/70 bg-emerald-950/45 text-emerald-100"
                          : "border-rose-400/70 bg-rose-950/50 text-rose-100"
                      }`}
                    >
                      <div className="font-black">
                        📦 보급선: {logistics.supplyActive ? "유지 ON (100%)" : "차단 OFF (-20%)"}
                      </div>
                      <div className="mt-0.5 text-[10px] opacity-85">
                        {isSandboxMode ? "클릭해 보급 끊김 페널티 시뮬레이션" : "관료 보급로 연결 상태에 따라 자동 반영"}
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={!isSandboxMode}
                      onClick={onToggleEngineers}
                      className={`rounded border p-2.5 text-left disabled:cursor-default ${
                        logistics.engineersDeployed
                          ? "border-emerald-400/70 bg-emerald-950/45 text-emerald-100"
                          : "border-rose-400/70 bg-rose-950/50 text-rose-100"
                      }`}
                    >
                      <div className="font-black">
                        🛠️ 공병대: {logistics.engineersDeployed ? "투입 ON (100%)" : "미투입 OFF (-70%)"}
                      </div>
                      <div className="mt-0.5 text-[10px] opacity-85">
                        {isSandboxMode ? "클릭해 공병 부재 페널티 시뮬레이션" : "공병 충차 호위 완료 시 자동 반영"}
                      </div>
                    </button>
                  </div>
                  <div className="rounded border border-slate-700 bg-[#0B1018] p-2 text-[11px] text-slate-200">
                    <div>{logisticsImpact.summary}</div>
                    <div className="mt-1 font-mono text-amber-200">
                      예상 핵심성 성벽 피해: {damagePreview.finalDamage.toLocaleString()} (기준{" "}
                      {BASE_CORE_SIEGE_POWER.toLocaleString()} × 보급 {damagePreview.moraleAttackMult.toFixed(2)}{" "}
                      × 공병 {damagePreview.siegeWallDamageMult.toFixed(2)} × 버프/연장{" "}
                      {damagePreview.buffTotalMult.toFixed(2)})
                    </div>
                  </div>
                </div>

                {/* 적 핵심성 공성 실행 카드 */}
                <div className="space-y-2.5 rounded border border-amber-400/55 bg-[#161510] p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-amber-200">🏰 {coreSiege.targetCityName}</span>
                    <span className="font-mono font-black text-white">
                      성벽 {coreSiege.currentDurability.toLocaleString()} /{" "}
                      {coreSiege.maxDurability.toLocaleString()} ({durabilityPct}%)
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-rose-600 via-amber-500 to-emerald-400 transition-all"
                      style={{ width: `${durabilityPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-300">{coreSiege.lastDamageNote}</p>

                  {coreSiege.capturedBySide ? (
                    <div className="space-y-2 rounded border border-emerald-400/65 bg-emerald-950/45 p-2.5">
                      <div className="font-black text-emerald-200">
                        🏆 핵심성 함락 완료! PosMul 공익 기부 약정 원장에 자동 확정되었습니다.
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setTab("DONATION")}
                          className="tactics-btn-gold flex-1 rounded py-1.5 text-xs font-black"
                        >
                          💚 확정된 기부 약정 원장 보기
                        </button>
                        {isSandboxMode && (
                          <button
                            type="button"
                            onClick={onResetCoreSiege}
                            className="rounded border border-slate-600 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200"
                          >
                            재시뮬레이션
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={onExecuteCoreSiege}
                      className={`flex w-full items-center justify-center gap-2 rounded py-2.5 text-xs font-black ${
                        timeline.spec.coreSiegeUnlocked
                          ? "bg-[#A3362C] text-white hover:bg-[#BE3E32]"
                          : "border border-slate-600 bg-slate-800 text-slate-300"
                      }`}
                    >
                      <Swords className="h-4 w-4" />
                      {timeline.spec.coreSiegeUnlocked
                        ? `적 핵심성 공성 타격 (예상 -${damagePreview.finalDamage.toLocaleString()})`
                        : "Day 3 공성 개방(60시간 경과) 후 핵심성 공성 개시 가능"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 탭 2: 연맹 구단·용병 역할 (1·3·9·관료) */}
          {tab === "ROLES" && (
            <div className="space-y-3.5">
              {/* 4대 직책 편제 카드 */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {(["SUPREME_COMMANDER", "CORPS_LEADER", "VANGUARD_CAPTAIN", "OFFICER"] as const).map(
                  (roleKey) => {
                    const spec = ALLIANCE_ROLE_SPECS[roleKey];
                    return (
                      <div
                        key={roleKey}
                        className={`rounded border p-2.5 text-xs ${
                          roleKey === "OFFICER"
                            ? "border-emerald-400/60 bg-emerald-950/25"
                            : "border-slate-700 bg-[#111824]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-black text-[#F0D395]">{spec.label}</span>
                          <span className="rounded bg-black/45 px-1.5 py-0.5 font-mono text-[9.5px] text-sky-200">
                            {spec.quotaLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-[10.5px] text-slate-300">{spec.summary}</p>
                        <ul className="mt-1.5 space-y-0.5 text-[10px] text-slate-200">
                          {spec.coreDuties.map((d) => (
                            <li key={d}>• {d}</li>
                          ))}
                        </ul>
                      </div>
                    );
                  }
                )}
              </div>

              {/* 관료 4대 필수 액션 바 */}
              <div className="flex flex-wrap items-center gap-2 rounded border border-emerald-400/50 bg-emerald-950/25 p-2.5 text-xs">
                <span className="font-black text-emerald-200">무과금 관료 즉시 액션:</span>
                <button
                  type="button"
                  onClick={onToggleSupply}
                  className="rounded border border-emerald-400/60 bg-emerald-900/60 px-2.5 py-1 font-bold text-white"
                >
                  📦 보급선 {logistics.supplyActive ? "유지 중" : "긴급 복구"}
                </button>
                <button
                  type="button"
                  onClick={onToggleEngineers}
                  className="flex items-center gap-1 rounded border border-sky-400/60 bg-sky-900/60 px-2.5 py-1 font-bold text-white"
                >
                  <Wrench className="h-3 w-3" />
                  공병대 {logistics.engineersDeployed ? "투입 중" : "긴급 투입"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenThreeLaneModal("DEPLOY");
                  }}
                  className="flex items-center gap-1 rounded border border-amber-400/60 bg-amber-900/60 px-2.5 py-1 font-bold text-amber-100"
                >
                  <Eye className="h-3 w-3" /> 숨김 연맹 정찰
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenThreeLaneModal("CITIES");
                  }}
                  className="flex items-center gap-1 rounded border border-amber-300/60 bg-[#251E14] px-2.5 py-1 font-bold text-amber-200"
                >
                  <Sparkles className="h-3 w-3" /> 버프성 유지
                </button>
              </div>

              {/* 편제표 & 스카우트 평점/기여도 */}
              <div className="rounded border border-slate-700 bg-[#101620] p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-black text-[#DFC186]">
                    청진영 구단·용병 편제표 (총 무훈 {contrib.totalMerit.toLocaleString()} · 관료 군수 기여{" "}
                    {contrib.totalLogistics.toLocaleString()})
                  </span>
                  <span className="text-[10.5px] text-amber-200">
                    핵심 공로: 선봉 [{contrib.topVanguard?.nickname ?? "-"}] · 관료 [
                    {contrib.topOfficer?.nickname ?? "-"}]
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {roster.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded border border-slate-700/80 bg-[#0B1018] px-2.5 py-2 text-[11px]"
                    >
                      <div>
                        <span className="font-black text-white">{m.nickname}</span>
                        {m.isMercenary && (
                          <span className="ml-1.5 rounded bg-amber-950 px-1.5 py-px text-[9px] font-bold text-amber-200">
                            연무 용병 · {m.scoutGrade}등급
                          </span>
                        )}
                        <div className="text-[10px] text-slate-400">
                          {ALLIANCE_ROLE_SPECS[m.role].label} · 담당 {m.assignedLane}
                        </div>
                      </div>
                      <div className="text-right font-mono text-[10px] text-slate-300">
                        <div>무훈 {m.meritScore.toLocaleString()}</div>
                        <div className="text-emerald-300">
                          보급/공병/정찰 {(m.supplyScore + m.engineerScore + m.scoutScore).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 탭 3: PosMul 기부 약정 원장 */}
          {tab === "DONATION" && (
            <Season3DayDonationTab
              donationLedger={donationLedger}
              lastPersonalReward={lastPersonalReward}
            />
          )}
        </div>
      </div>
    </div>
  );
}
