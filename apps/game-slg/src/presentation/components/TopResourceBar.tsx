"use client";

import { useEffect, useState } from "react";
import { Compass, Crown, Flame, Gift, Settings, Shield, ShieldCheck, Trophy } from "lucide-react";
import type { MapBookmark, PlayerEntity, SeasonConfig, SquadEntity } from "@/domain/entities/game-models";
import { computeSyncedResources } from "@/domain/services/resource-sync.service";
import {
  computeCurrentGameSeconds,
  getSeasonPhaseInfo,
  type AllowedSpeedMultiplier,
} from "@/domain/services/season-clock.service";
import { getPeaceShieldRemainingSeconds } from "@/domain/services/slg-mega-systems";
import { isNightShieldActive } from "@/domain/services/territory-policy";
import { soundEngine } from "../assets/sound-engine";
import type { LordAppearancePrefs } from "./AppearanceModal";
import { BookmarkQuickDrawer } from "./BookmarkQuickDrawer";
import type { QolUpdatePayload } from "./QolSettingsPopover";

const BANNER_ICON_SRC: Readonly<Record<LordAppearancePrefs["bannerIcon"], string>> = {
  WEI: "/assets/ui/factions/faction-wei.svg",
  SHU: "/assets/ui/factions/faction-shu.svg",
  WU: "/assets/ui/factions/faction-wu.svg",
  QUN: "/assets/ui/factions/faction-qun.svg",
  DONATION: "/assets/ui/system/badge-donation-city.svg",
};

interface TopResourceBarProps {
  readonly season: SeasonConfig;
  readonly player: PlayerEntity | null;
  readonly ownedTileCount: number;
  readonly roadCount?: number;
  readonly squads?: ReadonlyArray<SquadEntity>;
  readonly showTileLevels?: boolean;
  readonly showSupplyRange?: boolean;
  readonly isPending?: boolean;
  readonly onToggleTileLevels?: () => void;
  readonly onToggleSupplyRange?: () => void;
  readonly onUpdateQol?: (input: QolUpdatePayload) => void;
  readonly onJumpToCoord?: (q: number, r: number) => void;
  readonly onSaveBookmarks?: (bookmarks: ReadonlyArray<MapBookmark>) => void;
  readonly onOpenWelfare?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenAuth: () => void;
  readonly onOpenRanking?: () => void;
  readonly onChangeSpeed?: (speed: AllowedSpeedMultiplier) => void;
  readonly onTriggerAiTick?: () => void;
  readonly onSpawnEnemyGarrison?: () => void;
}

