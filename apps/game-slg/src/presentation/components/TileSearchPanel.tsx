"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Flame, Hammer, Mountain, Search, Wheat, X } from "lucide-react";
import type { HexTileEntity, PlayerEntity, TerrainType } from "@/domain/entities/game-models";
import { HexCoord } from "@/domain/value-objects/hex-coord";
import { soundEngine } from "../assets/sound-engine";

type SearchableTerrain = Extract<TerrainType, "FOREST" | "IRON" | "QUARRY" | "FARM">;

interface TileSearchPanelProps {
  readonly tiles: ReadonlyArray<HexTileEntity>;
  readonly myPlayer: PlayerEntity | null;
  readonly showTileLevels: boolean;
  readonly showSupplyRange: boolean;
  readonly onToggleTileLevels: () => void;
  readonly onToggleSupplyRange: () => void;
  readonly onHighlightChange: (keys: Set<string>) => void;
  readonly onJumpToTile: (q: number, r: number) => void;
}

const TERRAIN_BUTTONS: ReadonlyArray<{
  readonly type: SearchableTerrain;
  readonly label: string;
  readonly icon: React.ReactNode;
}> = [
  { type: "FOREST", label: "목재", icon: <Flame className="h-3.5 w-3.5 text-amber-300" /> },
  { type: "IRON", label: "철광", icon: <Hammer className="h-3.5 w-3.5 text-sky-300" /> },
  { type: "QUARRY", label: "석재", icon: <Mountain className="h-3.5 w-3.5 text-stone-300" /> },
  { type: "FARM", label: "식량", icon: <Wheat className="h-3.5 w-3.5 text-lime-300" /> },
];

const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/**
 * 정통 삼국지 SLG 유형·레벨별 토지 검색 팝업
 * - 목재/철광/석재/식량 다중 선택 + 1~10레벨 다중 선택
 * - 항상 토지 레벨 표시 / 항상 공급(연지) 범위 표시 체크박스
 * - 내 본성에서 가장 가까운 토지 순으로 즉시 점프 & 맵 핑 하이라이트
 */
