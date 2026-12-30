"use client";

import { useState } from "react";
import {
  Clock,
  Crown,
  Flame,
  Hammer,
  Navigation,
  Shield,
  Swords,
  X,
  Zap,
} from "lucide-react";
import type { PlayerEntity } from "@/domain/entities/game-models";
import { SIEGE_CAMP_IRON_COST } from "@/domain/services/cheongyeol-siege-camp";
import {
  evaluateCityNightTruce,
  getCityDefenseForceSpec,
} from "@/domain/services/city-siege-policy";
import {
  getSiegeCampEngineBonuses,
  SIEGE_ENGINE_SPECS,
  WORLD_SIEGE_COUNTDOWN_PRESETS_SEC,
  type WorldSiegeCampState,
  type WorldSiegeEngineKind,
  type WorldSiegeRallyLiveSummary,
} from "@/domain/services/npc-city-siege-camp.service";
import { soundEngine } from "../assets/sound-engine";
import { useSharedNowMs } from "../hooks/useSharedClock";

interface SiegeCampQuickOverlayProps {
  readonly camp: WorldSiegeCampState;
  readonly rallySummary: WorldSiegeRallyLiveSummary;
  readonly regionName: string;
  readonly myPlayer: PlayerEntity | null;
  readonly isPending: boolean;
  readonly freeForDev?: boolean;
  readonly onOccupyFoundation: (camp: WorldSiegeCampState) => void;
  readonly onMarchToFoundation: (camp: WorldSiegeCampState) => void;
  readonly onBuildCamp: (camp: WorldSiegeCampState) => void;
  readonly onDeclareSiege: (camp: WorldSiegeCampState, countdownSeconds: number) => void;
  readonly onCancelSiege: (camp: WorldSiegeCampState) => void;
  readonly onDelegateSquad: (camp: WorldSiegeCampState, role: "ASSAULT_MAIN" | "SIEGE_DEMOLITION") => void;
  readonly onDeploySiegeEngine?: (camp: WorldSiegeCampState, kind: WorldSiegeEngineKind) => void;
  readonly onExecuteWaveNow: (camp: WorldSiegeCampState) => void;
  readonly onOpenRelocation?: () => void;
  readonly onClose: () => void;
}

function formatPresetLabel(sec: number): string {
  if (sec < 60) return `즉시 ${sec}초`;
  return `${Math.round(sec / 60)}분`;
}

