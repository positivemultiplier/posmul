"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Gauge, Gem, Settings, Shield, ShieldCheck, Wrench } from "lucide-react";
import type {
  PlayerEntity,
  PlayerGeneralEntity,
  SeasonConfig,
} from "@/domain/entities/game-models";
import { computeSyncedResources } from "@/domain/services/resource-sync.service";
import {
  computeDisplay72hElapsedSeconds,
  getSeasonPhaseInfo,
} from "@/domain/services/season-clock.service";
import {
  getSeasonFactionSpec,
  getSeasonRoleSpec,
  type SeasonLoungeSelection,
} from "@/domain/services/season-macro-policy";
import { getPeaceShieldRemainingSeconds } from "@/domain/services/slg-mega-systems";
import { isNightShieldActive } from "@/domain/services/territory-policy";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";

interface TopResourceBarProps {
  readonly season: SeasonConfig;
  readonly player: PlayerEntity | null;
  readonly myGenerals?: ReadonlyArray<PlayerGeneralEntity>;
  readonly ownedTileCount: number;
  readonly roadCount?: number;
  readonly loungeSelection?: SeasonLoungeSelection | null;
  readonly seasonPreviewElapsedSec?: number | null;
  readonly resourceDelta?: {
    readonly food: number;
    readonly wood: number;
    readonly iron: number;
    readonly stone: number;
  };
  readonly onOpenSeasonModal?: (tab?: "SCHEDULE" | "FINALE") => void;
  readonly onOpenSubscriptionCosmetics?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenAuth: () => void;
  readonly onOpenDevLab?: () => void;
  readonly onFocusHome?: () => void;
}

function formatCompactNum(n: number): string {
  if (n >= 100_000) return `${(n / 10_000).toFixed(1)}만`;
  return n.toLocaleString();
}

/**
 * 삼국지: 천하결전 기준 상단 자원바 (A-1 좌상단 / A-2 중앙 / A-3 우상단 · 모바일 가로 대응)
 * - 좌상단: 무장 초상 + 번영 수치 · 영지 N/M · 도로 N/M
 * - 중앙: 자원 4종(목재/철광/석재/식량) 보유량 + 시간당 생산량(+N)
 * - 우상단: 옥벽 · 금화 · 시즌 72h 카운트다운 · 배속 표시
 */
