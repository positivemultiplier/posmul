"use client";

import { useState } from "react";
import { Check, Clock, Compass, MapPin, ShieldAlert, X, Zap } from "lucide-react";
import {
  formatDurationKorean,
  getRemainingCooldownMs,
  isPlotReady,
  isReorgActive,
  PLOT_BUILD_COOLDOWN_MS,
  RELOCATION_COOLDOWN_MS,
  RESURGENCE_COOLDOWN_MS,
  START_REGIONS,
  type CastleRelocationState,
  type ResurgenceMode,
  type StartRegionId,
} from "@/domain/services/castle-relocation-policy";
import type { CityEntity, PlayerFiefRelocationState } from "@/domain/entities/game-models";
import { useSharedNowMs } from "../hooks/useSharedClock";
import { soundEngine } from "../assets/sound-engine";
import { AllianceFiefRelocationSection } from "./AllianceFiefRelocationSection";

export type RelocationModalTab = "RELOCATE" | "RESURGENCE";

interface CastleRelocationModalProps {
  readonly defaultTab?: RelocationModalTab;
  readonly state: CastleRelocationState;
  readonly hasAlliance: boolean;
  readonly allianceCities?: ReadonlyArray<CityEntity>;
  readonly fiefState?: PlayerFiefRelocationState | null;
  readonly goldBalance?: number;
  readonly isPending?: boolean;
  readonly onRelocateToAllianceCity?: (cityId: string) => void;
  readonly onDonateGreenTile?: () => void;
  readonly onExecuteRelocate: () => void;
  readonly onInstantFinishPlot: () => void;
  readonly onFocusPlot: (q: number, r: number) => void;
  readonly onExecuteResurgence: (mode: ResurgenceMode, targetRegionId?: StartRegionId) => void;
  readonly onClose: () => void;
}

/**
 * 《삼국지: 천하결전》 주성 이전(부지 건설 → 이전) 및 재기(본 지역 / 지역 선택) 모달
 */