/** 상단 자원·군주 HUD (개별 BGM·음소거·QoL 버튼은 모두 [설정] 모달로 깔끔히 일원화) */
export function TopResourceBar({
  season,
  player,
  ownedTileCount,
  roadCount = 0,
  isPending = false,
  onJumpToCoord,
  onSaveBookmarks,
  onOpenWelfare,
  onOpenSettings,
  onOpenAuth,
  onOpenRanking,
  onChangeSpeed,
  onTriggerAiTick,
  onSpawnEnemyGarrison,
}: TopResourceBarProps) {
  const [nowMs, setNowMs] = useState<number>(() =>
    player?.lastSyncedAt
      ? Date.parse(player.lastSyncedAt)
      : season.speedChangedAt
        ? Date.parse(season.speedChangedAt)
        : 0
  );
  const [appearance, setAppearance] = useState<LordAppearancePrefs | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const load = () => {
      try {
        const raw = window.localStorage.getItem("posmul_slg_appearance_v1");
        if (raw) setAppearance(JSON.parse(raw) as LordAppearancePrefs);
      } catch {
        // 무시
      }
    };
    load();
    const handler = (e: Event) => {
      const custom = e as CustomEvent<LordAppearancePrefs>;
      if (custom.detail) setAppearance(custom.detail);
      else load();
    };
    window.addEventListener("posmul-slg-appearance-changed", handler);
    return () => window.removeEventListener("posmul-slg-appearance-changed", handler);
  }, []);

  const liveRes = player ? computeSyncedResources(player, season.speedMultiplier, nowMs) : null;
  const nightActive = isNightShieldActive(season, new Date(nowMs));
  const shieldSec = getPeaceShieldRemainingSeconds(player?.peaceShieldUntil, nowMs);
  const currentGameSec = computeCurrentGameSeconds(
    {
      accumulatedGameSeconds: season.accumulatedGameSeconds ?? 0,
      speedMultiplier: season.speedMultiplier,
      speedChangedAtMs: season.speedChangedAt ? Date.parse(season.speedChangedAt) : nowMs,
    },
    nowMs
  );
  const phaseInfo = getSeasonPhaseInfo(currentGameSec);
  const isAccelerated = season.speedMultiplier >= 5;
  const speedTopBarClass =
    season.speedMultiplier >= 30
      ? "border-t-2 border-t-amber-400"
      : season.speedMultiplier >= 10
        ? "border-t-2 border-t-emerald-400"
        : season.speedMultiplier >= 5
          ? "border-t-2 border-t-sky-400"
          : "";
  const todayStr = new Date(nowMs).toISOString().slice(0, 10);
  const welfareBadgeCount = player
    ? (player.lastCheckinDate === todayStr ? 0 : 1) +
      (player.mailbox?.filter((m) => !m.claimed).length ?? 0)
    : 0;

  return (
    <header className={`pointer-events-auto flex flex-wrap items-center justify-between gap-2 border-b border-bronze-500/30 bg-ink-950/92 px-3 py-2 backdrop-blur-md ${speedTopBarClass}`}>
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-md border border-imperial-gold/50 bg-ink-800 text-imperial-gold">
          {appearance?.bannerIcon ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={BANNER_ICON_SRC[appearance.bannerIcon]}
              alt="군주 깃발"
              className="h-full w-full object-cover"
            />
          ) : (
            <Compass className="h-4 w-4" />
          )}
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold tracking-tight text-imperial-gold">
              삼국지 천하결전
            </span>
            {appearance?.title && (
              <span className="hidden items-center gap-0.5 rounded border border-amber-400/45 bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 sm:inline-flex">
                <Crown className="h-2.5 w-2.5" />
                {appearance.title}
              </span>
            )}
            <span className="rounded border border-bronze-500/40 bg-ink-900/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#DFC186]">
              S{season.seasonNumber ?? 1} D{phaseInfo.virtualDay} · {phaseInfo.phaseLabel}
            </span>
            {season.isTestSandbox !== false && onChangeSpeed ? (
              <div
                className="flex items-center overflow-hidden rounded border border-emerald-500/40 bg-ink-900/90"
                title="테스트 샌드박스 가변 배속 (1x 라이브 · 5x · 10x · 30x 고속)"
              >
                {([1, 5, 10, 30] as const).map((spd) => {
                  const active = Math.round(season.speedMultiplier) === spd;
                  return (
                    <button
                      key={spd}
                      type="button"
                      disabled={isPending}
                      onClick={() => {
                        soundEngine.playClick();
                        onChangeSpeed(spd);
                      }}
                      className={`px-1.5 py-0.5 font-mono text-[10px] font-bold transition ${
                        active
                          ? spd >= 30
                            ? "bg-amber-500 text-ink-950"
                            : "bg-emerald-500 text-ink-950"
                          : "text-bronze-300 hover:bg-ink-800 hover:text-imperial-parchment"
                      }`}
                    >
                      {spd}x
                    </button>
                  );
                })}
              </div>
            ) : (
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  isAccelerated
                    ? "bg-imperial-jade/20 text-emerald-300"
                    : "bg-slate-700/40 text-slate-300"
                }`}
              >
                {season.speedMultiplier}x {isAccelerated ? "테스트" : "라이브"}
              </span>
            )}
            {season.isTestSandbox !== false && onTriggerAiTick && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playWarDrum();
                  onTriggerAiTick();
                }}
                title="AI 군벌(조조·손권·공손찬·유표)의 영토 확장 및 전황 1턴을 즉시 실행합니다"
                className="flex items-center gap-1 rounded border border-purple-400/55 bg-purple-950/75 px-1.5 py-0.5 text-[10px] font-bold text-purple-200 transition hover:bg-purple-900/80 disabled:opacity-45"
              >
                <Flame className="h-3 w-3 text-amber-300" />
                AI 진군
              </button>
            )}
            {season.isTestSandbox !== false && onSpawnEnemyGarrison && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  soundEngine.playWarDrum();
                  onSpawnEnemyGarrison();
                }}
                title="내 전선 바로 앞에 적 주둔 5부대 방어선을 소환해 연참 돌파(집으로 보내기)를 즉시 테스트합니다"
                className="flex items-center gap-1 rounded border border-rose-400/65 bg-rose-950/80 px-1.5 py-0.5 text-[10px] font-bold text-rose-200 transition hover:bg-rose-900/85 disabled:opacity-45"
              >
                <Shield className="h-3 w-3 text-orange-300" />
                적 주둔 소환
              </button>
            )}
            {nightActive && (
              <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                야간보호
              </span>
            )}
            {shieldSec > 0 && (
              <span className="flex items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                <ShieldCheck className="h-3 w-3" />
                면전패 {Math.floor(shieldSec / 3600)}h{Math.floor((shieldSec % 3600) / 60)}m
              </span>
            )}
          </div>
          <p className="text-[11px] text-bronze-300/80">
            {player
              ? `${player.nickname} · 영지 ${ownedTileCount}/${player.fameMaxTiles} · 도로 ${roadCount}/${player.maxRoads ?? 16} · 예비병 ${player.reserveTroops.toLocaleString()}`
              : "관전 모드 (로그인 후 군주 생성)"}
          </p>
        </div>
      </div>

      {liveRes ? (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <ResourceChip iconSrc="/assets/ui/resources/res-food.svg" label="식량" value={liveRes.food} />
          <ResourceChip iconSrc="/assets/ui/resources/res-wood.svg" label="목재" value={liveRes.wood} />
          <ResourceChip iconSrc="/assets/ui/resources/res-iron.svg" label="철광" value={liveRes.iron} />
          <ResourceChip iconSrc="/assets/ui/resources/res-stone.svg" label="석재" value={liveRes.stone} />
          <ResourceChip iconSrc="/assets/ui/resources/res-gold.svg" label="금화" value={liveRes.gold} />
          {player && onOpenWelfare && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenWelfare();
              }}
              title="7일 출석 · 군주 서신함 · 전공 상점 · 면전패"
              className="relative flex h-7 items-center gap-1 rounded-[2px] border border-[#DFC186]/70 bg-[#2C2416] px-2 text-[11px] font-bold text-[#F0D395] transition hover:bg-[#3A2F1C]"
            >
              <Gift className="h-3.5 w-3.5" />
              <span className="hidden md:inline">복지·서신</span>
              {welfareBadgeCount > 0 && (
                <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C93B32] px-1 font-mono text-[9px] font-black text-white">
                  {welfareBadgeCount}
                </span>
              )}
            </button>
          )}
          {player && onJumpToCoord && onSaveBookmarks && (
            <BookmarkQuickDrawer
              bookmarks={player.bookmarks ?? []}
              isPending={isPending}
              onJumpToCoord={onJumpToCoord}
              onDeleteBookmark={onSaveBookmarks}
            />
          )}
          {onOpenRanking && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenRanking();
              }}
              title="중원 패권 명예의 전당"
              className="flex h-7 items-center gap-1 rounded-[2px] border border-[#BDA06E]/55 bg-[#1B232D] px-2 text-[11px] font-bold text-[#F0D395] transition hover:border-[#F0D395] hover:bg-[#26313E]"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">명예의 전당</span>
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenSettings();
              }}
              title="게임 환경 설정 (오디오 · 지도 · 자동화 옵션)"
              className="flex h-7 items-center gap-1 rounded-[2px] border border-[#4A5B6E] bg-[#161E28] px-2 text-[11px] font-bold text-[#D4DCE6] transition hover:border-[#DFC186] hover:text-[#F0D395]"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">옵션</span>
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          {onOpenRanking && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenRanking();
              }}
              className="flex items-center gap-1 rounded-[2px] border border-[#BDA06E]/55 bg-[#1B232D] px-2.5 py-1.5 text-xs font-bold text-[#F0D395] transition hover:border-[#F0D395]"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>명예의 전당</span>
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenSettings();
              }}
              className="flex items-center gap-1 rounded-[2px] border border-[#4A5B6E] bg-[#161E28] px-2.5 py-1.5 text-xs font-bold text-[#D4DCE6] hover:border-[#DFC186]"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>옵션</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex items-center gap-1.5 rounded-lg border border-imperial-gold/60 bg-imperial-gold/15 px-3 py-1.5 text-xs font-semibold text-imperial-gold hover:bg-imperial-gold/25"
          >
            <Shield className="h-3.5 w-3.5" />
            군주 참전하기
          </button>
        </div>
      )}
    </header>
  );
}

function ResourceChip({
  iconSrc,
  label,
  value,
}: {
  readonly iconSrc: string;
  readonly label: string;
  readonly value: number;
}) {
  return (
    <div className="flex items-center gap-1.5 rounded-md border border-bronze-500/30 bg-ink-900/92 px-2 py-1 shadow-inner">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={iconSrc} alt={label} className="h-4 w-4 shrink-0 rounded-[2px]" />
      <span className="hidden text-[10px] text-bronze-300 sm:inline">{label}</span>
      <span className="font-mono font-semibold text-imperial-parchment" suppressHydrationWarning>
        {value.toLocaleString()}
      </span>
    </div>
  );
}
