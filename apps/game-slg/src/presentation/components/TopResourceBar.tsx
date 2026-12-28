"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Gauge, Gem, LogIn, Music, RotateCcw, Settings, Shield, ShieldCheck, UserCheck, Users, Volume2, VolumeX, Wrench } from "lucide-react";
import type {
  PlayerEntity,
  PlayerGeneralEntity,
  SeasonConfig,
} from "@/domain/entities/game-models";
import { computeSyncedResources } from "@/domain/services/resource-sync.service";
import { resolveStorageCapBreakdown } from "@/domain/services/castle-buildings-policy";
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
import {
  parseReadabilityMode,
  READABILITY_STORAGE_KEY,
  toggleReadabilityMode,
  type ReadabilityMode,
} from "@/domain/services/cheongyeol-endgame-polish";
import { W2_ENGAGEMENT_TIMELINE } from "@/domain/services/cheongyeol-advanced-troops";
import { CAFE_CONVENIENCE_RULES } from "@/domain/services/cheongyeol-cafe-decks";
import { evaluateTwoStageNightPhase } from "@/domain/services/cheongyeol-combat-glossary";
import { BGM_TRACK_META } from "@/domain/services/bgm-context-policy";
import {
  resolveEffectiveServerSpeedMultiplier,
  resolveRuntimeModeBadge,
  SERVER_DEV_SPEED_PRESETS,
  type ServerDevSpeedPreset,
} from "@/domain/services/runtime-mode-policy";
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine, type BgmTrackMode } from "../assets/sound-engine";
import { useSharedNowMs } from "../hooks/useSharedClock";
import { CombatGlossaryDrawer, type CombatGlossaryTabId } from "./CombatGlossaryDrawer";