export function CastleRelocationModal({
  defaultTab = "RESURGENCE",
  state,
  hasAlliance,
  allianceCities = [],
  fiefState = null,
  goldBalance = 0,
  isPending = false,
  onRelocateToAllianceCity,
  onDonateGreenTile,
  onExecuteRelocate,
  onInstantFinishPlot,
  onFocusPlot,
  onExecuteResurgence,
  onClose,
}: CastleRelocationModalProps) {
  const [tab, setTab] = useState<RelocationModalTab>(defaultTab);
  const [resurgenceMode, setResurgenceMode] = useState<ResurgenceMode>("CURRENT_REGION");
  const defaultOtherRegion =
    START_REGIONS.find((r) => r.id !== state.startRegionId)?.id ?? "BLUE_TOP_HOME";
  const [selectedRegionId, setSelectedRegionId] = useState<StartRegionId>(defaultOtherRegion);
  const [confirmResurgenceKey, setConfirmResurgenceKey] = useState<string | null>(null);
  const nowMs = useSharedNowMs(1000);
  const currentResurgenceKey = `${resurgenceMode}:${selectedRegionId}`;
  const isConfirmingResurgence = confirmResurgenceKey === currentResurgenceKey;

  const relocCdMs = getRemainingCooldownMs(state.lastRelocationAtMs, RELOCATION_COOLDOWN_MS, nowMs);
  const plotCdMs = getRemainingCooldownMs(state.lastPlotBuiltAtMs, PLOT_BUILD_COOLDOWN_MS, nowMs);
  const resurgenceCdMs = getRemainingCooldownMs(state.lastResurgenceAtMs, RESURGENCE_COOLDOWN_MS, nowMs);
  const reorgRemMs = state.reorgUntilMs ? Math.max(0, state.reorgUntilMs - nowMs) : 0;
  const reorgOn = isReorgActive(state, nowMs);
  const plotReady = isPlotReady(state.activePlot, nowMs);
  const plotRemMs = state.activePlot ? Math.max(0, state.activePlot.completesAtMs - nowMs) : 0;
  const currentRegionSpec =
    START_REGIONS.find((r) => r.id === state.startRegionId) ?? START_REGIONS[0]!;

  // 공식 카페 #5651 W2 시즌 감부 규칙: 동일 진영(본 지역) 내 재기는 횟수 무제한 무료 지원
  const canRunResurgence =
    resurgenceMode === "CURRENT_REGION" ||
    (resurgenceCdMs <= 0 && !hasAlliance && selectedRegionId !== state.startRegionId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm">
      <div className="slg-frame relative flex w-full max-w-3xl flex-col overflow-hidden rounded-[4px] border border-[#D4AF37]/65 bg-gradient-to-b from-[#252C36] via-[#1C222B] to-[#161B23] shadow-[0_24px_64px_rgba(0,0,0,0.9)]">
        {/* 상단 수묵 천도·재기 키아트 헤더 */}
        <div
          className="relative overflow-hidden border-b border-[#D4AF37]/45 bg-[#161D28] px-5 py-3.5"
          style={{
            backgroundImage: "url('/assets/scenes/castle-relocation-bg.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 48%",
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B101A]/52 via-[#121926]/14 to-[#1B1510]/44" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 shrink-0 text-[#F0D395] drop-shadow" />
                <h2 className="text-base font-black tracking-wide text-[#FFF7E2] drop-shadow">
                  {tab === "RESURGENCE" ? "주성 재기" : "주성 이전 (천도)"}
                </h2>
              </div>
              <div className="flex overflow-hidden rounded-[3px] border border-[#BDA06E]/55 bg-[#141A22]/90 text-xs backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setTab("RELOCATE");
                  }}
                  className={`px-3.5 py-1 font-bold transition ${
                    tab === "RELOCATE" ? "tactics-btn-gold" : "text-[#D4DFEA] hover:text-white"
                  }`}
                >
                  주성 이전
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setTab("RESURGENCE");
                  }}
                  className={`px-3.5 py-1 font-bold transition ${
                    tab === "RESURGENCE" ? "tactics-btn-gold" : "text-[#D4DFEA] hover:text-white"
                  }`}
                >
                  재기
                </button>
              </div>
              <span
                className={`rounded-[2px] border px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                  plotReady
                    ? "border-emerald-400/60 bg-emerald-950/85 text-emerald-200"
                    : state.activePlot
                      ? "border-amber-400/60 bg-amber-950/85 text-amber-200"
                      : relocCdMs > 0
                        ? "border-slate-500/60 bg-slate-900/85 text-slate-300"
                        : "border-[#DFC186]/55 bg-[#241E14]/85 text-[#F0D395]"
                }`}
              >
                {plotReady
                  ? "✓ 부지 완료 · 즉시 이전 가능"
                  : state.activePlot
                    ? `부지 건설 중 ${formatDurationKorean(plotRemMs)}`
                    : relocCdMs > 0
                      ? `이전 쿨타임 ${formatDurationKorean(relocCdMs)}`
                      : "부지 건설·천도 가능"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="닫기"
              className="shrink-0 rounded border border-[#BDA06E]/40 bg-black/45 p-1 text-[#E6CFA0] backdrop-blur-sm transition hover:bg-[#323C4A] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 정돈 상태 활성화 배너 */}
        {reorgOn && (
          <div className="flex items-center justify-between border-b border-amber-400/35 bg-amber-950/55 px-5 py-2 text-xs text-amber-100">
            <span className="flex items-center gap-1.5 font-bold">
              <ShieldAlert className="h-4 w-4 text-amber-300" />
              정돈 상태 적용 중 (유저 전투 시 주는 피해 -50%)
            </span>
            <span className="font-mono font-bold text-amber-200">
              남은 시간 {formatDurationKorean(reorgRemMs)}
            </span>
          </div>
        )}

        <div className="p-5">
          {tab === "RELOCATE" ? (
            <div className="space-y-4">
              {/* 현재 주성 & 건설 중인 부지 실시간 상태 */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-[3px] border border-[#BDA06E]/35 bg-[#151B24]/90 p-3.5">
                  <p className="text-[11px] font-bold text-[#9EB0C4]">현재 내 주성 위치</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-black text-[#FEF08A]">
                    <MapPin className="h-4 w-4 text-sky-300" />
                    ({state.homeCoord.q}, {state.homeCoord.r}) · {currentRegionSpec.shortName}
                  </p>
                  <p className="mt-1.5 font-mono text-[11px] text-[#C4D0DC]">
                    이전 쿨타임:{" "}
                    <span className={relocCdMs > 0 ? "text-amber-300" : "text-emerald-300"}>
                      {relocCdMs > 0 ? `${formatDurationKorean(relocCdMs)} 남음` : "사용 가능"}
                    </span>
                  </p>
                </div>

                <div className="rounded-[3px] border border-[#BDA06E]/35 bg-[#151B24]/90 p-3.5">
                  <p className="text-[11px] font-bold text-[#9EB0C4]">이전 부지 현황</p>
                  {state.activePlot ? (
                    <div className="mt-1 space-y-2">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onFocusPlot(state.activePlot!.q, state.activePlot!.r);
                            onClose();
                          }}
                          className="font-mono text-sm font-black text-emerald-300 underline decoration-emerald-400/50 hover:text-emerald-200"
                        >
                          부지 ({state.activePlot.q}, {state.activePlot.r})
                        </button>
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-200">
                          <Clock className="h-3.5 w-3.5" />
                          {plotReady ? "완공됨" : formatDurationKorean(plotRemMs)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {!plotReady && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onInstantFinishPlot();
                            }}
                            className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-400/60 bg-emerald-950/75 px-3 py-1 text-[11px] font-black text-emerald-100 hover:bg-emerald-900"
                          >
                            <Zap className="h-3 w-3 text-emerald-300" />
                            즉시 완공
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!plotReady || relocCdMs > 0}
                          onClick={() => {
                            soundEngine.playClick();
                            onExecuteRelocate();
                          }}
                          className="tactics-btn-gold rounded-[2px] px-4 py-1 text-xs font-black disabled:opacity-40"
                        >
                          이전 실행
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1">
                      <p className="text-xs text-[#C8D1DC]">
                        건설된 부지가 없습니다. 월드맵에서 원하는 토지를 클릭해{" "}
                        <span className="font-bold text-emerald-300">부지</span>를 건설하세요.
                      </p>
                      <p className="mt-1.5 font-mono text-[11px] text-[#9EB0C4]">
                        부지 건설 쿨타임:{" "}
                        <span className={plotCdMs > 0 ? "text-amber-300" : "text-emerald-300"}>
                          {plotCdMs > 0 ? `${formatDurationKorean(plotCdMs)} 남음` : "건설 가능"}
                        </span>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* MOD-09: 동맹 성지 6칸 내 천도 · 봉읍 해금 · 녹와 기부 실서버 패널 */}
              <AllianceFiefRelocationSection
                allianceCities={allianceCities}
                fiefState={fiefState}
                goldBalance={goldBalance}
                isPending={isPending}
                onRelocateToAllianceCity={onRelocateToAllianceCity}
                onDonateGreenTile={onDonateGreenTile}
              />

              {/* 원작 동일 규칙 안내 ([이전 방법] / [이전 쿨타임]) */}
              <div className="space-y-3 rounded-[3px] border border-[#4A5B6E]/45 bg-[#151A22]/85 p-4 text-[13px] leading-relaxed text-[#D7DEE7]">
                <div>
                  <h3 className="mb-1.5 text-sm font-black text-[#D49456]">[이전 방법]</h3>
                  <ul className="space-y-1.5 pl-1">
                    <li>
                      · 동맹 성지 주변 일정 범위 내의 토지로{" "}
                      <span className="font-bold text-emerald-400">이전</span>할 수 있습니다.
                    </li>
                    <li>
                      · 이전 범위 내에서 토지 1칸을 선택합니다. 선택한 칸과 인접한 6칸의 토지가
                      무귀속 토지이거나 본인이 점령한 토지일 경우,{" "}
                      <span className="font-bold text-emerald-400">부지</span> 지령으로 부지를
                      건설할 수 있습니다.
                    </li>
                    <li>
                      · 부지 건설에는 <span className="font-bold text-emerald-400">30분</span>이
                      소요됩니다. 완공 후, 부지를 눌러{" "}
                      <span className="font-bold text-emerald-400">이전</span> 지령을 사용하면
                      유저의 주성을 부지 위치로 이전할 수 있습니다.
                    </li>
                    <li>
                      · 동맹의 고레벨 성지 주변의 부지는 신청이 필요합니다. 신청은 해당 성지 중심의{" "}
                      <span className="font-bold text-emerald-400">성지</span> 버튼에서 진행합니다.
                    </li>
                  </ul>
                </div>

                <div>
                  <h3 className="mb-1.5 text-sm font-black text-[#D49456]">[이전 쿨타임]</h3>
                  <ul className="space-y-1 pl-1">
                    <li>
                      · 이전 쿨타임은 <span className="font-bold text-emerald-400">24시간</span>입니다.
                    </li>
                    <li>
                      · 부지 건설 쿨타임은 <span className="font-bold text-emerald-400">4시간</span>입니다.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* 천하결전 원형 2단 비교 카드: [본 지역] vs [지역 선택(먼저 동맹에서 탈퇴해야 함)] */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {/* 좌측: 본 지역 */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setResurgenceMode("CURRENT_REGION");
                  }}
                  className={`flex flex-col rounded-[3px] border text-left transition ${
                    resurgenceMode === "CURRENT_REGION"
                      ? "border-[#DFC186] bg-[#1E2530]/95 shadow-[0_0_24px_rgba(212,175,55,0.16)]"
                      : "border-[#4A5B6E]/55 bg-[#161C24]/90 hover:border-[#BDA06E]/75"
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-[#4A5B6E]/45 bg-[#262E3A]/85 px-4 py-2.5">
                    <span className="text-sm font-black text-[#E8CFA0]">본 지역</span>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-[2px] border ${
                        resurgenceMode === "CURRENT_REGION"
                          ? "border-emerald-400 bg-emerald-950/80 text-emerald-400"
                          : "border-[#64748B] bg-[#141A22]"
                      }`}
                    >
                      {resurgenceMode === "CURRENT_REGION" && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </span>
                  </div>
                  <ul className="flex-1 space-y-2.5 p-4 text-xs leading-relaxed text-[#D7DEE7]">
                    <li>· 자원이나 이미 점령한 토지, 건물은 잃지 않습니다.</li>
                    <li>
                      · <span className="font-bold text-[#E8B857]">시작 지역 또는 동맹 창설 지역</span>{" "}
                      내의 랜덤 위치로 이전합니다.
                    </li>
                    <li className="font-bold text-emerald-300">
                      · ✨ W2 시즌 혜택: 동일 진영 내 횟수 무제한 무료 재기 (#5651)
                    </li>
                    <li>· 본 동맹이 점령한 성지 범위 내로 우선 이전합니다.</li>
                  </ul>
                  <div className="border-t border-[#4A5B6E]/35 px-4 py-2 text-[11px] text-[#9EB0C4]">
                    현재 지역: <strong className="text-[#F0D395]">{currentRegionSpec.name}</strong>
                  </div>
                </button>

                {/* 우측: 지역 선택(먼저 동맹에서 탈퇴해야 함) */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    soundEngine.playClick();
                    setResurgenceMode("SELECT_REGION");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setResurgenceMode("SELECT_REGION");
                    }
                  }}
                  className={`flex cursor-pointer flex-col rounded-[3px] border text-left transition ${
                    resurgenceMode === "SELECT_REGION"
                      ? "border-[#DFC186] bg-[#1E2530]/95 shadow-[0_0_24px_rgba(212,175,55,0.16)]"
                      : "border-[#4A5B6E]/55 bg-[#161C24]/90 hover:border-[#BDA06E]/75"
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-[#4A5B6E]/45 bg-[#262E3A]/85 px-4 py-2.5">
                    <span className="text-sm font-black text-[#E8CFA0]">
                      지역 선택(먼저 동맹에서 탈퇴해야 함)
                    </span>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] border ${
                        resurgenceMode === "SELECT_REGION"
                          ? "border-emerald-400 bg-emerald-950/80 text-emerald-400"
                          : "border-[#64748B] bg-[#141A22]"
                      }`}
                    >
                      {resurgenceMode === "SELECT_REGION" && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </span>
                  </div>
                  <ul className="flex-1 space-y-2 break-keep p-4 text-xs leading-relaxed text-[#D7DEE7]">
                    <li>· 자원이나 이미 점령한 토지, 건물은 잃지 않습니다.</li>
                    <li>
                      · 동일 진영 다른 <span className="font-bold text-[#E8B857]">시작 지역</span> 내
                      랜덤 위치로 이전합니다.
                    </li>
                    <li>· 지역 선택 후 재기 시, 자신의 시작 지역이 변경됩니다.</li>
                    <li>
                      · 지역 선택 후 재기하면 <span className="font-bold text-[#E8B857]">정돈</span>{" "}
                      상태에 들어가며, 36시간 동안 지속됩니다.
                    </li>
                    <li>· 정돈 기간 동안 유저와 전투하면 자신이 주는 피해가 감소합니다.</li>
                  </ul>

                  {/* 지역 선택 칩 (지역 선택 모드일 때 활성화) */}
                  <div className="border-t border-[#4A5B6E]/35 px-4 py-2.5">
                    {hasAlliance ? (
                      <p className="text-[11px] font-bold text-rose-300">
                        현재 동맹 소속입니다. 먼저 동맹에서 탈퇴해야 지역 선택 재기가 가능합니다.
                      </p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Compass className="h-3.5 w-3.5 text-[#DFC186]" />
                        {START_REGIONS.filter((r) => r.id !== state.startRegionId).map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              soundEngine.playClick();
                              setResurgenceMode("SELECT_REGION");
                              setSelectedRegionId(r.id);
                            }}
                            className={`rounded-[2px] border px-2 py-0.5 text-[11px] font-bold transition ${
                              selectedRegionId === r.id && resurgenceMode === "SELECT_REGION"
                                ? "tactics-btn-gold border-[#F0D395]"
                                : "border-[#4A5B6E] bg-[#141A22] text-[#C4D0DC] hover:border-[#BDA06E]"
                            }`}
                          >
                            {r.shortName}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 하단 골드 '재기하기' 메인 버튼 (2단계 안전 확인) */}
              <div className="flex flex-col items-center gap-1.5 pt-1">
                {isConfirmingResurgence && canRunResurgence ? (
                  <div className="flex flex-wrap items-center justify-center gap-2 rounded-[3px] border border-amber-400/70 bg-amber-950/60 px-4 py-2">
                    <span className="text-xs font-bold text-amber-100">
                      {resurgenceMode === "SELECT_REGION"
                        ? "다른 지역으로 재기하면 36시간 정돈(-50% 피해)이 적용됩니다. 진행할까요?"
                        : "본 지역 내 랜덤 위치로 주성을 재기합니다. 진행할까요?"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setConfirmResurgenceKey(null);
                        onExecuteResurgence(
                          resurgenceMode,
                          resurgenceMode === "SELECT_REGION" ? selectedRegionId : undefined
                        );
                      }}
                      className="tactics-btn-gold rounded-[2px] px-4 py-1 text-xs font-black"
                    >
                      재기 확정
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setConfirmResurgenceKey(null);
                      }}
                      className="rounded-[2px] border border-slate-500/70 bg-slate-900/80 px-3 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                    >
                      취소
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canRunResurgence}
                    onClick={() => {
                      soundEngine.playClick();
                      setConfirmResurgenceKey(currentResurgenceKey);
                    }}
                    className="tactics-btn-gold min-w-[190px] rounded-[3px] border border-[#FFF2C6]/70 px-8 py-2.5 text-sm font-black tracking-wide shadow-lg disabled:opacity-45"
                  >
                    {resurgenceCdMs > 0 && resurgenceMode === "SELECT_REGION"
                      ? `재기 대기 (${formatDurationKorean(resurgenceCdMs)})`
                      : "재기하기"}
                  </button>
                )}
                {resurgenceMode === "SELECT_REGION" && hasAlliance && (
                  <p className="text-[11px] text-rose-300">
                    동맹 탈퇴 후 지역 선택 재기를 이용할 수 있습니다.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
