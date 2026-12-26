"use client";

import { useMemo, useState } from "react";
import { Compass, MapPin } from "lucide-react";
import type { HexTileEntity, PlayerEntity } from "@/domain/entities/game-models";
import { soundEngine } from "../assets/sound-engine";

type FinderResType = "FOOD" | "WOOD" | "IRON" | "STONE";

interface AtlasResourceFinderCardProps {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly mapSize: number;
  readonly onJumpToCoord: (q: number, r: number) => void;
  readonly onClose: () => void;
}

const RES_OPTIONS: ReadonlyArray<{ readonly key: FinderResType; readonly icon: string; readonly label: string }> = [
  { key: "FOOD", icon: "🌾", label: "식량" },
  { key: "WOOD", icon: "🪵", label: "목재" },
  { key: "IRON", icon: "⛏", label: "철광" },
  { key: "STONE", icon: "🪨", label: "석재" },
];

const LEVEL_OPTIONS: ReadonlyArray<number> = [1, 3, 5];

/**
 * 《삼국지: 천하결전》 감부 편의 — 천하지도 내 인근 자원지 빠른 찾기 (최단 거리 3곳 원클릭 이동)
 */
export function AtlasResourceFinderCard({
  tiles,
  myPlayer,
  mapSize,
  onJumpToCoord,
  onClose,
}: AtlasResourceFinderCardProps) {
  const [resType, setResType] = useState<FinderResType>("FOOD");
  const [minLevel, setMinLevel] = useState<number>(1);

  const originQ = myPlayer?.homeQ ?? Math.floor(mapSize / 2);
  const originR = myPlayer?.homeR ?? Math.floor(mapSize / 2);

  const matches = useMemo(() => {
    const candidates = tiles
      .filter(
        (t) =>
          t.resourceType === resType &&
          t.resourceLevel >= minLevel &&
          t.ownerPlayerId !== myPlayer?.id &&
          !t.cityId
      )
      .map((t) => ({
        tile: t,
        dist: Math.abs(t.q - originQ) + Math.abs(t.r - originR),
      }))
      .sort((a, b) => a.dist - b.dist || b.tile.resourceLevel - a.tile.resourceLevel);

    return candidates.slice(0, 3);
  }, [tiles, resType, minLevel, myPlayer?.id, originQ, originR]);

  const activeMeta = RES_OPTIONS.find((r) => r.key === resType) ?? RES_OPTIONS[0]!;

  return (
    <div className="mt-3 rounded border border-emerald-400/40 bg-[#0E1718] p-2">
      <div className="mb-1.5 space-y-1.5">
        <div className="flex items-center gap-1 whitespace-nowrap text-[10.5px] font-black text-emerald-200">
          <Compass className="h-3 w-3 shrink-0 text-emerald-300" />
          <span>자원지 빠른 찾기</span>
        </div>
        <div className="grid grid-cols-3 gap-1">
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
            인근 Lv.{minLevel}+ {activeMeta.label} 타일 없음
          </p>
        ) : (
          matches.map(({ tile, dist }) => (
            <button
              key={`${tile.q}-${tile.r}`}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onJumpToCoord(tile.q, tile.r);
                onClose();
              }}
              className="flex w-full items-center justify-between rounded border border-emerald-400/30 bg-[#122022] px-2 py-1 text-left text-[10px] transition hover:border-emerald-300 hover:bg-[#193033]"
            >
              <span className="font-bold text-emerald-100">
                {activeMeta.icon} Lv.{tile.resourceLevel}{" "}
                <span className="font-mono text-slate-300">
                  ({tile.q},{tile.r})
                </span>
              </span>
              <span className="inline-flex items-center gap-0.5 font-mono text-[9.5px] font-bold text-amber-200">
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