export function TopResourceBar({
  season,
  player,
  myGenerals = [],
  ownedTileCount,
  roadCount = 0,
  loungeSelection = null,
  seasonPreviewElapsedSec = null,
  resourceDelta,
  onOpenSeasonModal,
  onOpenSubscriptionCosmetics,
  onOpenSettings,
  onOpenAuth,
  onOpenDevLab,
  onFocusHome,
}: TopResourceBarProps) {
  const [nowMs, setNowMs] = useState<number>(() =>
    player?.lastSyncedAt
      ? Date.parse(player.lastSyncedAt)
      : season.speedChangedAt
        ? Date.parse(season.speedChangedAt)
        : 0
  );

  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // C-8 · C-9 · C-10 단일 출처: 상단바 표시 시간당 생산량과 실제 증가 속도를 동일한 season.speedMultiplier로 일치!
  const effectiveResourceSpeed = Math.max(1, season.speedMultiplier ?? 1);
  const rawLiveRes = player ? computeSyncedResources(player, effectiveResourceSpeed, nowMs) : null;
  const liveRes = rawLiveRes
    ? {
        wood: Math.max(0, rawLiveRes.wood + (resourceDelta?.wood ?? 0)),
        iron: Math.max(0, rawLiveRes.iron + (resourceDelta?.iron ?? 0)),
        stone: Math.max(0, rawLiveRes.stone + (resourceDelta?.stone ?? 0)),
        food: Math.max(0, rawLiveRes.food + (resourceDelta?.food ?? 0)),
        gold: rawLiveRes.gold,
      }
    : null;
  const storageCap = player?.storageCap ?? 50000;
  const cappedResourceNames =
    liveRes && player
      ? [
          liveRes.wood >= storageCap ? "목재" : null,
          liveRes.iron >= storageCap ? "철광" : null,
          liveRes.stone >= storageCap ? "석재" : null,
          liveRes.food >= storageCap ? "식량" : null,
        ].filter((x): x is string => Boolean(x))
      : [];

  const nightActive = isNightShieldActive(season, new Date(nowMs));
  const shieldSec = getPeaceShieldRemainingSeconds(player?.peaceShieldUntil, nowMs);
  const currentGameSec = computeDisplay72hElapsedSeconds({
    clock: {
      accumulatedGameSeconds: season.accumulatedGameSeconds ?? 0,
      speedMultiplier: season.speedMultiplier,
      speedChangedAtMs: season.speedChangedAt ? Date.parse(season.speedChangedAt) : nowMs,
    },
    nowMs,
    previewOverrideSeconds: seasonPreviewElapsedSec,
    wrapCycleIfExceeded: true,
  });
  const phaseInfo = getSeasonPhaseInfo(currentGameSec);
  const activeFaction = loungeSelection ? getSeasonFactionSpec(loungeSelection.factionId) : null;
  const activeRole = loungeSelection ? getSeasonRoleSpec(loungeSelection.roleId) : null;

  // 대표 무장 초상 & 번영 수치 산출 (건물 레벨 합 × 120 + 영지 × 45 + 도로 × 30)
  const leadGeneral = myGenerals[0]?.general ?? null;
  const leadPortraitUrl = leadGeneral ? resolveGeneralPortraitUrl(leadGeneral) : null;
  const buildingSum = player
    ? Object.values(player.buildings).reduce((acc, lv) => acc + (Number(lv) || 0), 0)
    : 0;
  const prosperityScore = player ? buildingSum * 120 + ownedTileCount * 45 + roadCount * 30 : 0;
  const maxRoads = player?.maxRoads ?? 31;
  const maxTiles = player?.fameMaxTiles ?? 65;

  const isAccelerated = season.speedMultiplier >= 5;
  const speedTopBarClass =
    season.speedMultiplier >= 30
      ? "border-t-2 border-t-amber-400"
      : season.speedMultiplier >= 10
        ? "border-t-2 border-t-emerald-400"
        : season.speedMultiplier >= 5
          ? "border-t-2 border-t-sky-400"
          : "";

  return (
    <header
      className={`pointer-events-auto flex flex-wrap items-center justify-between gap-1.5 border-b border-[#BDA06E]/40 bg-[#0D131C]/94 px-2 py-1.5 backdrop-blur-md lg:flex-nowrap lg:px-3 ${speedTopBarClass}`}
    >
      {/* A-1. 좌상단: 무장 초상 + 번영 수치 + 영지 N/M + 도로 N/M */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onFocusHome?.();
          }}
          title={player ? `${player.nickname} · 클릭 시 본성으로 이동` : "군주 본성"}
          className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 border-[#E8C56E] bg-[#19222E] shadow-[0_0_12px_rgba(232,197,110,0.35)] transition hover:scale-105"
        >
          {leadPortraitUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={leadPortraitUrl}
              alt={leadGeneral?.name ?? "대표 무장"}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center font-serif text-xs font-black text-[#FEF08A]">
              군
            </span>
          )}
          {activeFaction && (
            <span
              className="absolute bottom-0 right-0 rounded-tl bg-black/85 px-1 text-[8px] font-black"
              style={{ color: activeFaction.colorHex }}
            >
              {activeFaction.shortName}
            </span>
          )}
        </button>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-[11.5px] font-black text-[#FEF08A]">
              {player ? player.nickname : "관전 모드"}
            </span>
            <span className="rounded border border-amber-400/45 bg-amber-950/60 px-1.5 py-px font-mono text-[10px] font-black text-amber-200">
              번영 {prosperityScore.toLocaleString()}
            </span>
            {activeRole && (
              <span className="hidden rounded border border-emerald-400/45 bg-emerald-950/60 px-1.5 py-px text-[9.5px] font-bold text-emerald-200 xl:inline">
                {activeRole.name}
                {activeRole.f2pBoosted ? " ×1.5" : ""}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-[#C8D4E0]">
            <span>
              영지 <strong className="text-white">{ownedTileCount}/{maxTiles}</strong>
            </span>
            <span className="text-slate-600">|</span>
            <span>
              도로 <strong className="text-amber-300">{roadCount}/{maxRoads}</strong>
            </span>
            {nightActive && (
              <span className="rounded bg-indigo-500/25 px-1 text-[9px] font-bold text-indigo-200">
                야간
              </span>
            )}
            {shieldSec > 0 && (
              <span className="hidden items-center gap-0.5 text-[9.5px] text-sky-300 sm:inline-flex">
                <ShieldCheck className="h-3 w-3" />
                {Math.floor(shieldSec / 3600)}h
              </span>
            )}
          </div>
        </div>
      </div>

      {/* A-2. 중앙: 자원 4종(목재 / 철광 / 석재 / 식량) 보유량 + 실제 시간당 생산량 + 창고 상한 & 상한 도달 경고 */}
      {liveRes && player ? (
        <div className="flex flex-wrap items-center justify-center gap-1 text-[10.5px]">
          <ResourceRateChip
            iconSrc="/assets/ui/resources/res-wood.svg"
            label="목재"
            value={liveRes.wood}
            cap={storageCap}
            rate={Math.round((player.hourlyRates.wood ?? 0) * effectiveResourceSpeed)}
          />
          <ResourceRateChip
            iconSrc="/assets/ui/resources/res-iron.svg"
            label="철광"
            value={liveRes.iron}
            cap={storageCap}
            rate={Math.round((player.hourlyRates.iron ?? 0) * effectiveResourceSpeed)}
          />
          <ResourceRateChip
            iconSrc="/assets/ui/resources/res-stone.svg"
            label="석재"
            value={liveRes.stone}
            cap={storageCap}
            rate={Math.round((player.hourlyRates.stone ?? 0) * effectiveResourceSpeed)}
          />
          <ResourceRateChip
            iconSrc="/assets/ui/resources/res-food.svg"
            label="식량"
            value={liveRes.food}
            cap={storageCap}
            rate={Math.round((player.hourlyRates.food ?? 0) * effectiveResourceSpeed)}
          />
          <span
            title={`자원별 보관 상한 ${storageCap.toLocaleString()} (상한 도달/초과 시 기존 초과분은 보존하되 추가 생산 중단 · 보상 초과분 손실)`}
            className={`hidden rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold xl:inline ${
              cappedResourceNames.length > 0
                ? "border-rose-400/70 bg-rose-950/80 text-rose-200 animate-pulse"
                : "border-slate-600/70 bg-slate-900/80 text-slate-300"
            }`}
          >
            {cappedResourceNames.length > 0
              ? `⚠️ ${cappedResourceNames.join("·")} 상한(${formatCompactNum(storageCap)}) 생산 중단`
              : `상한 ${formatCompactNum(storageCap)}`}
          </span>
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpenAuth}
          className="flex items-center gap-1.5 rounded border border-[#E8C56E]/60 bg-[#2C2416] px-3 py-1 text-xs font-bold text-[#FEF08A] hover:bg-[#3A2F1C]"
        >
          <Shield className="h-3.5 w-3.5" />
          군주 참전하기
        </button>
      )}

      {/* A-3. 우상단: 옥벽 · 금화 · 시즌 카운트다운 · 배속 표시 */}
      <div className="flex items-center gap-1 text-[10.5px]">
        {/* 옥벽 (클릭 시 구독·치장 미리보기 모달) */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenSubscriptionCosmetics?.();
          }}
          title="옥벽 (치장·구독 미리보기 · 결제 미연동)"
          className="flex h-7 items-center gap-1 rounded border border-emerald-400/40 bg-[#121D24] px-1.5 font-mono font-bold text-emerald-200 transition hover:border-emerald-300"
        >
          <Gem className="h-3 w-3 text-emerald-300" />
          <span className="hidden xl:inline text-[9.5px] text-emerald-300/80">옥벽</span>
          <span>0</span>
        </button>

        {/* 금화 */}
        <div
          title="금화 (영구 보유)"
          className="flex h-7 items-center gap-1 rounded border border-amber-400/40 bg-[#1B1912] px-1.5 font-mono font-bold text-[#FEF08A]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/ui/resources/res-gold.svg" alt="금화" className="h-3.5 w-3.5" />
          <span suppressHydrationWarning>{formatCompactNum(liveRes?.gold ?? 0)}</span>
        </div>

        {/* 72시간 3일천하 카운트다운 (클릭 시 일정 모달) */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenSeasonModal?.(phaseInfo.isSeasonEnded ? "FINALE" : "SCHEDULE");
          }}
          title="72시간 3일천하 일정(Day 1/2/3) · 기부 확정 · 다음 시즌 사전 등록"
          className="inline-flex h-7 items-center gap-1 rounded border border-amber-400/55 bg-amber-950/60 px-2 font-mono text-[10px] font-black text-[#FEF08A] transition hover:border-amber-300 hover:bg-amber-900/75"
        >
          <CalendarClock className="h-3 w-3 text-amber-300" />
          <span suppressHydrationWarning>
            {phaseInfo.isSeasonEnded
              ? "종료 00:00:00"
              : `Day ${phaseInfo.virtualDay} · ${phaseInfo.countdownLabel}`}
          </span>
        </button>

        {/* 배속 표시 (C-9: 생산·행군·타이머 공통 배속 명시) */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            if (season.isTestSandbox !== false && onOpenDevLab) {
              onOpenDevLab();
            }
          }}
          title={`현재 ${Math.round(season.speedMultiplier)}x 배속 적용 (생산·행군·타이머 공통 · 클릭 시 테스트실)`}
          className={`flex h-7 items-center gap-0.5 rounded border px-1.5 font-mono text-[10px] font-black transition ${
            isAccelerated
              ? "border-emerald-400/70 bg-emerald-950/75 text-emerald-200"
              : "border-slate-600/70 bg-slate-900/85 text-slate-200 hover:border-amber-300"
          }`}
        >
          <Gauge className="h-3 w-3 text-amber-300" />
          <span>{Math.round(season.speedMultiplier)}x</span>
        </button>

        {onOpenSettings && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenSettings();
            }}
            title="환경 설정"
            className="flex h-7 w-7 items-center justify-center rounded border border-slate-600/70 bg-[#151D27] text-slate-300 hover:border-[#DFC186] hover:text-white"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        )}

        {season.isTestSandbox !== false && onOpenDevLab && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenDevLab();
            }}
            title="DEV 통합 테스트실"
            className="flex h-7 items-center gap-0.5 rounded border border-slate-500/70 bg-slate-900/90 px-1.5 font-mono text-[9.5px] font-black text-amber-300 hover:border-amber-300"
          >
            <Wrench className="h-3 w-3" />
            <span className="hidden sm:inline">DEV</span>
          </button>
        )}
      </div>
    </header>
  );
}