interface TopResourceBarProps {
  readonly season: SeasonConfig;
  readonly player: PlayerEntity | null;
  readonly myGenerals?: ReadonlyArray<PlayerGeneralEntity>;
  readonly ownedTileCount: number;
  readonly roadCount?: number;
  readonly loungeSelection?: SeasonLoungeSelection | null;
  readonly seasonPreviewElapsedSec?: number | null;
  readonly isGuestPreview?: boolean;
  readonly isAuthenticated?: boolean;
  readonly actorEmail?: string | null;
  readonly onlineUserCount?: number;
  readonly activeRoomCode?: string | null;
  readonly onChangeGuestSpeed?: (spd: 1 | 3 | 5 | 30) => void;
  readonly onChangeServerSpeed?: (spd: ServerDevSpeedPreset) => void;
  readonly onQuickDevServerEnter?: () => void;
  readonly isQuickDevEntering?: boolean;
  readonly onOpenMultiplayerRoom?: () => void;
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
  readonly onOpenResetGuest?: () => void;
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
  isGuestPreview = false,
  isAuthenticated = false,
  actorEmail = null,
  onlineUserCount = 0,
  activeRoomCode = null,
  onChangeGuestSpeed,
  onChangeServerSpeed,
  onQuickDevServerEnter,
  isQuickDevEntering = false,
  onOpenMultiplayerRoom,
  resourceDelta,
  onOpenSeasonModal,
  onOpenSubscriptionCosmetics,
  onOpenSettings,
  onOpenAuth,
  onOpenDevLab,
  onOpenResetGuest,
  onFocusHome,
}: TopResourceBarProps) {
  const nowMs = useSharedNowMs(1000);
  const [audioMuted, setAudioMuted] = useState<boolean>(false);
  const [bgmMode, setBgmMode] = useState<BgmTrackMode>("OFF");
  const [autoBgm, setAutoBgm] = useState<boolean>(true);
  const [readabilityMode, setReadabilityMode] = useState<ReadabilityMode>("standard");
  const [showConvenienceGuide, setShowConvenienceGuide] = useState<boolean>(false);
  const [glossaryTab, setGlossaryTab] = useState<CombatGlossaryTabId | null>(null);

  useEffect(() => {
    const syncAudio = () => {
      setAudioMuted(soundEngine.isMuted());
      setBgmMode(soundEngine.getBgmMode());
      setAutoBgm(soundEngine.isAutoSceneBgmEnabled());
    };
    syncAudio();
    const unsubscribe = soundEngine.subscribe(syncAudio);
    try {
      const saved = parseReadabilityMode(window.localStorage.getItem(READABILITY_STORAGE_KEY));
      setReadabilityMode(saved);
      document.documentElement.dataset.slgReadability = saved;
    } catch {
      // ignore storage errors
    }
    return unsubscribe;
  }, []);

  const handleToggleReadability = () => {
    soundEngine.playClick();
    const next = toggleReadabilityMode(readabilityMode);
    setReadabilityMode(next);
    document.documentElement.dataset.slgReadability = next;
    try {
      window.localStorage.setItem(READABILITY_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  // 실서버 단일 엔진 SSOT:
  // - 정식 시즌(isTestSandbox=false)은 공정성 1× 고정, 실서버 DEV 샌드박스는 설정 배속(1/5/10/30×) 반영
  // - 자원 상한은 창고 레벨 단일 공식(기본 3만 + 창고Lv×1만)으로 통일해 분해 표시!
  const effectiveResourceSpeed = isGuestPreview
    ? Math.max(1, season.speedMultiplier ?? 1)
    : resolveEffectiveServerSpeedMultiplier(season);
  const runtimeModeBadge = resolveRuntimeModeBadge({
    isGuestPreview,
    isAuthenticated,
    isTestSandbox: season.isTestSandbox,
    speedMultiplier: season.speedMultiplier,
  });
  const storageBreakdown = resolveStorageCapBreakdown(player?.buildings?.warehouse ?? 2);
  const storageCap = Math.max(storageBreakdown.totalCap, player?.storageCap ?? 0);
  const normalizedPlayerForSync = player
    ? { ...player, storageCap }
    : null;
  const rawLiveRes = normalizedPlayerForSync
    ? computeSyncedResources(normalizedPlayerForSync, effectiveResourceSpeed, nowMs)
    : null;
  const liveRes = rawLiveRes
    ? {
        wood: Math.max(0, Math.min(storageCap, Math.round(rawLiveRes.wood + (resourceDelta?.wood ?? 0)))),
        iron: Math.max(0, Math.min(storageCap, Math.round(rawLiveRes.iron + (resourceDelta?.iron ?? 0)))),
        stone: Math.max(0, Math.min(storageCap, Math.round(rawLiveRes.stone + (resourceDelta?.stone ?? 0)))),
        food: Math.max(0, Math.min(storageCap, Math.round(rawLiveRes.food + (resourceDelta?.food ?? 0)))),
        gold: rawLiveRes.gold,
      }
    : null;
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
  const kstHour = (new Date(nowMs).getUTCHours() + 9) % 24;
  const twoStageNight = evaluateTwoStageNightPhase(kstHour);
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

  const speedTopBarClass =
    season.speedMultiplier >= 30
      ? "border-t-2 border-t-amber-400"
      : season.speedMultiplier >= 10
        ? "border-t-2 border-t-emerald-400"
        : season.speedMultiplier >= 5
          ? "border-t-2 border-t-sky-400"
          : "";

  return (
    <>
    <header
      className={`pointer-events-auto relative z-[60] flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/40 bg-[#0D131C]/94 px-2 py-1.5 backdrop-blur-md lg:flex-nowrap lg:px-3 ${speedTopBarClass}`}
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
            <span className="truncate text-[12.5px] font-black tracking-tight text-[#FFF3B0]">
              {player ? player.nickname : "관전 모드"}
            </span>
            <span
              title={runtimeModeBadge.tooltip}
              className={`rounded border px-1.5 py-px text-[9.5px] font-black tracking-tight ${
                runtimeModeBadge.tone === "emerald"
                  ? "border-emerald-400/70 bg-emerald-950/85 text-emerald-200"
                  : runtimeModeBadge.tone === "sky"
                    ? "border-sky-400/70 bg-sky-950/85 text-sky-200"
                    : "border-amber-400/70 bg-amber-950/85 text-amber-200"
              }`}
            >
              {runtimeModeBadge.label}
            </span>
            <span className="rounded border border-amber-400/55 bg-amber-950/70 px-1.5 py-px font-mono text-[10.5px] font-black text-amber-100">
              번영 {prosperityScore.toLocaleString()}
            </span>
            {activeRole && (
              <span className="hidden rounded border border-emerald-400/55 bg-emerald-950/70 px-1.5 py-px text-[10px] font-bold text-emerald-200 xl:inline">
                {activeRole.name}
                {activeRole.f2pBoosted ? " ×1.5" : ""}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-nowrap items-center gap-1.5 whitespace-nowrap font-mono text-[11px] text-[#DCE6F2]">
            <span className="shrink-0 whitespace-nowrap">
              영지 <strong className="text-white">{ownedTileCount}/{maxTiles}</strong>
            </span>
            <span className="shrink-0 text-slate-500">|</span>
            <span className="shrink-0 whitespace-nowrap">
              도로 <strong className="text-amber-200">{roadCount}/{maxRoads}</strong>
            </span>
            {nightActive && (
              <span className="shrink-0 whitespace-nowrap rounded bg-indigo-500/25 px-1 text-[9px] font-bold text-indigo-200">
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
        <div className="flex flex-wrap items-center justify-center gap-1 text-[10.5px] lg:flex-nowrap">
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
            title={
              cappedResourceNames.length > 0
                ? `상한 도달 자원: ${cappedResourceNames.join(", ")} · 현재 상한 ${storageCap.toLocaleString()} (${
                    storageCap > storageBreakdown.totalCap
                      ? `초기 보장 상한 · 창고 Lv.${storageBreakdown.warehouseLevel} 증축 시 확장`
                      : storageBreakdown.formulaLabel
                  } · 초과 생산 중단)`
                : `자원 보관 상한: ${storageCap.toLocaleString()} (${
                    storageCap > storageBreakdown.totalCap
                      ? `초기 보장 상한 · 창고 Lv.${storageBreakdown.warehouseLevel} 증축 시 확장`
                      : storageBreakdown.formulaLabel
                  } · 상한 도달 시 기존 초과분 보존 · 추가 생산 중단)`
            }
            className={`hidden shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold xl:inline-flex xl:items-center ${
              cappedResourceNames.length > 0
                ? "border-rose-400/70 bg-rose-950/80 text-rose-200 animate-pulse"
                : "border-slate-600/70 bg-slate-900/80 text-slate-300"
            }`}
          >
            {cappedResourceNames.length > 0
              ? cappedResourceNames.length === 1
                ? `⚠️ ${cappedResourceNames[0]} 상한`
                : `⚠️ 상한 ${cappedResourceNames.length}종`
              : `📦 ${formatCompactNum(storageCap)}`}
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          {!isGuestPreview && season.isTestSandbox !== false && onQuickDevServerEnter && (
            <button
              type="button"
              disabled={isQuickDevEntering}
              onClick={() => {
                soundEngine.playClick();
                onQuickDevServerEnter();
              }}
              title="로그인 절차 없이 1클릭으로 실서버 DEV 테스트 시즌(배속 지원)에 즉시 참전합니다."
              className="flex items-center gap-1.5 rounded border border-emerald-400/80 bg-gradient-to-b from-emerald-800 to-emerald-950 px-3 py-1 text-xs font-black text-emerald-100 shadow hover:brightness-110 disabled:opacity-50"
            >
              <Gauge className="h-3.5 w-3.5 text-emerald-300" />
              {isQuickDevEntering ? "실서버 DEV 입장 중..." : "⚡ 1클릭 실서버 DEV 입장"}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex items-center gap-1.5 rounded border border-[#E8C56E]/60 bg-[#2C2416] px-3 py-1 text-xs font-bold text-[#FEF08A] hover:bg-[#3A2F1C]"
          >
            <Shield className="h-3.5 w-3.5" />
            군주 참전하기
          </button>
        </div>
      )}

      {/* A-3. 우상단: 옥벽 · 금화 · 시즌 카운트다운 · 계정/멀티 (《삼국지: 천하결전》 미니멀 아이콘 우선) */}
      <div className="flex shrink-0 flex-nowrap items-center gap-1 text-[10.5px]">
        {/* 옥벽 (클릭 시 구독·치장 미리보기 모달) */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenSubscriptionCosmetics?.();
          }}
          title="옥벽 (치장·구독 미리보기 · 결제 미연동)"
          className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded border border-emerald-400/40 bg-[#121D24] px-2 font-mono font-bold text-emerald-200 transition hover:border-emerald-300"
        >
          <Gem className="h-3 w-3 shrink-0 text-emerald-300" />
          <span>0</span>
        </button>

        {/* 금화 */}
        <div
          title="금화 (영구 보유)"
          className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded border border-amber-400/40 bg-[#1B1912] px-2 font-mono font-bold text-[#FEF08A]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/ui/resources/res-gold.svg" alt="금화" className="h-3.5 w-3.5 shrink-0" />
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
          className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded border border-amber-400/55 bg-amber-950/60 px-2 font-mono text-[10px] font-black text-[#FEF08A] transition hover:border-amber-300 hover:bg-amber-900/75"
        >
          <CalendarClock className="h-3 w-3 shrink-0 text-amber-300" />
          <span suppressHydrationWarning>
            {phaseInfo.isSeasonEnded ? "종료" : `D${phaseInfo.virtualDay} ${phaseInfo.countdownLabel}`}
          </span>
        </button>

        {/* 실서버 DEV 테스트 배속 토글 (정식 LIVE 시즌 isTestSandbox=false에서는 자동 숨김) */}
        {!isGuestPreview && season.isTestSandbox !== false && onChangeServerSpeed && (
          <div
            title="실서버 DEV 테스트 샌드박스 배속 (행군·명령 대기열·자원 생산에 실제 서버 배속 적용 · 정식 LIVE 시즌은 1× 고정)"
            className="flex h-7 shrink-0 items-center gap-0.5 whitespace-nowrap rounded border border-emerald-400/55 bg-emerald-950/85 px-1 font-mono text-[10px]"
          >
            <Gauge className="mr-0.5 h-3 w-3 text-emerald-300" />
            {SERVER_DEV_SPEED_PRESETS.map((spd) => {
              const active = Math.round(effectiveResourceSpeed) === spd;
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onChangeServerSpeed(spd);
                  }}
                  className={`rounded px-1.5 py-0.5 font-black transition ${
                    active
                      ? "bg-emerald-400 text-ink-950"
                      : "text-emerald-100/80 hover:bg-emerald-900 hover:text-white"
                  }`}
                >
                  {spd}x
                </button>
              );
            })}
          </div>
        )}

        {/* 게스트 DEMO 체험 배속 (동결된 로컬 체험 폴백 전용) */}
        {isGuestPreview && onChangeGuestSpeed && (
          <div
            title="로컬 게스트 체험 배속 (신규 기능 동결 폴백)"
            className="flex h-7 shrink-0 items-center gap-0.5 whitespace-nowrap rounded border border-amber-400/45 bg-slate-950/90 px-1 font-mono text-[10px]"
          >
            <Gauge className="mr-0.5 h-3 w-3 text-amber-300" />
            {([1, 3, 5, 30] as const).map((spd) => {
              const active = Math.round(effectiveResourceSpeed) === spd;
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onChangeGuestSpeed(spd);
                  }}
                  className={`rounded px-1.5 py-0.5 font-black transition ${
                    active
                      ? "bg-amber-400 text-ink-950"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  {spd}x
                </button>
              );
            })}
          </div>
        )}

        {/* 계정 버튼 (로그인 시 좌측 닉네임과 중복 제거 → 아이콘 컴팩트) */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenAuth();
          }}
          title={
            isAuthenticated && !isGuestPreview
              ? `로그인 계정: ${player?.nickname ?? actorEmail?.trim() ?? "군주"} · 클릭하여 계정 정보·로그아웃`
              : "입장 전 · 클릭하여 빠른 참전 또는 PosMul 계정으로 입장"
          }
          className={`flex h-7 items-center gap-1 rounded border px-2 text-[10px] font-black transition ${
            isAuthenticated && !isGuestPreview
              ? "border-emerald-400/65 bg-emerald-950/75 text-emerald-200 hover:bg-emerald-900/80"
              : "border-sky-400/75 bg-sky-950/80 text-sky-100 hover:bg-sky-900/85"
          }`}
        >
          {isAuthenticated && !isGuestPreview ? (
            <UserCheck className="h-3.5 w-3.5 text-emerald-300" />
          ) : (
            <>
              <LogIn className="h-3 w-3 text-sky-300" />
              <span>로그인</span>
            </>
          )}
        </button>

        {onOpenMultiplayerRoom && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenMultiplayerRoom();
            }}
            title={`비공개 멀티방 · 현재 접속 ${onlineUserCount}명`}
            className="flex h-7 items-center gap-1 rounded border border-indigo-400/60 bg-indigo-950/70 px-1.5 font-mono text-[10px] font-black text-indigo-100 hover:border-indigo-300 hover:bg-indigo-900/75"
          >
            <Users className="h-3 w-3 text-indigo-300" />
            <span>{activeRoomCode ? activeRoomCode : onlineUserCount}</span>
          </button>
        )}

        {/* Sprint 42: 공식 카페 #1352/#5276 초보자 48h 보호 & 감부 편의 혜택 팝오버 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowConvenienceGuide((v) => !v);
            }}
            title="초보자 48시간 감부 보호 · 야간 공성 불가 · 핵심 편의 규칙 보기"
            aria-label="초보자 48시간 감부 혜택 보기"
            className={`flex h-7 items-center gap-0.5 rounded border px-1.5 text-[10.5px] font-black transition ${
              showConvenienceGuide
                ? "border-emerald-300 bg-emerald-500/25 text-emerald-100"
                : "border-emerald-500/55 bg-emerald-950/65 text-emerald-200 hover:border-emerald-300"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            <span className="hidden sm:inline">
              {twoStageNight.stage === "NIGHT_STAGE_2"
                ? "심야"
                : twoStageNight.stage === "NIGHT_STAGE_1"
                  ? "야간"
                  : "48h"}
            </span>
          </button>
          {showConvenienceGuide && (
            <div className="slg-frame fixed right-3 top-14 z-[120] max-h-[420px] w-[310px] space-y-2 overflow-y-auto rounded-[4px] border border-emerald-400/60 bg-[#0E1520]/98 p-3 text-left shadow-[0_14px_36px_rgba(0,0,0,0.88)]">
              <div className="flex items-center justify-between border-b border-emerald-500/30 pb-1.5">
                <span className="text-[12px] font-black text-emerald-200">
                  🛡️ 천하결전 48h · 2단계 야간보호
                </span>
                <button
                  type="button"
                  onClick={() => setShowConvenienceGuide(false)}
                  className="rounded px-1.5 py-0.5 text-[10.5px] font-bold text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  닫기
                </button>
              </div>
              <div className="rounded-[2px] border border-indigo-400/45 bg-indigo-950/35 px-2 py-1.5">
                <div className="flex items-center justify-between text-[10.5px] font-black text-indigo-200">
                  <span>{twoStageNight.label}</span>
                  <span className="font-mono text-[9.5px] text-slate-300">KST {kstHour}시</span>
                </div>
                <p className="mt-0.5 text-[10px] leading-snug text-slate-300">
                  {twoStageNight.summary} ({twoStageNight.windowLabel})
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowConvenienceGuide(false);
                    setGlossaryTab("NIGHT");
                  }}
                  className="rounded-[2px] border border-indigo-400/55 bg-indigo-950/75 px-2 py-1 text-[10.5px] font-black text-indigo-100 transition hover:bg-indigo-900/85"
                >
                  🌙 야간보호 상세
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowConvenienceGuide(false);
                    setGlossaryTab("PIONEER");
                  }}
                  className="rounded-[2px] border border-amber-400/55 bg-amber-950/75 px-2 py-1 text-[10.5px] font-black text-amber-100 transition hover:bg-amber-900/85"
                >
                  📊 토지 개척표
                </button>
              </div>
              <div className="rounded-[2px] border border-amber-400/35 bg-[#121926] px-2 py-1.5">
                <div className="text-[10.5px] font-black text-amber-200">📅 교전 타임라인 (#5412)</div>
                <div className="mt-1 space-y-0.5 text-[9.5px] text-slate-300">
                  {W2_ENGAGEMENT_TIMELINE.map((m) => (
                    <p key={m.dayLabel} className="leading-tight">
                      <strong className="font-mono text-amber-200">{m.dayLabel}</strong> · {m.recommendedSquadLevels} · {m.unlockState}
                    </p>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                {CAFE_CONVENIENCE_RULES.map((rule) => (
                  <div
                    key={rule.id}
                    className="rounded-[2px] border border-slate-700/80 bg-[#131C2A] px-2 py-1.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-emerald-950 px-1.5 py-0.5 text-[9.5px] font-black text-emerald-200">
                        {rule.badge}
                      </span>
                      <span className="text-[11px] font-black text-[#FFF3D1]">{rule.title}</span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-slate-300">{rule.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sprint 38: 공식 카페 가독성 피드백 — 큰 글씨·고대비 토글 버튼 */}
        <button
          type="button"
          onClick={handleToggleReadability}
          title={readabilityMode === "large" ? "가독성 큰 글씨 모드 ON (클릭 시 기본 크기로 복귀)" : "가독성 큰 글씨·고대비 모드 켜기"}
          aria-label="가독성 큰 글씨 전환"
          className={`flex h-7 items-center justify-center rounded border px-1.5 text-[11px] font-black transition ${
            readabilityMode === "large"
              ? "border-amber-300 bg-amber-500/25 text-amber-100 shadow-[0_0_8px_rgba(251,191,36,0.35)]"
              : "border-slate-600/70 bg-[#151D27] text-slate-200 hover:border-[#DFC186] hover:text-amber-200"
          }`}
        >
          {readabilityMode === "large" ? "가+" : "가"}
        </button>

        {/* 동적 BGM 트랙 빠른 전환 필 (주성 평온·중원 서사·전장 군악·배수진·OFF) */}
        <button
          type="button"
          onClick={() => {
            const next = soundEngine.cycleBgmMode();
            setBgmMode(next);
            soundEngine.playClick();
          }}
          title={`현재 BGM: ${BGM_TRACK_META[bgmMode].fullLabel}${autoBgm ? " [장면 자동]" : " [수동 고정]"} (클릭해 트랙 순환)`}
          aria-label="배경음악 트랙 전환"
          className={`hidden h-7 items-center gap-1 rounded border px-2 text-[10.5px] font-bold transition sm:inline-flex ${
            bgmMode === "OFF" || audioMuted
              ? "border-slate-600/70 bg-[#151D27] text-slate-400 hover:border-[#DFC186] hover:text-amber-200"
              : bgmMode === "WAR" || bgmMode === "LAST_STAND"
                ? "border-rose-400/65 bg-rose-950/60 text-rose-200 shadow-[0_0_10px_rgba(244,63,94,0.28)] hover:border-rose-300"
                : "border-amber-400/65 bg-amber-950/45 text-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.22)] hover:border-amber-300"
          }`}
        >
          <Music className={`h-3 w-3 ${bgmMode !== "OFF" && !audioMuted ? "animate-pulse" : ""}`} />
          <span className="max-w-[68px] truncate">{BGM_TRACK_META[bgmMode].shortLabel}</span>
          {autoBgm && bgmMode !== "OFF" && !audioMuted && (
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="장면별 자동 전환 활성" />
          )}
        </button>

        {/* 23차 #17: 효과음·BGM 음소거 토글 버튼 */}
        <button
          type="button"
          onClick={() => {
            const nextMuted = soundEngine.toggleMute();
            setAudioMuted(nextMuted);
            if (!nextMuted) soundEngine.playClick();
          }}
          title={audioMuted ? "음소거 상태 (클릭해 BGM·전투 효과음 켜기)" : "오디오 켜짐 (클릭해 음소거)"}
          aria-label={audioMuted ? "음소거 해제" : "음소거"}
          className={`flex h-7 w-7 items-center justify-center rounded border transition ${
            audioMuted
              ? "border-rose-400/55 bg-rose-950/60 text-rose-300"
              : "border-slate-600/70 bg-[#151D27] text-amber-300 hover:border-[#DFC186]"
          }`}
        >
          {audioMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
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

        {isGuestPreview && onOpenResetGuest && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenResetGuest();
            }}
            title="게스트 로컬 기록 초기화 (Day 1/2/3 프리셋 선택)"
            aria-label="게스트 기록 초기화"
            className="flex h-7 w-7 items-center justify-center rounded border border-rose-400/55 bg-rose-950/60 text-rose-200 hover:bg-rose-900/75"
          >
            <RotateCcw className="h-3.5 w-3.5" />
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
    <CombatGlossaryDrawer
      open={glossaryTab !== null}
      defaultTab={glossaryTab ?? "NIGHT"}
      onClose={() => setGlossaryTab(null)}
    />
    </>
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
      className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 shadow-inner ${
        isCapped
          ? "border-rose-400/80 bg-rose-950/60"
          : "border-[#BDA06E]/35 bg-[#141B24]/92"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={iconSrc} alt={label} className="h-4 w-4 shrink-0 rounded-[2px]" />
      <div className="leading-tight">
        <p
          className={`font-mono text-[12px] font-extrabold tracking-tight ${isCapped ? "text-rose-100" : "text-[#FFF9EB]"}`}
          suppressHydrationWarning
        >
          {formatCompactNum(value)}
        </p>
        <p
          className={`font-mono text-[9.5px] font-bold ${isCapped ? "text-rose-300" : "text-emerald-300"}`}
          suppressHydrationWarning
        >
          {isCapped ? "상한 도달" : `+${formatCompactNum(rate)}/h`}
        </p>
      </div>
    </div>
  );
}
