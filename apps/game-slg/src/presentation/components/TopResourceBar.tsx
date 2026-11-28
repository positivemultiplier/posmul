"use client";

import { useEffect, useState } from "react";
import { Coins, Compass, Flame, Hammer, Mountain, Music, Shield, Trophy, Volume2, VolumeX, Wheat } from "lucide-react";
import type { MapBookmark, PlayerEntity, SeasonConfig, SquadEntity } from "@/domain/entities/game-models";
import { computeSyncedResources } from "@/domain/services/resource-sync.service";
import { isNightShieldActive } from "@/domain/services/territory-policy";
import { soundEngine } from "../assets/sound-engine";
import { BookmarkQuickDrawer } from "./BookmarkQuickDrawer";
import { QolSettingsPopover, type QolUpdatePayload } from "./QolSettingsPopover";

interface TopResourceBarProps {
  readonly season: SeasonConfig;
  readonly player: PlayerEntity | null;
  readonly ownedTileCount: number;
  readonly squads?: ReadonlyArray<SquadEntity>;
  readonly showTileLevels?: boolean;
  readonly showSupplyRange?: boolean;
  readonly isPending?: boolean;
  readonly onToggleTileLevels?: () => void;
  readonly onToggleSupplyRange?: () => void;
  readonly onUpdateQol?: (input: QolUpdatePayload) => void;
  readonly onJumpToCoord?: (q: number, r: number) => void;
  readonly onSaveBookmarks?: (bookmarks: ReadonlyArray<MapBookmark>) => void;
  readonly onOpenAuth: () => void;
  readonly onOpenRanking?: () => void;
}

export function TopResourceBar({
  season,
  player,
  ownedTileCount,
  squads = [],
  showTileLevels = true,
  showSupplyRange = true,
  isPending = false,
  onToggleTileLevels,
  onToggleSupplyRange,
  onUpdateQol,
  onJumpToCoord,
  onSaveBookmarks,
  onOpenAuth,
  onOpenRanking,
}: TopResourceBarProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [muted, setMuted] = useState<boolean>(false);
  const [bgmOn, setBgmOn] = useState<boolean>(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const liveRes = player ? computeSyncedResources(player, season.speedMultiplier, nowMs) : null;
  const nightActive = isNightShieldActive(season, new Date(nowMs));

  return (
    <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 border-b border-bronze-500/30 bg-ink-950/90 px-3 py-2 backdrop-blur-md">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-md border border-imperial-gold/50 bg-ink-800 text-imperial-gold">
          <Compass className="h-4 w-4" />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold tracking-tight text-imperial-gold">
              삼국지 천하결전
            </span>
            <span className="rounded bg-imperial-jade/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
              {season.speedMultiplier}x 테스트
            </span>
            {nightActive && (
              <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                야간보호
              </span>
            )}
          </div>
          <p className="text-[11px] text-bronze-300/80">
            {player
              ? `${player.nickname} · 영토 ${ownedTileCount}/${player.fameMaxTiles} · 예비병 ${player.reserveTroops.toLocaleString()}`
              : "관전 모드 (로그인 후 군주 생성)"}
          </p>
        </div>
      </div>

      {liveRes ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <ResourceChip icon={<Wheat className="h-3.5 w-3.5 text-lime-400" />} label="식량" value={liveRes.food} />
          <ResourceChip icon={<Flame className="h-3.5 w-3.5 text-amber-400" />} label="목재" value={liveRes.wood} />
          <ResourceChip icon={<Hammer className="h-3.5 w-3.5 text-sky-400" />} label="철광" value={liveRes.iron} />
          <ResourceChip icon={<Mountain className="h-3.5 w-3.5 text-stone-300" />} label="석재" value={liveRes.stone} />
          <ResourceChip icon={<Coins className="h-3.5 w-3.5 text-imperial-gold" />} label="금화" value={liveRes.gold} />
          {player && onJumpToCoord && onSaveBookmarks && (
            <BookmarkQuickDrawer
              bookmarks={player.bookmarks ?? []}
              isPending={isPending}
              onJumpToCoord={onJumpToCoord}
              onDeleteBookmark={onSaveBookmarks}
            />
          )}
          {player && onUpdateQol && onToggleTileLevels && onToggleSupplyRange && (
            <QolSettingsPopover
              player={player}
              squads={squads}
              showTileLevels={showTileLevels}
              showSupplyRange={showSupplyRange}
              isPending={isPending}
              onToggleTileLevels={onToggleTileLevels}
              onToggleSupplyRange={onToggleSupplyRange}
              onUpdateQol={onUpdateQol}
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
              <span className="hidden md:inline">명예의 전당</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setBgmOn(soundEngine.toggleBgm())}
            title={bgmOn ? "삼국지 BGM 정지" : "삼국지 오케스트라 BGM 재생"}
            className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-bold transition ${
              bgmOn
                ? "border-imperial-gold/70 bg-imperial-gold/20 text-imperial-gold"
                : "border-bronze-500/30 bg-ink-900 text-bronze-300 hover:border-imperial-gold/50"
            }`}
          >
            <Music className={`h-3.5 w-3.5 ${bgmOn ? "animate-pulse" : ""}`} />
            <span className="hidden sm:inline">{bgmOn ? "BGM ON" : "BGM"}</span>
          </button>
          <button
            type="button"
            onClick={() => setMuted(soundEngine.toggleMute())}
            title={muted ? "효과음 켜기" : "효과음 끄기"}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-bronze-500/30 bg-ink-900 text-bronze-300 hover:border-imperial-gold/50 hover:text-imperial-gold"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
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
              title="중원 패권 명예의 전당"
              className="flex items-center gap-1 rounded-[2px] border border-[#BDA06E]/55 bg-[#1B232D] px-2.5 py-1.5 text-xs font-bold text-[#F0D395] transition hover:border-[#F0D395] hover:bg-[#26313E]"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>명예의 전당</span>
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
  icon,
  label,
  value,
}: {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly value: number;
}) {
  return (
    <div className="flex items-center gap-1 rounded-md border border-bronze-500/25 bg-ink-900/90 px-2 py-1">
      {icon}
      <span className="hidden text-[10px] text-bronze-300 sm:inline">{label}</span>
      <span className="font-mono font-semibold text-imperial-parchment">
        {value.toLocaleString()}
      </span>
    </div>
  );
}