function ResourceRateChip({
  iconSrc,
  label,
  value,
  cap,
  rate,
}: {
  readonly iconSrc: string;
  readonly label: string;
  readonly value: number;
  readonly cap: number;
  readonly rate: number;
}) {
  const isCapped = value >= cap;
  return (
    <div
      title={
        isCapped
          ? `${label} 상한 도달(${value.toLocaleString()}/${cap.toLocaleString()}) · 초과 생산 및 보상이 버려집니다. 창고를 증축하세요.`
          : `${label} 보유 ${value.toLocaleString()} / 상한 ${cap.toLocaleString()} · 실제 생산 +${rate.toLocaleString()}/h`
      }
      className={`flex items-center gap-1 rounded border px-1.5 py-0.5 shadow-inner ${
        isCapped
          ? "border-rose-400/80 bg-rose-950/60"
          : "border-[#BDA06E]/35 bg-[#141B24]/92"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={iconSrc} alt={label} className="h-3.5 w-3.5 shrink-0 rounded-[2px]" />
      <div className="leading-tight">
        <p
          className={`font-mono text-[10.5px] font-bold ${isCapped ? "text-rose-200" : "text-[#F5EFE0]"}`}
          suppressHydrationWarning
        >
          {formatCompactNum(value)}
        </p>
        <p className="font-mono text-[8.5px] font-semibold text-emerald-300" suppressHydrationWarning>
          {isCapped ? "상한 중단" : `+${formatCompactNum(rate)}/h`}
        </p>
      </div>
    </div>
  );
}