export function TileSearchPanel({
  tiles,
  myPlayer,
  showTileLevels,
  showSupplyRange,
  onToggleTileLevels,
  onToggleSupplyRange,
  onHighlightChange,
  onJumpToTile,
}: TileSearchPanelProps) {
  const [open, setOpen] = useState(false);
  const [selectedTypes, setSelectedTypes] = useState<Set<SearchableTerrain>>(
    () => new Set<SearchableTerrain>(["FOREST", "IRON", "QUARRY", "FARM"])
  );
  const [selectedLevels, setSelectedLevels] = useState<Set<number>>(() => new Set<number>([3, 4, 5]));
  const [unownedOnly, setUnownedOnly] = useState(true);
  const [cursor, setCursor] = useState(0);

  const origin = useMemo(
    () => new HexCoord(myPlayer?.homeQ ?? 20, myPlayer?.homeR ?? 20),
    [myPlayer]
  );

  const matchedTiles = useMemo(() => {
    const list = tiles.filter((t) => {
      if (!selectedTypes.has(t.terrain as SearchableTerrain)) return false;
      if (!selectedLevels.has(t.resourceLevel)) return false;
      if (unownedOnly && t.ownerPlayerId !== null) return false;
      return true;
    });
    return list
      .map((tile) => ({ tile, dist: origin.distanceTo(new HexCoord(tile.q, tile.r)) }))
      .sort((a, b) => a.dist - b.dist || b.tile.resourceLevel - a.tile.resourceLevel)
      .slice(0, 12);
  }, [tiles, selectedTypes, selectedLevels, unownedOnly, origin]);

  const toggleType = (t: SearchableTerrain) => {
    soundEngine.playClick();
    setSelectedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t) && next.size > 1) next.delete(t);
      else next.add(t);
      return next;
    });
    setCursor(0);
  };

  const toggleLevel = (lv: number) => {
    soundEngine.playClick();
    setSelectedLevels((prev) => {
      const next = new Set(prev);
      if (next.has(lv) && next.size > 1) next.delete(lv);
      else next.add(lv);
      return next;
    });
    setCursor(0);
  };

  const applySearchAndFocus = (targetIdx: number) => {
    const keys = new Set(matchedTiles.map((m) => `${m.tile.q},${m.tile.r}`));
    onHighlightChange(keys);
    const chosen = matchedTiles[targetIdx];
    if (chosen) {
      setCursor(targetIdx);
      onJumpToTile(chosen.tile.q, chosen.tile.r);
    }
  };

  const handleToggleOpen = () => {
    soundEngine.playClick();
    if (open) {
      setOpen(false);
      onHighlightChange(new Set());
    } else {
      setOpen(true);
      onHighlightChange(new Set(matchedTiles.map((m) => `${m.tile.q},${m.tile.r}`)));
    }
  };

  return (
    <div className="pointer-events-auto relative">
      {/* 우측 돋보기 토글 버튼 */}
      <button
        type="button"
        onClick={handleToggleOpen}
        title="토지 유형·레벨 검색"
        className={`flex h-10 w-10 items-center justify-center rounded-full border shadow-lg backdrop-blur-md transition ${
          open
            ? "tactics-btn-gold border-[#F0D395]"
            : "border-[#BDA06E]/55 bg-[#161D26]/90 text-[#EFE7D6] hover:border-[#E8CFA0]"
        }`}
      >
        <Search className="h-4 w-4" />
      </button>

      {/* 스크린샷과 동일한 유형 + 레벨 검색 팝업 (미니맵 비충돌 최대 높이 제한) */}
      {open && (
        <div className="slg-frame absolute bottom-0 right-12 z-30 max-h-[min(430px,calc(100vh-320px))] w-[272px] overflow-y-auto rounded-[3px] border border-[#BDA06E]/55 p-3 shadow-2xl">
          <div className="mb-2 flex items-center justify-between border-b border-[#4A5B6E]/50 pb-1.5">
            <span className="text-xs font-bold text-[#EFE7D6]">토지 검색</span>
            <button
              type="button"
              onClick={handleToggleOpen}
              className="text-[#BDA06E] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 유형 4종 */}
          <p className="mb-1 text-[11px] font-semibold text-[#C4D0DC]">유형</p>
          <div className="grid grid-cols-4 gap-1.5">
            {TERRAIN_BUTTONS.map((b) => {
              const active = selectedTypes.has(b.type);
              return (
                <button
                  key={b.type}
                  type="button"
                  onClick={() => toggleType(b.type)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-[2px] border py-1.5 text-[10px] font-semibold transition ${
                    active
                      ? "border-[#E8CFA0] bg-[#302B20] text-[#FFF3D1]"
                      : "border-[#465567] bg-[#141A22] text-[#8D9CAD]"
                  }`}
                >
                  {b.icon}
                  <span>{b.label}</span>
                </button>
              );
            })}
          </div>

          {/* 레벨 1~10 그리드 */}
          <p className="mb-1 mt-2.5 text-[11px] font-semibold text-[#C4D0DC]">레벨</p>
          <div className="grid grid-cols-3 gap-1">
            {LEVELS.map((lv) => {
              const active = selectedLevels.has(lv);
              return (
                <button
                  key={lv}
                  type="button"
                  onClick={() => toggleLevel(lv)}
                  className={`rounded-[2px] border py-1 text-[11px] font-semibold transition ${
                    active
                      ? "border-[#E8CFA0] bg-[#312A1F] text-[#FFF7E2]"
                      : "border-[#465567]/70 bg-[#141A22] text-[#9EB0C4] hover:border-[#BDA06E]/50"
                  }`}
                >
                  {lv}레벨
                </button>
              );
            })}
          </div>

          {/* 체크박스 옵션 3종 */}
          <div className="mt-2.5 space-y-1.5 border-t border-[#4A5B6E]/45 pt-2 text-[11px] text-[#DCE4EE]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showTileLevels}
                onChange={onToggleTileLevels}
                className="h-3.5 w-3.5 accent-emerald-400"
              />
              <span>항상 토지 레벨 표시</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showSupplyRange}
                onChange={onToggleSupplyRange}
                className="h-3.5 w-3.5 accent-emerald-400"
              />
              <span>항상 공급(연지) 범위 표시</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={unownedOnly}
                onChange={() => setUnownedOnly((v) => !v)}
                className="h-3.5 w-3.5 accent-emerald-400"
              />
              <span>미점령 중립 토지만 검색</span>
            </label>
          </div>

          {/* 검색 결과 & 즉시 카메라 점프 */}
          <div className="mt-2.5 border-t border-[#4A5B6E]/45 pt-2">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="text-[#DFC186]">
                일치 토지 <strong className="font-mono">{matchedTiles.length}</strong>곳
              </span>
              {matchedTiles.length > 0 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      applySearchAndFocus((cursor - 1 + matchedTiles.length) % matchedTiles.length)
                    }
                    className="rounded border border-[#4A5B6E] bg-[#161D26] p-0.5 text-[#DFC186] hover:border-[#E8CFA0]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono text-[10px] text-[#C4D0DC]">
                    {Math.min(cursor + 1, matchedTiles.length)}/{matchedTiles.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => applySearchAndFocus((cursor + 1) % matchedTiles.length)}
                    className="rounded border border-[#4A5B6E] bg-[#161D26] p-0.5 text-[#DFC186] hover:border-[#E8CFA0]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {matchedTiles.length === 0 ? (
              <p className="py-1 text-center text-[11px] text-[#8D9CAD]">
                조건에 맞는 토지가 없습니다.
              </p>
            ) : (
              <div className="max-h-28 space-y-1 overflow-y-auto pr-0.5">
                {matchedTiles.slice(0, 6).map(({ tile, dist }, idx) => (
                  <button
                    key={`${tile.q},${tile.r}`}
                    type="button"
                    onClick={() => applySearchAndFocus(idx)}
                    className={`flex w-full items-center justify-between rounded-[2px] border px-2 py-1 text-[10px] transition ${
                      idx === cursor
                        ? "border-[#E8CFA0] bg-[#2D281D] text-[#FFF7E2]"
                        : "border-[#3E4C5C] bg-[#141A22] text-[#C4D0DC] hover:border-[#BDA06E]"
                    }`}
                  >
                    <span className="font-semibold">
                      Lv.{tile.resourceLevel}{" "}
                      {tile.terrain === "FOREST"
                        ? "목재"
                        : tile.terrain === "IRON"
                          ? "철광"
                          : tile.terrain === "QUARRY"
                            ? "석재"
                            : "식량"}{" "}
                      ({tile.q},{tile.r})
                    </span>
                    <span className="font-mono text-[#DFC186]">거리 {dist}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