function formatCountdownMMSS(remainMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainMs / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

/**
 * MOD-07: NPC 성채 외곽 [공성 부지 중심] · [공성 대영] · [선전포고] 전용 MOD-05 다크골드 미니카드
 */
export function SiegeCampQuickOverlay({
  camp,
  rallySummary,
  regionName,
  myPlayer,
  isPending,
  freeForDev = false,
  onOccupyFoundation,
  onMarchToFoundation,
  onBuildCamp,
  onDeclareSiege,
  onCancelSiege,
  onDelegateSquad,
  onDeploySiegeEngine,
  onExecuteWaveNow,
  onOpenRelocation,
  onClose,
}: SiegeCampQuickOverlayProps) {
  const [selectedCountdownSec, setSelectedCountdownSec] = useState<number>(10);
  const hasEnRoute = rallySummary.enRouteCount > 0;
  const nowMs = useSharedNowMs(
    1000,
    camp.phase === "DECLARED_COUNTDOWN" || camp.cancelCooldownUntilMs > Date.now() || hasEnRoute
  );

  const isMine = Boolean(
    myPlayer &&
      (camp.ownerPlayerId === myPlayer.id ||
        (myPlayer.allianceId && camp.ownerAllianceId === myPlayer.allianceId))
  );
  const ironCost = freeForDev ? 0 : SIEGE_CAMP_IRON_COST;
  const remainLaunchMs = camp.launchAtMs ? Math.max(0, camp.launchAtMs - nowMs) : 0;
  const cooldownRemainSec = Math.max(0, Math.ceil((camp.cancelCooldownUntilMs - nowMs) / 1000));
  const mainCount = camp.delegatedSquads.filter((s) => s.role === "ASSAULT_MAIN").length;
  const demoCount = camp.delegatedSquads.filter((s) => s.role === "SIEGE_DEMOLITION").length;
  const defenseSpec = getCityDefenseForceSpec(camp.cityTier);
  const engineBonuses = getSiegeCampEngineBonuses(camp);
  const nightTruce = evaluateCityNightTruce(nowMs, { bypassForDev: freeForDev });
  const aliveWaves =
    camp.gateGarrisonTroops <= 0
      ? 0
      : Math.max(
          1,
          Math.min(
            defenseSpec.wallGarrisonWaveCount,
            Math.ceil(
              (camp.gateGarrisonTroops / Math.max(1, camp.gateMaxGarrisonTroops)) *
                defenseSpec.wallGarrisonWaveCount
            )
          )
        );

  const phaseTitle =
    camp.phase === "FOUNDATION_NEUTRAL"
      ? "공성 부지 중심"
      : camp.phase === "FOUNDATION_OCCUPIED"
        ? "공성 부지 (점령됨)"
        : camp.phase === "CAMP_BUILT"
          ? "공성 대영"
          : camp.phase === "DECLARED_COUNTDOWN"
            ? "선전포고 · 공성 집결 중"
            : "성채 함락 · 전출가능";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[74px] z-[30] flex flex-col items-center px-3 pb-1 md:pr-44">
      <div className="pointer-events-auto relative flex w-full max-w-lg flex-col items-center gap-2">
        {/* 상단 중앙 미니 배너 */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-[3px] border border-[#BDA06E]/75 bg-gradient-to-r from-[#1A222D]/95 via-[#253040]/98 to-[#1A222D]/95 px-3.5 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.75)]">
          <span className="text-sm font-black tracking-wide text-[#F5E6C4]">
            {phaseTitle} · {camp.cityName} {camp.gateLabel}
          </span>
          <span className="font-mono text-[11px] font-bold text-emerald-300">
            ({camp.q}, {camp.r})
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded p-0.5 text-[#C4A874] hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 중단 2컬럼: 좌측 상태 카드 + 우측 MOD-01 연동 명령 스택 */}
        <div className="grid w-full grid-cols-1 items-start gap-2 sm:grid-cols-12">
          <div className="slg-frame space-y-1.5 rounded-[3px] border border-[#BDA06E]/60 bg-[#19202B]/94 p-2.5 text-xs backdrop-blur-md sm:col-span-7">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="flex items-center gap-1.5 text-[#C7D1DC]">
                <Shield className="h-3.5 w-3.5 text-amber-300" />
                {camp.phase === "FOUNDATION_NEUTRAL" ? "부지 수비군" : `① ${camp.gateLabel} 주둔부대`}
              </span>
              <span className="font-mono font-bold text-[#FFF3D1]">
                {camp.phase === "FOUNDATION_NEUTRAL"
                  ? "100×1"
                  : `${aliveWaves}/${defenseSpec.wallGarrisonWaveCount}부대 (${camp.gateGarrisonTroops.toLocaleString()}명)`}
              </span>
            </div>

            {camp.phase !== "FOUNDATION_NEUTRAL" && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 text-sky-300">
                  🏰 ② 성방군(城防军)
                </span>
                <span className="font-mono font-bold text-sky-200">
                  {defenseSpec.wallDefenseCorpsTroops.toLocaleString()}명 (매 공성 방어)
                </span>
              </div>
            )}

            <div className="flex items-center justify-between text-[11.5px]">
              <span className="flex items-center gap-1.5 text-[#C7D1DC]">
                <Hammer className="h-3.5 w-3.5 text-amber-300" />
                성벽 내구도
              </span>
              <span className="font-mono font-bold text-[#FFF3D1]">
                {camp.gateCurrentDurability.toLocaleString()} / {camp.gateMaxDurability.toLocaleString()}
              </span>
            </div>

            {(camp.phase === "CAMP_BUILT" || camp.phase === "DECLARED_COUNTDOWN") && (
              <div
                className={`rounded-[2px] border px-2 py-1 text-[10px] font-bold ${
                  camp.gateGarrisonTroops > 0
                    ? "border-sky-400/45 bg-sky-950/55 text-sky-200"
                    : "border-amber-400/55 bg-amber-950/55 text-amber-200"
                }`}
              >
                {camp.gateGarrisonTroops > 0
                  ? `🛡️ 1단계 성벽 주둔부대(${aliveWaves}/${defenseSpec.wallGarrisonWaveCount}부대) 격파 필요 · 주력 공견대 선투입!`
                  : `🔨 2단계 주둔부대 전멸 · 성방군(${defenseSpec.wallDefenseCorpsTroops.toLocaleString()}명) 격파 가능 철거대로 성벽 파괴!`}
              </div>
            )}

            {(camp.phase === "CAMP_BUILT" || camp.phase === "DECLARED_COUNTDOWN") && (
              <div className="space-y-1 rounded-[2px] border border-amber-400/35 bg-slate-950/75 px-2 py-1.5 text-[10px]">
                <div className="flex items-center justify-between text-amber-200">
                  <span className="font-black">
                    🪨 공성 병기 ({engineBonuses.totalCount}/{engineBonuses.maxEngines}기)
                  </span>
                  <span className="font-mono text-emerald-300">
                    내구 ×{engineBonuses.wallDamageMultiplier.toFixed(2)}
                    {engineBonuses.wallDefenseCorpsReductionRatio > 0
                      ? ` · 성방군 -${Math.round(engineBonuses.wallDefenseCorpsReductionRatio * 100)}%`
                      : ""}
                  </span>
                </div>
                {isMine && onDeploySiegeEngine && engineBonuses.totalCount < engineBonuses.maxEngines && (
                  <div className="grid grid-cols-2 gap-1 pt-0.5">
                    <button
                      type="button"
                      disabled={isPending}
                      title={SIEGE_ENGINE_SPECS.CATAPULT.description}
                      onClick={() => {
                        soundEngine.playWarDrum();
                        onDeploySiegeEngine(camp, "CATAPULT");
                      }}
                      className="rounded-[2px] border border-amber-400/60 bg-amber-950/60 px-1.5 py-0.5 font-bold text-amber-100 hover:bg-amber-900/70 disabled:opacity-40"
                    >
                      🪨 투석차 ({freeForDev ? "무료" : "철 2.5k"})
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      title={SIEGE_ENGINE_SPECS.BATTERING_RAM.description}
                      onClick={() => {
                        soundEngine.playWarDrum();
                        onDeploySiegeEngine(camp, "BATTERING_RAM");
                      }}
                      className="rounded-[2px] border border-orange-400/60 bg-orange-950/60 px-1.5 py-0.5 font-bold text-orange-100 hover:bg-orange-900/70 disabled:opacity-40"
                    >
                      🪵 충차 ({freeForDev ? "무료" : "철 2.0k"})
                    </button>
                  </div>
                )}
                <div
                  className={`flex items-center justify-between border-t border-white/10 pt-1 text-[9.5px] font-bold ${
                    nightTruce.isBlocked
                      ? "text-indigo-200"
                      : nightTruce.bypassedByDev
                        ? "text-amber-300"
                        : "text-slate-400"
                  }`}
                >
                  <span>{nightTruce.badgeLabel}</span>
                  <span>투석 {engineBonuses.catapultCount} · 충차 {engineBonuses.ramCount}</span>
                </div>
              </div>
            )}

            {camp.phase === "CAMP_BUILT" && isMine && (
              <div className="space-y-1 border-t border-white/10 pt-1.5">
                <div className="flex items-center justify-between text-[10.5px] text-amber-200">
                  <span className="flex items-center gap-1 font-bold">
                    <Clock className="h-3 w-3" />
                    선전포고 예약 시간
                  </span>
                  {cooldownRemainSec > 0 && (
                    <span className="font-mono text-rose-300">쿨다운 {cooldownRemainSec}초</span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {WORLD_SIEGE_COUNTDOWN_PRESETS_SEC.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedCountdownSec(sec);
                      }}
                      className={`rounded-[2px] border py-0.5 text-[10px] font-bold transition ${
                        selectedCountdownSec === sec
                          ? "border-amber-300 bg-amber-600/45 text-amber-100"
                          : "border-slate-600/70 bg-slate-900/75 text-slate-300 hover:border-amber-400/60"
                      }`}
                    >
                      {formatPresetLabel(sec)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {camp.phase === "DECLARED_COUNTDOWN" && (
              <div className="space-y-1.5 rounded-[2px] border border-rose-400/55 bg-rose-950/55 px-2 py-1.5 text-[10.5px]">
                <div className="flex items-center justify-between font-black text-rose-100">
                  <span>⚔️ 자동 일제 출진까지</span>
                  <span className="font-mono text-xs text-amber-200">
                    {formatCountdownMMSS(remainLaunchMs)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-rose-200/95">
                  <span>주력 {mainCount} · 철거 {demoCount}</span>
                  <span className="font-mono font-bold text-emerald-300">
                    집결 완료 {rallySummary.arrivedCount} · 이동 중 {rallySummary.enRouteCount}
                  </span>
                </div>
                {rallySummary.items.length > 0 && (
                  <div className="max-h-20 space-y-0.5 overflow-y-auto border-t border-rose-400/25 pt-1 text-[10px]">
                    {rallySummary.items.map((item) => {
                      const etaMs = item.arrivesAtIso
                        ? Math.max(0, new Date(item.arrivesAtIso).getTime() - nowMs)
                        : 0;
                      const statusBadge =
                        item.status === "ARRIVED"
                          ? "✅ 집결 완료"
                          : item.status === "EN_ROUTE"
                            ? `🏃 이동 중 ${formatCountdownMMSS(etaMs)}`
                            : item.status === "ATTACKING"
                              ? "⚔️ 공성 진격 중"
                              : "⏸ 미집결";
                      const statusColor =
                        item.status === "ARRIVED"
                          ? "text-emerald-300"
                          : item.status === "EN_ROUTE"
                            ? "text-amber-200"
                            : item.status === "ATTACKING"
                              ? "text-rose-200"
                              : "text-slate-400";
                      return (
                        <div key={item.entry.squadId} className="flex items-center justify-between gap-2">
                          <span className="truncate text-[#F5E6C4]">
                            {item.entry.role === "ASSAULT_MAIN" ? "⚔️" : "🔨"} {item.entry.commanderName}
                          </span>
                          <span className={`shrink-0 font-mono font-bold ${statusColor}`}>{statusBadge}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {camp.phase === "CAPTURED" && (
              <div className="rounded-[2px] border border-amber-400/55 bg-amber-950/55 px-2 py-1 text-[10.5px] font-bold text-amber-200">
                👑 {camp.cityName} {camp.gateLabel} 함락 완료 · 연맹원 주성 전출 가능!
              </div>
            )}
          </div>

          {/* 우측 명령 스택 */}
          <div className="flex flex-col gap-2 sm:col-span-5">
            {camp.phase === "FOUNDATION_NEUTRAL" || (!isMine && camp.phase === "FOUNDATION_OCCUPIED") ? (
              <>
                <button
                  type="button"
                  disabled={isPending || !myPlayer}
                  onClick={() => {
                    soundEngine.playClick();
                    onOccupyFoundation(camp);
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-rose-400/75 bg-gradient-to-r from-[#5B211E] via-[#732A26] to-[#5B211E] px-4 py-2.5 text-sm font-black text-[#FFF1DC] shadow hover:brightness-110 disabled:opacity-45"
                >
                  <Swords className="h-4 w-4 text-rose-200" />
                  <span>부지 점령</span>
                </button>
                <button
                  type="button"
                  disabled={isPending || !myPlayer}
                  onClick={() => {
                    soundEngine.playMarchCavalry();
                    onMarchToFoundation(camp);
                  }}
                  className="flex items-center justify-center gap-2 rounded-[3px] border border-[#6E8096]/70 bg-gradient-to-r from-[#1C2532]/95 via-[#253142]/95 to-[#1B2330]/95 px-4 py-2 text-sm font-black text-[#F5EBD4] shadow hover:border-[#D4AF37]/80 disabled:opacity-45"
                >
                  <Navigation className="h-4 w-4 text-[#DFC186]" />
                  <span>행군</span>
                </button>
              </>
            ) : camp.phase === "FOUNDATION_OCCUPIED" && isMine ? (
              <button
                type="button"
                disabled={isPending || !myPlayer}
                onClick={() => {
                  soundEngine.playWarDrum();
                  onBuildCamp(camp);
                }}
                className="flex flex-col items-center justify-center gap-0.5 rounded-[3px] border border-[#F5D380]/80 bg-gradient-to-r from-[#7D5618] via-[#A97B2C] to-[#7D5618] px-4 py-3 text-sm font-black text-[#FFF7E2] shadow hover:brightness-110 disabled:opacity-45"
              >
                <span className="flex items-center gap-1.5">
                  <Hammer className="h-4 w-4" />
                  공성 대영 축성
                </span>
                <span className="font-mono text-[10px] font-bold text-amber-100/90">
                  {ironCost === 0 ? "DEV 무료 축성" : `철광 ${ironCost.toLocaleString()} 소모`}
                </span>
              </button>
            ) : camp.phase === "CAMP_BUILT" && isMine ? (
              <button
                type="button"
                disabled={isPending || !myPlayer || cooldownRemainSec > 0 || nightTruce.isBlocked}
                title={nightTruce.reason}
                onClick={() => {
                  soundEngine.playWarDrum();
                  onDeclareSiege(camp, selectedCountdownSec);
                }}
                className="flex flex-col items-center justify-center gap-0.5 rounded-[3px] border border-rose-400/85 bg-gradient-to-r from-[#7F1D1D] via-[#991B1B] to-[#7F1D1D] px-4 py-3 text-sm font-black text-[#FFF1F2] shadow hover:brightness-110 disabled:opacity-45"
              >
                <span className="flex items-center gap-1.5">
                  <Flame className="h-4 w-4 text-amber-300" />
                  선전포고
                </span>
                <span className="font-mono text-[10px] font-bold text-rose-200">
                  {formatPresetLabel(selectedCountdownSec)} 후 자동 일제 출진
                </span>
              </button>
            ) : camp.phase === "DECLARED_COUNTDOWN" ? (
              <>
                <button
                  type="button"
                  disabled={isPending || !myPlayer}
                  onClick={() => {
                    soundEngine.playClick();
                    onDelegateSquad(camp, "ASSAULT_MAIN");
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-[3px] border border-rose-400/75 bg-gradient-to-r from-[#5B211E] via-[#732A26] to-[#5B211E] px-3 py-2 text-xs font-black text-[#FFF1DC] hover:brightness-110 disabled:opacity-45"
                >
                  <Swords className="h-3.5 w-3.5" />
                  <span>주력 공견대 위탁</span>
                </button>
                <button
                  type="button"
                  disabled={isPending || !myPlayer}
                  onClick={() => {
                    soundEngine.playClick();
                    onDelegateSquad(camp, "SIEGE_DEMOLITION");
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-[3px] border border-amber-400/75 bg-gradient-to-r from-[#4A3718] via-[#684E21] to-[#4A3718] px-3 py-2 text-xs font-black text-[#FFF3D1] hover:brightness-110 disabled:opacity-45"
                >
                  <Hammer className="h-3.5 w-3.5" />
                  <span>공성 철거대 위탁</span>
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={isPending || rallySummary.arrivedCount === 0}
                    title={rallySummary.arrivedCount === 0 ? "집결 완료된 부대가 도착하면 즉시 개시할 수 있습니다" : "집결 완료 부대 일제 공성 출진"}
                    onClick={() => {
                      soundEngine.playWarDrum();
                      onExecuteWaveNow(camp);
                    }}
                    className="flex items-center justify-center gap-1 rounded-[2px] border border-emerald-400/70 bg-emerald-950/75 px-2 py-1 text-[10.5px] font-black text-emerald-200 hover:bg-emerald-900/80 disabled:opacity-40"
                  >
                    <Zap className="h-3 w-3" />
                    즉시 개시 ({rallySummary.arrivedCount})
                  </button>
                  <button
                    type="button"
                    disabled={isPending || !isMine}
                    onClick={() => {
                      soundEngine.playClick();
                      onCancelSiege(camp);
                    }}
                    className="rounded-[2px] border border-slate-500/70 bg-slate-900/80 px-2 py-1 text-[10.5px] font-bold text-slate-300 hover:border-rose-400/70 hover:text-rose-200 disabled:opacity-40"
                  >
                    선포 취소
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                disabled={!onOpenRelocation}
                onClick={() => {
                  soundEngine.playClick();
                  onOpenRelocation?.();
                }}
                className="flex items-center justify-center gap-2 rounded-[3px] border border-[#F5D380]/80 bg-gradient-to-r from-[#7D5618] via-[#A97B2C] to-[#7D5618] px-4 py-2.5 text-sm font-black text-[#FFF7E2] shadow hover:brightness-110 disabled:opacity-45"
              >
                <Crown className="h-4 w-4 text-amber-200" />
                <span>주성 전출</span>
              </button>
            )}
          </div>
        </div>

        <div className="rounded-full border border-white/15 bg-black/70 px-3 py-0.5 text-[10.5px] font-semibold text-[#E8DEC5]">
          {regionName}
        </div>
      </div>
    </div>
  );
}
