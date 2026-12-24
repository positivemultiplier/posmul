"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Gauge, Gem, LogIn, RotateCcw, Settings, Shield, ShieldCheck, UserCheck, Users, Volume2, VolumeX, Wrench } from "lucide-react";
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
import { resolveGeneralPortraitUrl } from "../assets/portrait-resolver";
import { soundEngine } from "../assets/sound-engine";
import { useSharedNowMs } from "../hooks/useSharedClock";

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

  useEffect(() => {
    setAudioMuted(soundEngine.isMuted());
  }, []);

  // 19차 #1 · #2 · #12 · #13 단일 출처:
  // - 로그인·실시즌은 공정성을 위해 1x 고정, 게스트 DEMO에서만 체험 배속(1x/5x/30x) 반영!
  // - 자원 상한은 창고 레벨 단일 공식(기본 3만 + 창고Lv×1만)으로 통일해 분해 표시!
  const effectiveResourceSpeed = isGuestPreview
    ? Math.max(1, season.speedMultiplier ?? 1)
    : 1;
  const storageBreakdown = resolveStorageCapBreakdown(player?.buildings?.warehouse ?? 2);
  const storageCap = storageBreakdown.totalCap;
  const normalizedPlayerForSync = player
    ? { ...player, storageCap }
    : null;
  const rawLiveRes = normalizedPlayerForSync
    ? computeSyncedResources(normalizedPlayerForSync, effectiveResourceSpeed, nowMs)
    : null;
  const liveRes = rawLiveRes
    ? {
        wood: Math.max(0, rawLiveRes.wood + (resourceDelta?.wood ?? 0)),
        iron: Math.max(0, rawLiveRes.iron + (resourceDelta?.iron ?? 0)),
        stone: Math.max(0, rawLiveRes.stone + (resourceDelta?.stone ?? 0)),
        food: Math.max(0, rawLiveRes.food + (resourceDelta?.food ?? 0)),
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
    <header
      className={`pointer-events-auto flex flex-wrap items-center justify-between gap-2 border-b border-[#BDA06E]/40 bg-[#0D131C]/94 px-2 py-1.5 backdrop-blur-md lg:flex-nowrap lg:px-3 ${speedTopBarClass}`}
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
          <div className="mt-0.5 flex flex-nowrap items-center gap-1.5 whitespace-nowrap font-mono text-[10px] text-[#C8D4E0]">
            <span className="shrink-0 whitespace-nowrap">
              영지 <strong className="text-white">{ownedTileCount}/{maxTiles}</strong>
            </span>
            <span className="shrink-0 text-slate-600">|</span>
            <span className="shrink-0 whitespace-nowrap">
              도로 <strong className="text-amber-300">{roadCount}/{maxRoads}</strong>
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
                ? `상한 도달 자원: ${cappedResourceNames.join(", ")} · ${storageBreakdown.formulaLabel} (초과 생산 중단)`
                : `자원 보관 상한 단일 공식: ${storageBreakdown.formulaLabel} (상한 도달/초과 시 기존 초과분 보존 · 추가 생산 중단)`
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
      <div className="flex shrink-0 flex-nowrap items-center gap-1.5 text-[10.5px]">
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
          <span className="hidden text-[9.5px] text-emerald-300/80 xl:inline">옥벽</span>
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
            {phaseInfo.isSeasonEnded
              ? "종료 00:00:00"
              : `Day ${phaseInfo.virtualDay} · 잔여 ${phaseInfo.countdownLabel}`}
          </span>
        </button>

        {/* 19차 #1 · #2 + 전장 손맛 #4: 게스트 DEMO 체험 배속(1x/3x/5x/30x) · 진행 중 행군/교전/점령 즉시 가속! */}
        {isGuestPreview && onChangeGuestSpeed ? (
          <div
            title="게스트 DEMO 체험 배속 (진행 중 행군·교전·점령·생산 즉시 가속 · 로그인 실시즌 1x 고정)"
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
        ) : (
          <div
            title="로그인·실시즌 공정성 원칙에 따라 기본 1x로 고정됩니다"
            className="flex h-7 items-center gap-0.5 rounded border border-slate-600/70 bg-slate-900/85 px-1.5 font-mono text-[10px] font-black text-slate-200"
          >
            <Gauge className="h-3 w-3 text-emerald-300" />
            <span>1x 고정</span>
          </div>
        )}

        {/* #1 · #4 · #5: 현재 상태(게스트 vs 로그인) 명확 표시 + 원클릭 로그인/로그아웃 & 비공개 멀티방 버튼 */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenAuth();
          }}
          title={
            isAuthenticated && !isGuestPreview
              ? `로그인 계정: ${actorEmail?.trim() || "익명 게스트"} · 클릭하여 계정 정보·로그아웃`
              : "게스트 DEMO 모드 · 클릭하여 PosMul 계정으로 로그인하고 멀티플레이 입장"
          }
          className={`flex h-7 items-center gap-1 rounded border px-2 text-[10px] font-black transition ${
            isAuthenticated && !isGuestPreview
              ? "border-emerald-400/65 bg-emerald-950/75 text-emerald-200 hover:bg-emerald-900/80"
              : "border-sky-400/75 bg-sky-950/80 text-sky-100 hover:bg-sky-900/85"
          }`}
        >
          {isAuthenticated && !isGuestPreview ? (
            <>
              <UserCheck className="h-3 w-3 text-emerald-300" />
              <span className="max-w-[76px] truncate">{player?.nickname ?? "로그인"}</span>
            </>
          ) : (
            <>
              <LogIn className="h-3 w-3 text-sky-300" />
              <span>게스트 · 로그인</span>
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
            title="비공개 테스트방 코드 생성/참가 · 참가자 온라인 목록 · 2브라우저 테스트 도움말"
            className="flex h-7 items-center gap-1 rounded border border-indigo-400/60 bg-indigo-950/70 px-1.5 font-mono text-[10px] font-black text-indigo-100 hover:border-indigo-300 hover:bg-indigo-900/75"
          >
            <Users className="h-3 w-3 text-indigo-300" />
            <span className="hidden sm:inline">
              {activeRoomCode ? `방 ${activeRoomCode}` : `멀티(${onlineUserCount})`}
            </span>
          </button>
        )}

        {/* 23차 #17: 효과음 음소거 토글 버튼 (첫 클릭 이후에만 사운드 재생) */}
        <button
          type="button"
          onClick={() => {
            const nextMuted = soundEngine.toggleMute();
            setAudioMuted(nextMuted);
            if (!nextMuted) soundEngine.playClick();
          }}
          title={audioMuted ? "음소거 상태 (클릭해 전투·연참·공성 효과음 켜기)" : "효과음 켜짐 (클릭해 음소거)"}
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

        {isGuestPreview && season.isTestSandbox !== false && onOpenDevLab && (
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
      className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 shadow-inner ${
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
        <p
          className={`font-mono text-[8.5px] font-semibold ${isCapped ? "text-rose-300" : "text-emerald-300"}`}
          suppressHydrationWarning
        >
          {isCapped ? "상한 도달" : `+${formatCompactNum(rate)}/h`}
        </p>
      </div>
    </div>
  );
}
