"use client";

import { useMemo, useState } from "react";
import { Compass, MapPin } from "lucide-react";
import type { HexTileEntity, PlayerEntity } from "@/domain/entities/game-models";
import {
  findNearestResourceTiles,
  type AtlasFinderResourceType,
} from "@/domain/services/atlas-resource-finder";
import { soundEngine } from "../assets/sound-engine";

interface AtlasResourceFinderCardProps {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly mapSize: number;
  readonly onJumpToCoord: (q: number, r: number) => void;
  readonly onClose: () => void;
}

const RES_OPTIONS: ReadonlyArray<{
  readonly key: AtlasFinderResourceType;
  readonly icon: string;
  readonly label: string;
}> = [
  { key: "FOOD", icon: "🌾", label: "식량" },
  { key: "WOOD", icon: "🪵", label: "목재" },
  { key: "IRON", icon: "⛏", label: "철광" },
  { key: "STONE", icon: "🪨", label: "석재" },
];

const LEVEL_OPTIONS: ReadonlyArray<number> = [1, 3, 5, 7];

/**
 * 《삼국지: 천하결전》 감부 편의 — 천하지도 내 인근 자원지 빠른 찾기
 * - Lv.1+/3+/5+/7+ 필터 + 빈 땅만 토글 + 최단 거리 5곳(산출량·점령 상태 표시) 원클릭 이동
 */
export function AtlasResourceFinderCard({
  tiles,
  myPlayer,
  mapSize,
  onJumpToCoord,
  onClose,
}: AtlasResourceFinderCardProps) {
  const [resType, setResType] = useState<AtlasFinderResourceType>("FOOD");
  const [minLevel, setMinLevel] = useState<number>(1);
  const [unclaimedOnly, setUnclaimedOnly] = useState<boolean>(true);

  const originQ = myPlayer?.homeQ ?? Math.floor(mapSize / 2);
  const originR = myPlayer?.homeR ?? Math.floor(mapSize / 2);

  const matches = useMemo(
    () =>
      findNearestResourceTiles({
        tiles,
        resType,
        minLevel,
        originQ,
        originR,
        myPlayerId: myPlayer?.id ?? null,
        unclaimedOnly,
        limit: 5,
      }),
    [tiles, resType, minLevel, originQ, originR, myPlayer?.id, unclaimedOnly]
  );

  const activeMeta = RES_OPTIONS.find((r) => r.key === resType) ?? RES_OPTIONS[0]!;

  return (
    <div className="mt-3 rounded border border-emerald-400/40 bg-[#0E1718] p-2">
      <div className="mb-1.5 space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 whitespace-nowrap text-[10.5px] font-black text-emerald-200">
            <Compass className="h-3 w-3 shrink-0 text-emerald-300" />
            <span>자원지 빠른 찾기</span>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setUnclaimedOnly((v) => !v);
            }}
            className={`rounded border px-1.5 py-0.5 text-[9px] font-black transition ${
              unclaimedOnly
                ? "border-emerald-400/70 bg-emerald-950/80 text-emerald-200"
                : "border-rose-400/60 bg-rose-950/60 text-rose-200"
            }`}
            title="빈 땅만 검색하거나 적 점령 자원지까지 포함해 검색"
          >
            {unclaimedOnly ? "빈 땅만" : "적 영토 포함"}
          </button>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {LEVEL_OPTIONS.map((lv) => (
            <button
              key={lv}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setMinLevel(lv);
              }}
              className={`rounded py-0.5 font-mono text-[9.5px] font-bold transition ${
                minLevel === lv
                  ? "bg-emerald-500 text-slate-950"
                  : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
              }`}
            >
              Lv.{lv}+
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1">
        {RES_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setResType(opt.key);
            }}
            className={`rounded border py-1 text-[9.5px] font-bold transition ${
              resType === opt.key
                ? "border-emerald-300 bg-emerald-900/75 text-emerald-100"
                : "border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white"
            }`}
          >
            {opt.icon}
          </button>
        ))}
      </div>

      <div className="mt-1.5 space-y-1">
        {matches.length === 0 ? (
          <p className="py-1 text-center text-[9.5px] text-slate-400">
            인근 {unclaimedOnly ? "빈 " : ""}Lv.{minLevel}+ {activeMeta.label} 타일 없음
          </p>
        ) : (
          matches.map(({ tile, dist, hourlyYield, isEnemyOwned }) => (
            <button
              key={`${tile.q}-${tile.r}`}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onJumpToCoord(tile.q, tile.r);
                onClose();
              }}
              className="flex w-full items-center justify-between gap-1 rounded border border-emerald-400/30 bg-[#122022] px-2 py-1 text-left text-[10px] transition hover:border-emerald-300 hover:bg-[#193033]"
            >
              <span className="flex min-w-0 items-center gap-1 truncate font-bold text-emerald-100">
                <span>
                  {activeMeta.icon} Lv.{tile.resourceLevel}
                </span>
                <span className="font-mono text-[9px] text-slate-300">
                  ({tile.q},{tile.r})
                </span>
                <span className="font-mono text-[9px] text-emerald-300/90">
                  +{hourlyYield}/h
                </span>
                {isEnemyOwned && (
                  <span className="rounded bg-rose-950/90 px-1 text-[8.5px] font-black text-rose-300">
                    적
                  </span>
                )}
              </span>
              <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[9.5px] font-bold text-amber-200">
                {dist}칸
                <MapPin className="h-2.5 w-2.5 text-emerald-300" />
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
